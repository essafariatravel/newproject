import { createHash } from "node:crypto";
import { z } from "zod";
import { nonInteractiveStaffIds } from "./notification-audience";
import { MIN_VFS_SIGNING_KEY_LENGTH } from "./vfs-signature";

export const PILOT_ORIGIN = "https://visa.essafariavoyages.com";
export const OCR_AUDIENCE = PILOT_ORIGIN + "/api/integrations/vfs-china/ocr";
export const OCR_REPOSITORY = "essafariatravel/essafaria-vfs-ocr-operations";
export const OCR_REF = "refs/heads/preview-ocr";
const hex = z.string().regex(/^[0-9a-f]{64}$/);
const ref = z.string().regex(/^[0-9a-f]{40}$/);
const uuid = z.string().uuid().regex(/^[a-f0-9-]+$/);
const profile = z.object({
  mode: z.enum(["dry-run", "one-certificate"]),
  ocr: z.enum(["verify", "record"]),
  agencyId: uuid, applicationId: uuid, actorId: uuid, documentId: uuid,
  documentSha256: hex, certificateSha256: hex, messageSha256: hex, bindingSha256: hex,
  releaseSha: ref, workflowSha: ref,
  startsAt: z.number().int().positive(), expiresAt: z.number().int().positive(),
  googleAudience: z.string().regex(/^[0-9]{6,22}-[a-z0-9-]{12,100}\.apps\.googleusercontent\.com$/),
  googleSubject: z.string().regex(/^[0-9]{10,30}$/),
  githubSubject: z.enum([
    "repo:" + OCR_REPOSITORY + ":ref:" + OCR_REF,
    "repo:essafariatravel@289167602/essafaria-vfs-ocr-operations@1484506524:ref:" + OCR_REF,
  ]),
}).strict();
type Env = Record<string, string | undefined>;
export type Pilot = Readonly<z.infer<typeof profile> & { digest: string }>;

export function pilotHash(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

// A missing hosting variable must never switch an armed pilot to legacy mode.
export function requiresProductionPilot(env: Env = process.env) {
  return env.VERCEL_ENV === "production" || env.DATABASE_SCHEMA === "visa_os" ||
    env.VFS_CHINA_PILOT_PROFILE !== undefined || env.VFS_CHINA_PILOT_APPROVED_SHA256 !== undefined;
}

/** The independent digest binds each connector to the operator-approved scope.
 * It is a configuration check. Machine identity and HMAC are still mandatory. */
export function requirePilotProfile(env: Env = process.env, now = Date.now()): Pilot {
  try {
    const raw = env.VFS_CHINA_PILOT_PROFILE ?? "";
    if (!raw || raw.length > 4096 || pilotHash(raw) !== env.VFS_CHINA_PILOT_APPROVED_SHA256) throw Error();
    const p = profile.parse(JSON.parse(raw));
    const mail = env.VFS_CHINA_MAIL_HMAC_SECRET;
    const ocr = env.VFS_CHINA_OCR_HMAC_SECRET;
    const strong = (key?: string) => key && key.length >= MIN_VFS_SIGNING_KEY_LENGTH &&
      key.length <= 256 && /^[!-~]+$/.test(key);
    if (env.VERCEL_ENV !== "production" || env.DATABASE_SCHEMA !== "visa_os" ||
        env.VERCEL_GIT_COMMIT_REF !== "codex/vfs-china-production-20261228" ||
        env.VERCEL_GIT_COMMIT_SHA !== p.releaseSha || env.ESSAFARIA_READONLY_BUILD !== "true" ||
        env.VFS_CHINA_STAFF_BINDING_ENABLED !== "true" || env.VFS_CHINA_INTEGRATION_ENABLED !== "true" ||
        env.VFS_CHINA_OCR_ENABLED !== "true" || env.VFS_CHINA_SERVICE_ACTOR_ID !== p.actorId ||
        nonInteractiveStaffIds(env.NON_INTERACTIVE_STAFF_IDS ?? "")?.includes(p.actorId) !== true ||
        env.VFS_CHINA_AUTO_DECISION_ENABLED !== String(p.mode === "one-certificate") ||
        (p.mode === "one-certificate" && p.ocr !== "verify") ||
        env.VFS_CHINA_OCR_TEST_DOCUMENT_ID !== undefined ||
        ![undefined, "false"].includes(env.VFS_CHINA_OCR_QUALIFICATION_ENABLED) ||
        Object.keys(env).some(name => name.startsWith("NEXT_PUBLIC_VFS_CHINA_")) ||
        !strong(ocr) || !/^[a-f0-9]{64}$/.test(ocr ?? "") || !strong(mail) || mail === ocr ||
        p.documentId === "74e68ef1-aa88-47b5-8256-5e022636c51e" ||
        p.documentSha256 === "f9289118e0849b534e097a6ea661375b74e570a8679048a261dc28b8b0ee2d66" ||
        !Number.isFinite(now) || now < p.startsAt * 1000 || now >= p.expiresAt * 1000 ||
        p.expiresAt - p.startsAt > 86400) throw Error();
    return Object.freeze({ ...p, digest: env.VFS_CHINA_PILOT_APPROVED_SHA256 });
  } catch {
    throw new Error("VFS_PILOT_CLOSED");
  }
}

export function activePilot(): Pilot | null {
  try { return requirePilotProfile(); } catch { return null; }
}
