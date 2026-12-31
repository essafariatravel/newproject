// Loaded on demand. Replace only conventional scan images in place so that
// searchable text, vector content, annotations and page order remain intact.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, type PDFRef } from "pdf-lib";

const name = PDFName.of;
const fail = (): never => { throw new Error("CANNOT_REDUCE"); };
const protectedFile = (): never => { throw new Error("PDF_PROTECTED"); };
const MAX_INPUT = 20 * 1024 * 1024;
const MAX_PIXELS = 18_000_000;
const MAX_TOTAL_PIXELS = 80_000_000;
const passes = [[2550, 0.91], [2100, 0.84], [1800, 0.77], [1600, 0.70]] as const;

type Scan = {
  ref: PDFRef;
  stream: PDFRawStream;
  width: number;
  height: number;
  channels: number;
  jpeg: boolean;
};

function scan(ref: PDFRef, stream: PDFRawStream): Scan | undefined {
  const d = stream.dict;
  if (d.lookup(name("Subtype")) !== name("Image") || stream.contents.length < 32_768) return;
  if (["Mask", "SMask", "ImageMask", "Decode", "DecodeParms", "SMaskInData", "F", "Alternates", "OPI"].some(k => d.has(name(k)))) return;
  const color = d.lookup(name("ColorSpace"));
  if (color !== name("DeviceRGB") && color !== name("DeviceGray")) return;
  const number = (key: string) => d.lookupMaybe(name(key), PDFNumber)?.asNumber() ?? 0;
  const width = number("Width"), height = number("Height");
  if (number("BitsPerComponent") !== 8 || ![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 8192)
    || width * height > MAX_PIXELS || Math.max(width, height) < 800) return;
  const filters = d.lookup(name("Filter"));
  const filter = filters instanceof PDFArray && filters.size() === 1 ? filters.lookup(0) : filters;
  if (filter !== name("DCTDecode") && filter !== name("FlateDecode")) return;
  return { ref, stream, width, height, channels: color === name("DeviceRGB") ? 3 : 1, jpeg: filter === name("DCTDecode") };
}

// Check the encoded frame before asking the browser to allocate a bitmap.
// PDF image placement ignores EXIF orientation, unlike some browser decoders.
function knownFrame({ stream: { contents: b }, width, height, channels }: Scan) {
  if (b[0] !== 255 || b[1] !== 216) return false;
  const word = (i: number) => b[i]! * 256 + b[i + 1]!;
  let frame = false;
  for (let i = 2; i + 4 < b.length;) {
    if (b[i++] !== 255) return false;
    while (b[i] === 255) i++;
    const tag = b[i++]!, length = word(i);
    if (!(length >= 2 && i + length <= b.length)) return false;
    if (tag === 0xe1 && word(i + 2) === 0x4578 && word(i + 4) === 0x6966) return false;
    if (tag === 0xda) return frame;
    if (tag >= 0xc0 && tag <= 0xcf && tag !== 0xc4) {
      if (frame || ![0xc0, 0xc1, 0xc2].includes(tag) || b[i + 2] !== 8 ||
        word(i + 3) !== height || word(i + 5) !== width || b[i + 7] !== channels) return false;
      frame = true;
    }
    i += length;
  }
  return false;
}

async function bitmap(s: Scan): Promise<ImageBitmap> {
  const { width, height, stream, channels } = s;
  const data = new Blob([new Uint8Array(stream.contents)], { type: s.jpeg ? "image/jpeg" : "application/octet-stream" });
  if (s.jpeg) return createImageBitmap(data, { colorSpaceConversion: "none" });

  // Only plain 8-bit Flate samples. Stop inflation at the exact declared size.
  const reader = data.stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const pixels = new ImageData(width, height);
  const expected = width * height * channels;
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > expected) return fail();
      for (let i = 0; i < value.length; i++, offset++) {
        if (channels === 1) {
          const p = 4 * offset;
          pixels.data[p] = pixels.data[p + 1] = pixels.data[p + 2] = value[i]!;
          pixels.data[p + 3] = 255;
        } else {
          const p = offset + Math.floor(offset / 3);
          pixels.data[p] = value[i]!;
          if (offset % 3 === 2) pixels.data[p + 1] = 255;
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  if (offset !== expected) return fail();
  return createImageBitmap(pixels);
}

async function shrink(s: Scan, target: number) {
  const source = await bitmap(s);
  const canvas = document.createElement("canvas");
  try {
    if (source.width !== s.width || source.height !== s.height) return fail();
    let best: PDFRawStream | undefined;
    for (const [side, quality] of passes) {
      const scale = Math.min(1, side / Math.max(s.width, s.height));
      canvas.width = Math.max(1, Math.round(s.width * scale));
      canvas.height = Math.max(1, Math.round(s.height * scale));
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) return fail();
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (!jpeg || jpeg.type !== "image/jpeg" || jpeg.size < 1 || jpeg.size >= (best ?? s.stream).contents.length) continue;
      const dict = s.stream.dict.clone();
      dict.set(name("Width"), PDFNumber.of(canvas.width));
      dict.set(name("Height"), PDFNumber.of(canvas.height));
      dict.set(name("Filter"), name("DCTDecode"));
      dict.set(name("ColorSpace"), name("DeviceRGB"));
      best = PDFRawStream.of(dict, new Uint8Array(await jpeg.arrayBuffer()));
      if (jpeg.size <= target) break;
    }
    return best;
  } finally {
    source.close();
    canvas.width = canvas.height = 0;
  }
}

async function optimize(file: File, limit: number): Promise<File> {
  if (!file.size || file.size > MAX_INPUT || !Number.isSafeInteger(limit) || limit < 1) return fail();
  if (file.size <= limit) return file;
  const bytes = await file.arrayBuffer();
  if (new TextDecoder().decode(new Uint8Array(bytes, 0, 5)) !== "%PDF-") return fail();
  // Detect signatures and encrypted trailers before rewriting anything. Read
  // overlapping windows so a 20 MiB scan does not require a full string copy.
  const decoder = new TextDecoder("latin1");
  for (let start = 0; start < bytes.byteLength; start += 65536) {
    const part = new Uint8Array(bytes, start, Math.min(65536 + 32, bytes.byteLength - start));
    if (/\/(?:ByteRange|DocMDP|Encrypt)\b/.test(decoder.decode(part))) return protectedFile();
  }
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
  if (pdf.isEncrypted || pdf.context.trailerInfo.Encrypt || pdf.catalog.has(name("Perms"))) return protectedFile();
  const objects = pdf.context.enumerateIndirectObjects();
  if (objects.length > 12_000 || pdf.context.largestObjectNumber > 100_000) return fail();
  const masks = new Set<PDFRawStream>();
  for (const [, obj] of objects) {
    const dict = obj instanceof PDFRawStream ? obj.dict : obj;
    if (!(dict instanceof PDFDict)) continue;
    if (dict.has(name("ByteRange")) || dict.lookup(name("FT")) === name("Sig") ||
      dict.lookup(name("Type")) === name("Sig") || dict.lookup(name("Type")) === name("DocTimeStamp")) return protectedFile();
    for (const key of ["Mask", "SMask"]) {
      const mask = dict.lookup(name(key));
      if (mask instanceof PDFRawStream) masks.add(mask);
    }
  }
  // Empty AcroForms are common in exported scans. Avoid changing actual
  // interactive forms, including signatures nested in object streams.
  const form = pdf.catalog.lookupMaybe(name("AcroForm"), PDFDict);
  if (form && (form.has(name("XFA")) || form.has(name("SigFlags")) ||
    form.lookupMaybe(name("Fields"), PDFArray)?.size())) return protectedFile();
  const pages = pdf.getPageCount();
  if (pages < 1 || pages > 80) return fail();
  const scans: Scan[] = [];
  let total = 0, pixels = 0;
  for (const [ref, obj] of objects) {
    if (!(obj instanceof PDFRawStream) || masks.has(obj)) continue;
    const s = scan(ref, obj);
    if (!s || (s.jpeg && !knownFrame(s))) continue;
    pixels += s.width * s.height;
    if (scans.length >= 64 || pixels > MAX_TOTAL_PIXELS) return fail();
    total += s.stream.contents.length;
    scans.push(s);
  }
  const save = () => pdf.save({ addDefaultPage: false, updateFieldAppearances: false, useObjectStreams: true });
  let out = await save();
  if (out.length > limit) {
    // Allocate space evenly per pixel, carrying unused bytes to later pages.
    let left = limit - (out.length - total) - 2048;
    if (left <= 0 || !scans.length) return fail();
    // Account for low-weight pages first, leaving their savings to noisy scans.
    const density = (s: Scan) => s.stream.contents.length / (s.width * s.height);
    scans.sort((a, b) => density(a) - density(b));
    for (const s of scans) {
      const area = s.width * s.height;
      const target = Math.floor(left * area / pixels);
      const replacement = s.stream.contents.length > target ? await shrink(s, target) : undefined;
      if (replacement) pdf.context.assign(s.ref, replacement);
      left -= (replacement ?? s.stream).contents.length;
      pixels -= area;
      if (left < 0) return fail();
    }
    out = await save();
  }
  if (!out.length || out.length > limit) return fail();
  const check = await PDFDocument.load(out, { updateMetadata: false, throwOnInvalidObject: true });
  if (check.getPageCount() !== pages) return fail();
  return new File([new Uint8Array(out)], file.name, { type: "application/pdf", lastModified: file.lastModified });
}

export async function optimizeScanPdf(file: File, maxBytes: number): Promise<File> {
  try {
    return await optimize(file, Math.min(maxBytes, 2 * 1024 * 1024));
  } catch (error) {
    if (error instanceof Error && (error.message === "PDF_PROTECTED" || error.name === "EncryptedPDFError")) return protectedFile();
    return fail();
  }
}
