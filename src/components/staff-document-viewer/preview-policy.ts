import { signatureKind } from "../../lib/document-intelligence";
import { DOCUMENT_PREVIEW_MAX_BYTES, DOCUMENT_PREVIEW_MAX_IMAGE_PIXELS, previewExceedsLimit } from "../../lib/document-preview-limits";
export const STAFF_PREVIEW_MAX_BYTES = DOCUMENT_PREVIEW_MAX_BYTES;
export type PreviewFailure = "session" | "denied" | "missing" | "large" | "unsupported" | "invalid" | "network" | "timeout" | "protected" | "engine" | "unavailable";
export class PreviewError extends Error {
  constructor(readonly code: PreviewFailure) { super(code); this.name = "PreviewError"; }
}
export function previewError(error: unknown): PreviewFailure {
  if (error instanceof PreviewError) return error.code;
  if (error instanceof Error && error.name === "PasswordException") return "protected";
  if (error instanceof Error && (error.name === "InvalidPDFException" || error.name === "FormatError")) return "invalid";
  return "unavailable";
}
export const PREVIEW_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export function supportsPreviewMime(mime: string): boolean { return (PREVIEW_MIME as readonly string[]).includes(mime); }
const expected: Record<string, string> = { "application/pdf":"pdf", "image/jpeg":"jpeg", "image/png":"png", "image/webp":"webp" };
export function staffPreviewUrl(path: string): boolean {
  const id = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  return path === path.trim() && new RegExp("^/api/(?:documents/" + id + "|registrations/" + id + "/documents/" + id + "|topups/" + id + "/proof)$", "i").test(path);
}
export function statusFailure(status: number): PreviewFailure {
  if (status === 401) return "session";
  if (status === 403) return "denied";
  if (status === 404 || status === 410) return "missing";
  if (status === 413) return "large";
  if (status === 415) return "unsupported";
  return "unavailable";
}
/** Consume the body incrementally: no unbounded blob() on a missing/incorrect Content-Length. */
export async function staffPreviewBlob(response: Response, mime: string | null): Promise<Blob> {
  if (!response.ok) throw new PreviewError(statusFailure(response.status));
  const actual = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!supportsPreviewMime(actual)) throw new PreviewError("unsupported");
  if (mime !== null && mime !== actual) throw new PreviewError("invalid");
  const rawLength = response.headers.get("content-length");
  if (rawLength !== null && (!/^\d+$/.test(rawLength) || previewExceedsLimit(Number(rawLength)))) {
    await response.body?.cancel().catch(()=>{}); throw new PreviewError("large");
  }
  if (!response.body) throw new PreviewError("invalid");
  const reader = response.body.getReader();
  const chunks: ArrayBuffer[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      bytes += value.byteLength;
      if (bytes > STAFF_PREVIEW_MAX_BYTES) {
        void reader.cancel().catch(()=>{}); throw new PreviewError("large");
      }
      // Copy only this chunk, not a possibly much larger backing buffer.
      const copy = new Uint8Array(value.byteLength); copy.set(value); chunks.push(copy.buffer);
    }
  } finally { reader.releaseLock(); }
  if (!bytes) throw new PreviewError("invalid");
  const blob = new Blob(chunks, {type: actual});
  const header = new Uint8Array(await blob.slice(0,12).arrayBuffer());
  if (signatureKind(header) !== expected[actual]) throw new PreviewError("invalid");
  if (actual !== "application/pdf") {
    // Inspect the full bounded byte sequence for dimensions before decoding in the browser.
    const dimensions = imageHeaderDimensions(new Uint8Array(await blob.arrayBuffer()), actual);
    if (!dimensions) throw new PreviewError("invalid");
    if (!safeImageDimensions(dimensions.width,dimensions.height)) throw new PreviewError("large");
  }
  return blob;
}
type Size={width:number;height:number};
export function safeImageDimensions(width:number,height:number):boolean {
  return Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>0&&height>0&&Math.max(width,height)<=16000&&width*height<=DOCUMENT_PREVIEW_MAX_IMAGE_PIXELS;
}
export function imageHeaderDimensions(bytes:Uint8Array,mime:string):Size|null {
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(mime==="image/png"&&bytes.length>=33&&signatureKind(bytes)==="png"&&d.getUint32(8)===13&&d.getUint32(12)===0x49484452)
    return {width:d.getUint32(16),height:d.getUint32(20)};
  if(mime==="image/jpeg"&&signatureKind(bytes)==="jpeg"){
    let i=2;
    while(i+4<=bytes.length){
      if(bytes[i++]!==255)return null;
      while(bytes[i]===255)i++;
      const marker=bytes[i++];if(marker===undefined||marker===0xda||marker===0xd9)return null;
      if(marker===1||(marker>=0xd0&&marker<=0xd7))continue;
      if(i+2>bytes.length)return null;
      const length=d.getUint16(i);if(length<2||i+length>bytes.length)return null;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
        if(length<8)return null;return {height:d.getUint16(i+3),width:d.getUint16(i+5)};
      }
      i+=length;
    }
  }
  if(mime==="image/webp"&&bytes.length>=25&&signatureKind(bytes)==="webp"){
    const riffSize=d.getUint32(4,true);
    if(riffSize+8!==bytes.length)return null;
    const tag=d.getUint32(12);
    const chunkLength=d.getUint32(16,true);
    if(20+chunkLength>bytes.length)return null;
    if(tag===0x56503858&&chunkLength===10&&bytes.length>=30){
      // Extended WebP canvas size; animated content is handled by a single decoded frame.
      const u24=(i:number)=>d.getUint8(i)+(d.getUint8(i+1)<<8)+(d.getUint8(i+2)<<16);
      return {width:u24(24)+1,height:u24(27)+1};
    }
    if(tag===0x5650384c&&chunkLength>=5&&d.getUint8(20)===0x2f){
      const n=d.getUint32(21,true);return {width:(n&0x3fff)+1,height:((n>>>14)&0x3fff)+1};
    }
    if(tag===0x56503820&&chunkLength>=10&&bytes.length>=30&&d.getUint8(23)===0x9d&&d.getUint8(24)===1&&d.getUint8(25)===0x2a)
      return {width:d.getUint16(26,true)&0x3fff,height:d.getUint16(28,true)&0x3fff};
  }
  return null;
}
export function boundedPdfScale(width:number,height:number,desired=3):number {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||!Number.isFinite(desired)||desired<=0)throw new PreviewError("invalid");
  return Math.min(desired,2400/Math.max(width,height),Math.sqrt(4_000_000/(width*height)));
}
export function rotatedSize(width:number,height:number,rotation:number):Size {
  return rotation%180===0?{width,height}:{width:height,height:width};
}
export function fittedSize(width:number,height:number,availableWidth:number,availableHeight:number,fit:"page"|"width",zoom:number):Size {
  const scale=Math.min(availableWidth/width,fit==="page"?availableHeight/height:Infinity)*zoom/100;
  if(!Number.isFinite(scale)||scale<=0)return {width:1,height:1};
  return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale))};
}
