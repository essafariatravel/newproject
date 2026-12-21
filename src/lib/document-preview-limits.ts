/** Shared client/server preview budget. Original downloads retain their historic policy. */
export const DOCUMENT_PREVIEW_MAX_BYTES = 25 * 1024 * 1024;
export const DOCUMENT_PREVIEW_MAX_IMAGE_PIXELS = 24_000_000;
export function previewExceedsLimit(size: number): boolean {
  return !Number.isSafeInteger(size) || size <= 0 || size > DOCUMENT_PREVIEW_MAX_BYTES;
}
