import "server-only";
import { activePilot, PILOT_ORIGIN, requiresProductionPilot, type Pilot } from "./vfs-pilot-profile";
import { verifyPilotIdentity } from "./vfs-pilot-identity";
import { and, eq, isNull, notExists } from "drizzle-orm";
import { db } from "@/lib/db";
import { sessions, users } from "@/db/schema";
import type { AuthUser } from "@/lib/types";
import { AppError } from "@/lib/types";

import { MIN_VFS_SIGNING_KEY_LENGTH, validateVfsWorkerSignature } from "@/lib/vfs-signature";
export { MAX_VFS_INTAKE_BYTES } from "@/lib/vfs-signature";

export function vfsIntegrationEnabled(): boolean {
  return process.env.VFS_CHINA_INTEGRATION_ENABLED === "true";
}

export function vfsOcrWorkerEnabled(): boolean {
  return vfsIntegrationEnabled() && process.env.VFS_CHINA_OCR_ENABLED === "true";
}

export function vfsMailDecisionEnabled(): boolean {
  return vfsIntegrationEnabled() && process.env.VFS_CHINA_AUTO_DECISION_ENABLED === "true" &&
    activePilot()?.mode === "one-certificate";
}

export function isVfsChinaPreviewTarget(): boolean {
  return process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === "feature/vfs-china-email-import-20261119" &&
    process.env.DATABASE_SCHEMA === "visa_os_preview";
}

export function hasVfsChinaMailSigningKey(): boolean {
  const mailKey = process.env.VFS_CHINA_MAIL_HMAC_SECRET;
  return Boolean(mailKey && mailKey.length >= MIN_VFS_SIGNING_KEY_LENGTH &&
    mailKey !== process.env.VFS_CHINA_OCR_HMAC_SECRET);
}

export async function requireSignedVfsRequest(request: Request, body: Uint8Array, channel: "mail" | "ocr"): Promise<Pilot | null> {
  if (!vfsIntegrationEnabled()) throw new AppError("NOT_ENABLED", "VFS automation is not active.");
  const mailKey = process.env.VFS_CHINA_MAIL_HMAC_SECRET;
  const ocrKey = process.env.VFS_CHINA_OCR_HMAC_SECRET;
  if (mailKey && mailKey === ocrKey)
    throw new AppError("NOT_CONFIGURED", "VFS mail and OCR require distinct credentials.");
  const url = new URL(request.url);
  const pilot = activePilot();
  if (requiresProductionPilot() && (!pilot || url.origin !== PILOT_ORIGIN))
    throw new AppError("NOT_ENABLED", "VFS pilot closed.");
  if (pilot ? request.headers.get("x-vfs-pilot") !== pilot.digest : request.headers.has("x-vfs-pilot"))
    throw new AppError("UNAUTHENTICATED", "Invalid integration authentication.");
  if (!validateVfsWorkerSignature({
    timestamp: request.headers.get("x-vfs-timestamp"),
    signatureHex: request.headers.get("x-vfs-signature"),
    method: request.method,
    pathWithQuery: url.pathname + url.search,
    body, pilotDigest: pilot?.digest,
    // Independent credentials: an OCR workstation can NEVER impersonate a
    // Gmail certificate decision, even if its own signing key is compromised.
    secret: channel === "mail" ? mailKey : ocrKey,
  })) {
    throw new AppError("UNAUTHENTICATED", "Invalid integration authentication.");
  }
  if (pilot && (!await verifyPilotIdentity(request, channel, pilot).catch(() => false) ||
      activePilot()?.digest !== pilot.digest)) {
    throw new AppError("UNAUTHENTICATED", "Invalid integration authentication.");
  }
  return pilot;
}

/**
 * Dedicated staff service principal, NOT an agency or anonymous app visitor.
 * Never accept a user ID, agency or role from an ingestion payload.
 * Requires an administrator-provisioned inactive-login service identity.
 */
export async function vfsServiceActor(): Promise<AuthUser> {
  const id = process.env.VFS_CHINA_SERVICE_ACTOR_ID;
  if (!id || !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(id))
    throw new AppError("NOT_CONFIGURED", "Dedicated VFS service account is not configured.");
  const production = requiresProductionPilot();
  if (production && activePilot()?.actorId !== id)
    throw new AppError("NOT_CONFIGURED", "VFS service identity is not eligible.");
  // Check the sentinel in SQL. A login-capable account, including one with an
  // existing session, can never stand in for the dedicated Production actor.
  const machineOnly = production ? and(
    eq(users.passwordHash, "!"), isNull(users.username), isNull(users.lastLoginAt),
    notExists(db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, users.id))),
  ) : undefined;
  const [staff] = await db.select({
    id: users.id, email: users.email, name: users.name, role: users.role,
    agencyId: users.agencyId, status: users.status, activationPending: users.activationPending,
    mustChangePassword: users.mustChangePassword, credentialVersion: users.credentialVersion,
    username: users.username,
  }).from(users).where(and(eq(users.id, id), machineOnly)).limit(1);
  if (!staff || staff.role !== "VISA_AGENT" || staff.agencyId ||
      staff.status !== "ACTIVE" || staff.activationPending || staff.mustChangePassword)
    throw new AppError("NOT_CONFIGURED", "VFS service identity is not eligible.");
  return {
    id: staff.id, email: staff.email, name: staff.name,
    username: staff.username, role: "VISA_AGENT", agencyId: null,
    userStatus: "ACTIVE", agencyStatus: null, agencyName: null,
    credentialVersion: staff.credentialVersion, mustChangePassword: false,
  };
}
