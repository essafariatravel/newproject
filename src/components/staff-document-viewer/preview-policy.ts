import { supportsDocumentPreview, verifiedPreviewBlob } from "../../app/portal/applications/document-preview-blob";

export const STAFF_PREVIEW_MAX_BYTES = 25 * 1024 * 1024;

export function staffPreviewUrl(path: string): boolean {
  const id = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  return path === path.trim() && new RegExp("^/api/(?:documents/" + id + "|registrations/" + id + "/documents/" + id + "|topups/" + id + "/proof)$", "i").test(path);
}

/** A missing MIME is permitted only for existing private receipt links, whose route supplies the verified stored MIME. */
export async function staffPreviewBlob(response: Response, mime: string | null): Promise<Blob> {
  const actual = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  if (!response.ok || !supportsDocumentPreview(actual) || (mime !== null && mime !== actual)) throw new Error("preview-type");
  const bytes = response.headers.get("content-length");
  if (bytes !== null && (!/^\d+$/.test(bytes) || Number(bytes) > STAFF_PREVIEW_MAX_BYTES)) throw new Error("preview-size");
  const blob = await verifiedPreviewBlob(response, actual);
  if (blob.size > STAFF_PREVIEW_MAX_BYTES) throw new Error("preview-size");
  return blob;
}

export function boundedPdfScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error("page-size");
  return Math.min(3, 2400 / Math.max(width, height), Math.sqrt(4_000_000 / (width * height)));
}
