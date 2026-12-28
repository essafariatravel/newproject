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
const qualificationDocumentId = "74e68ef1-aa88-47b5-8256-5e022636c51e";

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
  vi.stubEnv("VFS_CHINA_AUTO_DECISION_ENABLED", "false");
  vi.stubEnv("VFS_CHINA_OCR_TEST_DOCUMENT_ID", fixture);
}

function configureQualificationPreview(fixture = qualificationDocumentId) {
  configurePilot(fixture);
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "codex/isolated-clean-preview-vfs-ocr-gate-20261201");
  vi.stubEnv("VFS_CHINA_OCR_QUALIFICATION_ENABLED", "true");
  vi.stubEnv("VFS_CHINA_AUTO_DECISION_ENABLED", "false");
}

describe("signed VFS OCR pilot scope", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it.each([
    ["origin", ""], ["origin", "null"], ["origin", "https://untrusted.invalid"],
    ["origin", "local"], ["sec-fetch-site", "same-origin"], ["sec-fetch-site", "cross-site"],
  ])("rejects signed browser OCR traffic %s=%s before any work", async (name, value) => {
    configurePilot(qualificationDocumentId);
    for (const request of [signed("POST", "", "{}"), signed("GET", "?action=queue"),
      signed("GET", "?action=file&documentId=" + qualificationDocumentId)]) {
      request.headers.set(name, value === "local" ? new URL(request.url).origin : value);
      const response = request.method === "POST" ? await POST(request) : await GET(request);
      expect(response.status).toBe(403);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(request.bodyUsed).toBe(false);
    }
    expect(db.select).not.toHaveBeenCalled();
  });

  it("stops an authenticated Preview queue without a scoped fixture before querying", async () => {
    configurePilot();

    const queue = await GET(signed("GET", "?action=queue"));

    expect(queue.status).toBe(503);
    expect(await queue.json()).toEqual({ code: "NOT_CONFIGURED" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("refuses a direct download outside the configured fixture before querying", async () => {
    configurePilot(qualificationDocumentId);

    const download = await GET(signed("GET", `?action=file&documentId=${otherId}`));

    expect(download.status).toBe(404);
    expect(await download.json()).toEqual({ code: "NOT_FOUND" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it.each([
    [otherId, "false", 503, "NOT_CONFIGURED"],
    [qualificationDocumentId, "true", 404, "NOT_ENABLED"],
    [qualificationDocumentId, undefined, 404, "NOT_ENABLED"],
    [qualificationDocumentId, "FALSE", 404, "NOT_ENABLED"],
  ] as const)("closes all stable Preview OCR operations for an unsafe configuration %#", async (id, flag, status, code) => {
    configurePilot(id);
    vi.stubEnv("VFS_CHINA_AUTO_DECISION_ENABLED", flag);
    const body = JSON.stringify({ documentId: id, ocrText: "SYNTHETIC OCR TEST", extractorVersion: "test" });
    for (const response of [
      await GET(signed("GET", "?action=queue")),
      await GET(signed("GET", `?action=file&documentId=${id}`)),
      await POST(signed("POST", "", body)),
    ]) {
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ code });
    }
    expect(db.select).not.toHaveBeenCalled();
  });

  it("allows only the pinned stable pilot to reach action validation", async () => {
    configurePilot(qualificationDocumentId);
    expect((await GET(signed("GET", "?action=invalid"))).status).toBe(400);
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

  it("allows a signed request to reach OCR action validation on the opted-in qualification Preview", async () => {
    configureQualificationPreview();

    const response = await GET(signed("GET", "?action=invalid"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: "VALIDATION" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it.each([
    ["VERCEL_ENV", "production"],
    ["VERCEL_GIT_COMMIT_REF", "codex/isolated-clean-preview-unrelated"],
    ["DATABASE_SCHEMA", "visa_os"],
    ["VFS_CHINA_OCR_QUALIFICATION_ENABLED", undefined],
    ["VFS_CHINA_AUTO_DECISION_ENABLED", "true"],
    ["VFS_CHINA_AUTO_DECISION_ENABLED", undefined],
  ])("closes qualification before querying when %s is %s", async (key, value) => {
    configureQualificationPreview();
    vi.stubEnv(key, value);

    const response = await GET(signed("GET", "?action=queue"));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: "NOT_ENABLED" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("cannot replace the qualification fixture with a different document", async () => {
    configureQualificationPreview(otherId);

    const response = await GET(signed("GET", "?action=queue"));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "NOT_CONFIGURED" });
    expect(db.select).not.toHaveBeenCalled();
  });

  it("denies a signed OCR submission for another document on the qualification Preview", async () => {
    configureQualificationPreview();
    const body = JSON.stringify({ documentId: otherId, ocrText: "SYNTHETIC OCR TEST", extractorVersion: "test" });

    const response = await POST(signed("POST", "", body));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: "NOT_FOUND" });
    expect(db.select).not.toHaveBeenCalled();
  });
});
