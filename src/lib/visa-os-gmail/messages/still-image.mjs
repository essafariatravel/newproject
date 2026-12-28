// Our CID artwork is curated. Check the bytes too: animated PNG uses the same
// MIME type and signature as a still PNG. Inspect chunk names, not pixel data.
export function isStillImage(mime, bytes) {
  if (mime === 'image/jpeg') {
    return bytes.length >= 5 && bytes.toString('hex', 0, 3) === 'ffd8ff' &&
      bytes.readUInt16BE(bytes.length - 2) === 0xffd9;
  }
  if (mime !== 'image/png' || bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') return false;
  let pixels = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    if (offset === 8 && (type !== 'IHDR' || length !== 13)) return false;
    if (type === 'acTL' || type === 'fcTL' || type === 'fdAT') return false;
    offset += length + 12;
    if (type === 'IDAT' && length) pixels = true;
    if (type === 'IEND') return pixels && length === 0 && offset === bytes.length;
  }
  return false;
}
