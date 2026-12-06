import { readRequestBodyLimited } from "@/lib/http-body";
import { AppError } from "@/lib/types";

export const privateNoStore = { "Cache-Control": "private, no-store, max-age=0" };

export function acceptsSameOriginForm(request: Request): boolean {
  // Next can normalize the URL hostname to localhost when self-hosted.
  // Use the actual HTTP Host header, without trusting a forwarded host override.
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  return request.headers.get("origin") === `${url.protocol}//${host}`;
}

export async function readVersionedForm(request: Request, maxBytes: number): Promise<FormData> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/x-www-form-urlencoded") {
    throw new AppError("INVALID_CONTENT_TYPE", "Unsupported form type.");
  }
  const encoded = await readRequestBodyLimited(request, maxBytes);
  const form = new FormData();
  for (const [key, value] of new URLSearchParams(encoded.toString("utf8"))) {
    if (form.has(key)) throw new AppError("VALIDATION", "Invalid form.");
    form.set(key, value);
  }
  return form;
}

export function versionedFormError(error: unknown): number {
  if (error instanceof AppError) {
    if (error.code === "INVALID_CONTENT_TYPE") return 415;
    if (error.code === "FILE_TOO_LARGE") return 413;
    if (error.code === "VALIDATION") return 400;
  }
  return 503;
}
