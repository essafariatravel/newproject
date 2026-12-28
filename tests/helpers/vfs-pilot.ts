import { createHash, createHmac } from "node:crypto";
import { vi } from "vitest";

export const origin = "https://visa.essafariavoyages.com";
export const service = "/api/integrations/vfs-china/";
export const repository = "essafariatravel/essafaria-vfs-ocr-operations";
export const branch = "refs/heads/preview-ocr";
export const digest = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");
export const keys = {
  mail: digest("synthetic-only-mail-test"),
  ocr: digest("synthetic-only-ocr-test"),
};
export const pilotId = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
export const mailId = "162aa12345678901";
export const pilotProfile = () => ({
  mode: "dry-run", ocr: "verify", applicationId: pilotId(1), agencyId: pilotId(2),
  documentId: pilotId(3), actorId: pilotId(4), documentSha256: digest("fake document"),
  messageSha256: digest(mailId), certificateSha256: digest("fake certificate"),
  bindingSha256: digest("ALGTEST02600000001"),
  releaseSha: "a".repeat(40), workflowSha: "b".repeat(40),
  startsAt: Math.floor(Date.now() / 1000) - 60, expiresAt: Math.floor(Date.now() / 1000) + 3600,
  googleAudience: "123456789012-fixture1234567890.apps.googleusercontent.com",
  googleSubject: "123456789012345678901",
  githubSubject: "repo:" + repository + ":ref:" + branch,
});
export function syntheticPilot(profile = pilotProfile()) {
  const raw = JSON.stringify(profile);
  return {
    VERCEL_ENV: "production", DATABASE_SCHEMA: "visa_os", VERCEL_GIT_COMMIT_SHA: profile.releaseSha,
    VERCEL_GIT_COMMIT_REF: "codex/vfs-china-production-20261228", ESSAFARIA_READONLY_BUILD: "true",
    VFS_CHINA_INTEGRATION_ENABLED: "true", VFS_CHINA_STAFF_BINDING_ENABLED: "true",
    VFS_CHINA_AUTO_DECISION_ENABLED: String(profile.mode === "one-certificate"), VFS_CHINA_OCR_ENABLED: "true",
    VFS_CHINA_MAIL_HMAC_SECRET: keys.mail, VFS_CHINA_OCR_HMAC_SECRET: keys.ocr,
    VFS_CHINA_SERVICE_ACTOR_ID: profile.actorId, NON_INTERACTIVE_STAFF_IDS: profile.actorId,
    VFS_CHINA_PILOT_PROFILE: raw,
    VFS_CHINA_PILOT_APPROVED_SHA256: digest(raw),
  };
}
export function setPilot(profile = pilotProfile()) {
  const env = syntheticPilot(profile);
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  return env;
}
export function pilotRequest(path: string, token: string, raw = "", scope = process.env.VFS_CHINA_PILOT_APPROVED_SHA256!) {
  const timestamp = String(Date.now());
  const method = raw ? "POST" : "GET";
  const channel = path.startsWith(service + "ocr") ? "ocr" : "mail";
  const payload = ["vfs-pilot-v1", scope, timestamp, method, path, Buffer.from(raw).toString("base64")].join("\n");
  return new Request(origin + path, {
    method, body: raw || undefined, headers: {
      "x-vfs-timestamp": timestamp, "x-vfs-pilot": scope, authorization: "Bearer " + token,
      "x-vfs-signature": createHmac("sha256", keys[channel]).update(payload).digest("hex"),
    },
  });
}
