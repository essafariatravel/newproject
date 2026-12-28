import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { accountAccessTokens, accountRecoveryRequests, agencies, users } from "@/db/schema";
import { generateSessionToken, hashPassword, hashToken } from "@/lib/crypto";
import { AppError, isAgencyRole, isStaffRole, type AuthUser, type Role } from "@/lib/types";
import { assertAccountManager } from "@/lib/identity-policy";
import { currentAccountActor, lockIdentityState, recordIdentityAudit, requireRecoveryManager, revokeUnusedAccessTokens, revokeUserAccess } from "@/lib/account-security";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { canSendActivation, queueGmailAccess, queueStaffNotice, queueAccountNotice } from "@/lib/visa-os-gmail/portal-gmail";
import { sendSecureAccessEmail } from "@/lib/transactional-email";
import { assertSafePassword } from '@/lib/password-policy';
import { readStaffProfile } from '@/lib/staff-profile';

export const RECOVERY_ACKNOWLEDGEMENT = "If this account is eligible, your access request will be reviewed. Contact your account manager if you need help.";
export const RECOVERY_LIMIT_REACHED = "RECOVERY_LIMIT_REACHED";
export const RESET_TOKEN_TTL_HOURS = 24;
const STAFF_RESET_TOKEN_TTL_HOURS = 2;
export const ACCESS_ACTIVATION_TTL_HOURS = 24;
const tokenShape = /^[A-Za-z0-9_-]{20,90}$/;
const localDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Algiers", year: "numeric", month: "2-digit", day: "2-digit",
});

export function recoveryDay(now: Date) {
  return localDay.format(now);
}

function accessExpiry(purpose: "ACTIVATION" | "PASSWORD_RESET", agencyId: string | null) {
  const hours = purpose === "ACTIVATION" ? ACCESS_ACTIVATION_TTL_HOURS
    : agencyId ? RESET_TOKEN_TTL_HOURS : STAFF_RESET_TOKEN_TTL_HOURS;
  return new Date(Date.now() + hours * 3_600_000);
}

/** Count submissions before looking up the account. The public limit must not reveal membership. */
export async function requestAccountRecovery(identifier: string, ipAddress: string | null = null): Promise<string> {
  const normalized = identifier.trim().normalize("NFKC").toLowerCase();
  try {
    const ipAllowed = await consumeAuthRateLimit("recovery-ip", ipAddress ?? "unknown", 20, 60 * 60_000);
    if (!ipAllowed || normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return RECOVERY_ACKNOWLEDGEMENT;
    }
    // The key changes at midnight in Algiers. The shared, atomic upsert counts
    // across devices, IPs and server instances. Stale buckets are pruned by the limiter.
    const day = recoveryDay(new Date());
    const allowed = await consumeAuthRateLimit(`recovery-day:${day}`, normalized, 3, 86_400_000);
    if (!allowed) return RECOVERY_LIMIT_REACHED;

    const queued = await db.transaction(async (tx) => {
      await lockIdentityState(tx);
      const matches = await tx.select({
        id: users.id, email: users.email, agencyId: users.agencyId, role: users.role,
        version: users.credentialVersion, pending: users.activationPending, agencyStatus: agencies.status,
      }).from(users).leftJoin(agencies, eq(users.agencyId, agencies.id))
        .where(and(eq(users.status, "ACTIVE"), sql`lower(btrim(${users.email}))=${normalized}`)).limit(2);
      const user = matches.length === 1 ? matches[0] : undefined;
      if (!user || user.pending) return;
      if (user.agencyId ? !isAgencyRole(user.role) || user.agencyStatus !== "ACTIVE" : !isStaffRole(user.role)) return;

      const [pending] = await tx.select({ id: accountRecoveryRequests.id }).from(accountRecoveryRequests)
        .where(and(eq(accountRecoveryRequests.userId, user.id), eq(accountRecoveryRequests.identifier, normalized),
          eq(accountRecoveryRequests.status, "PENDING"))).limit(1);
      // Staff always require review. When the access channel is disabled,
      // leave the manual fallback available instead of issuing an unusable link.
      if (!user.agencyId || !canSendActivation()) {
        if (pending) return;
        const [created] = await tx.insert(accountRecoveryRequests).values({ identifier: normalized, userId: user.id })
          .returning({ id: accountRecoveryRequests.id });
        return { kind: "review" as const, id: created!.id };
      }

      const token = generateSessionToken();
      const expiresAt = accessExpiry("PASSWORD_RESET", user.agencyId);
      const resolution = { status: "LINK_ISSUED", resolvedAt: new Date() };
      const [request] = pending
        ? await tx.update(accountRecoveryRequests).set(resolution).where(eq(accountRecoveryRequests.id, pending.id))
            .returning({ id: accountRecoveryRequests.id })
        : await tx.insert(accountRecoveryRequests).values({ identifier: normalized, userId: user.id, ...resolution })
            .returning({ id: accountRecoveryRequests.id });

      // Public recovery never revokes an invitation, changes credentials or logs out the user.
      await tx.delete(accountAccessTokens).where(and(eq(accountAccessTokens.userId, user.id),
        eq(accountAccessTokens.purpose, "PASSWORD_RESET"), isNull(accountAccessTokens.usedAt)));
      await tx.insert(accountAccessTokens).values({
        userId: user.id, tokenHash: hashToken(token), purpose: "PASSWORD_RESET",
        credentialVersion: user.version, expiresAt, createdBy: user.id,
      });
      await recordIdentityAudit(tx, {
        actor: null, action: "PASSWORD_RESET_LINK_CREATED", entity: "user", entityId: user.id,
        agencyId: user.agencyId, metadata: { method: "self_service", purpose: "PASSWORD_RESET",
          expiresAt: expiresAt.toISOString(), recoveryRequestId: request!.id },
      });
      return { kind: "agency" as const, token, userId: user.id, agencyId: user.agencyId, issuedTo: user.email };
    });
    if (queued?.kind === "review") queueStaffNotice(queued.id, "RECOVERY_REQUESTED");
    if (queued?.kind === "agency") {
      queueGmailAccess({ type: "PASSWORD_RESET", token: queued.token, userId: queued.userId,
        agencyId: queued.agencyId, issuedTo: queued.issuedTo });
    }
  } catch (err) {
    console.error("[recovery] request could not be queued", err instanceof Error ? err.name : "unknown");
  }
  return RECOVERY_ACKNOWLEDGEMENT;
}

export async function issueAccessToken(actor: AuthUser, userId: string, purpose: "ACTIVATION" | "PASSWORD_RESET" = "PASSWORD_RESET", requestId?: string) {
  const token = generateSessionToken();
  const { user, expiresAt } = await db.transaction(async (tx) => {
    await lockIdentityState(tx);
    const current = requestId ? await requireRecoveryManager(actor, tx) : await currentAccountActor(tx, actor);
    const [row] = await tx.select({ user: users, agencyStatus: agencies.status }).from(users)
      .leftJoin(agencies, eq(users.agencyId, agencies.id)).where(eq(users.id, userId)).limit(1);
    if (!row) throw new AppError("NOT_FOUND", "User not found.");
    const profile=row.user.agencyId?null:await readStaffProfile(tx,row.user.id);
    assertAccountManager(current, {...row.user,staffPermissions:profile?.staffPermissions??null});
    if (row.user.status !== "ACTIVE" || (row.user.agencyId && row.agencyStatus !== "ACTIVE")) throw new AppError("VALIDATION", "Reactivate this account and agency before issuing access.");
    if (requestId) {
      const [request] = await tx.select().from(accountRecoveryRequests).where(eq(accountRecoveryRequests.id, requestId)).limit(1);
      if (!request || request.status !== "PENDING" || request.userId !== userId) throw new AppError("VALIDATION", "This recovery request is no longer actionable.");
      await tx.update(accountRecoveryRequests).set({ status: "LINK_ISSUED", resolvedBy: current.id, resolvedAt: new Date() }).where(eq(accountRecoveryRequests.id, requestId));
    }
    const expiresAt = accessExpiry(purpose, row.user.agencyId);
    await revokeUnusedAccessTokens(tx, userId);
    await tx.insert(accountAccessTokens).values({ userId, tokenHash: hashToken(token), purpose, credentialVersion: row.user.credentialVersion, expiresAt, createdBy: current.id });
    await recordIdentityAudit(tx, { actor: current, action: purpose === "ACTIVATION" ? "ACTIVATION_LINK_CREATED" : "PASSWORD_RESET_LINK_CREATED", entity: "user", entityId: userId,
      agencyId: row.user.agencyId, metadata: { purpose, expiresAt: expiresAt.toISOString(), recoveryRequestId: requestId } });
    return { user: row.user, expiresAt };
  });
  if (process.env.TRANSACTIONAL_EMAIL_PROVIDER === "gmail-api") {
    queueGmailAccess({ type: purpose, token, userId: user.id, agencyId: user.agencyId, issuedTo: user.email });
  } else {
    await sendSecureAccessEmail({
      to: user.email,
      name: user.name,
      purpose,
      path: `/reset-access/${token}`,
      expiresAt,
    });
  }
  return { token, expiresAt, username: user.username, email: user.email, name: user.name };
}

export async function resolveAccessToken(token: string) {
  if (!tokenShape.test(token)) return null;
  const [row] = await db.select({ token: accountAccessTokens, user: users, agencyStatus: agencies.status }).from(accountAccessTokens)
    .innerJoin(users, eq(users.id, accountAccessTokens.userId)).leftJoin(agencies, eq(users.agencyId, agencies.id))
    .where(and(eq(accountAccessTokens.tokenHash, hashToken(token)), isNull(accountAccessTokens.usedAt), gt(accountAccessTokens.expiresAt, new Date()),
      eq(accountAccessTokens.credentialVersion, users.credentialVersion))).limit(1);
  if (!row || row.user.status !== "ACTIVE" || (row.user.agencyId && row.agencyStatus !== "ACTIVE")) return null;
  return { name: row.user.name, username: row.user.username, email: row.user.email, expiresAt: row.token.expiresAt };
}

/** Password replacement, token consumption and every revocation share one transaction. */
export async function resetAccountFromToken(token: string, password: string): Promise<void> {
  if (!tokenShape.test(token)) throw new AppError("INVALID_TOKEN", "This access link is invalid or has expired.");
  assertSafePassword(password);
  const passwordHash = await hashPassword(password);
  const consumed = await db.transaction(async (tx) => {
    await lockIdentityState(tx);
    const [row] = await tx.select({ token: accountAccessTokens, user: users, agencyStatus: agencies.status }).from(accountAccessTokens)
      .innerJoin(users, eq(users.id, accountAccessTokens.userId)).leftJoin(agencies, eq(users.agencyId, agencies.id))
      .where(and(eq(accountAccessTokens.tokenHash, hashToken(token)), isNull(accountAccessTokens.usedAt), gt(accountAccessTokens.expiresAt, new Date()),
        eq(accountAccessTokens.credentialVersion, users.credentialVersion))).limit(1);
    if (!row || !["ACTIVATION", "PASSWORD_RESET"].includes(row.token.purpose) || row.user.status !== "ACTIVE" ||
      (row.user.agencyId && row.agencyStatus !== "ACTIVE")) throw new AppError("INVALID_TOKEN", "This access link is invalid or has expired.");
    await tx.update(accountAccessTokens).set({ usedAt: new Date() }).where(eq(accountAccessTokens.id, row.token.id));
    await tx.update(users).set({ passwordHash, activationPending: false, mustChangePassword: false, updatedAt: new Date() }).where(eq(users.id, row.user.id));
    const version = await revokeUserAccess(tx, row.user.id);
    await recordIdentityAudit(tx, { actor: { id: row.user.id, email: row.user.email, username: row.user.username, name: row.user.name, role: row.user.role as Role,
      agencyId: row.user.agencyId, userStatus: row.user.status, agencyStatus: row.agencyStatus, agencyName: null }, action: "PASSWORD_RESET", entity: "user", entityId: row.user.id,
      agencyId: row.user.agencyId, metadata: { method: "single_use_access_link" } });
    return {userId:row.user.id, purpose:row.token.purpose, version};
  });
  queueAccountNotice(consumed.userId,consumed.version,consumed.purpose==="ACTIVATION"?"ACCOUNT_READY":"PASSWORD_CHANGED");
}

export async function listRecoveryQueue(actor: AuthUser) {
  return db.transaction(async (tx) => {
    await requireRecoveryManager(actor, tx);
    return tx.select({ request: accountRecoveryRequests, name: users.name, username: users.username, email: users.email, userStatus: users.status,
      agencyId: users.agencyId, agencyName: agencies.legalName, agencyStatus: agencies.status }).from(accountRecoveryRequests)
      .leftJoin(users, eq(accountRecoveryRequests.userId, users.id)).leftJoin(agencies, eq(users.agencyId, agencies.id))
      .where(eq(accountRecoveryRequests.status, "PENDING")).orderBy(desc(accountRecoveryRequests.createdAt)).limit(100);
  });
}

export async function closeRecoveryRequest(actor: AuthUser, requestId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockIdentityState(tx);
    const current = await requireRecoveryManager(actor, tx);
    const changed = await tx.update(accountRecoveryRequests).set({ status: "CLOSED", resolvedAt: new Date(), resolvedBy: current.id })
      .where(and(eq(accountRecoveryRequests.id, requestId), eq(accountRecoveryRequests.status, "PENDING"))).returning({ id: accountRecoveryRequests.id });
    if (changed.length) await recordIdentityAudit(tx, { actor: current, action: "RECOVERY_REQUEST_CLOSED", entity: "recovery_request", entityId: requestId });
  });
}
