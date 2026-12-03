import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/integrations/vfs-china/ocr/route";
import { db } from "@/lib/db";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: { select: vi.fn() } }));

const url = "https://vfs-preview.invalid/api/integrations/vfs-china/ocr";
const key = "synthetic-test-key-never-used-outside-vitest-ocr";
const documentId = "00000000-0000-4000-a000-000000000041";
const otherId = "00000000-0000-4000-a000-000000000042";

function signed(method: "GET" | "POST", query = "", body?: string): Request {
  const fullUrl = url + query;
  const path = new URL(fullUrl);
  const timestamp = String(Date.now());
  const canonical = `${timestamp}\n${method}\n${path.pathname}${path.search}\n${Buffer.from(body ?? "").toString("base64")}`;
  return new Request(fullUrl, {
    method, body,
    headers: {
      "x-vfs-timestamp": timestamp,
      "x-vfs-signature": createHmac("sha256", key).update(canonical).digest("hex"),
    },
  });
}

function configurePilot(fixture?: string) {
  vi.stubEnv("VFS_CHINA_INTEGRATION_ENABLED", "true");
  vi.stubEnv("VFS_CHINA_OCR_ENABLED", "true");
  vi.stubEnv("VFS_CHINA_OCR_HMAC_SECRET", key);
  vi.stubEnv("VFS_CHINA_MAIL_HMAC_SECRET", undefined);
  vi.stubEnv("VFS_CHINA_SERVICE_ACTOR_ID", documentId);
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "feature/vfs-china-email-import-20261119");
  vi.stubEnv("DATABASE_SCHEMA", "visa_os_preview");
  vi.stubEnv("VFS_CHINA_OCR_TEST_DOCUMENT_ID", fixture);
}

describe("signed VFS OCR pilot scope", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("stops an authenticated Preview queue without a scoped fixture before querying", async () => {
    configurePilot();

    const queue = await GET(signed("GET", "?action=queue"));

    expect(queue.status).toBe(503);
    expect(await queue.json()).toEqual({ code: "NOT_CONFIGURED" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("refuses a direct download outside the configured fixture before querying", async () => {
    configurePilot(documentId);

    const download = await GET(signed("GET", `?action=file&documentId=${otherId}`));

    expect(download.status).toBe(404);
    expect(await download.json()).toEqual({ code: "NOT_FOUND" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("refuses a signed Preview submission without an exact fixture before querying", async () => {
    configurePilot();
    const body = JSON.stringify({ documentId, ocrText: "SYNTHETIC OCR TEST", extractorVersion: "test" });

    const submission = await POST(signed("POST", "", body));

    expect(submission.status).toBe(503);
    expect(await submission.json()).toEqual({ code: "NOT_CONFIGURED" });
    expect(db.select).not.toHaveBeenCalled();
  });
});
