import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { accountAccessTokens, accountRecoveryRequests, agencies, auditLogs, users } from "@/db/schema";
import { generateSessionToken, hashPassword, hashToken } from "@/lib/crypto";
import { AppError, isAgencyRole, isStaffRole, type AuthUser, type Role } from "@/lib/types";
import { assertAccountManager } from "@/lib/identity-policy";
import { addressTag } from "@/lib/visa-os-gmail/secrets";
import { type IdentityTransaction, currentAccountActor, lockIdentityState, recordIdentityAudit, requireRecoveryManager, revokeUnusedAccessTokens, revokeUserAccess } from "@/lib/account-security";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { canSendActivation, channelOpen, recordMail } from "@/lib/visa-os-gmail/portal-gmail";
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

// Keep the original recovery queue usable for pre-existing cases. Only an
// audited invitation request may be resolved as an activation, and a stale
// invitation request must never turn into a password reset.
const renewalAction="INVITATION_REVIEW_REQUESTED";
const isRenewal=()=>sql<boolean>`exists(select 1 from ${auditLogs} marker
  where marker.entity='recovery_request' and marker.action=${renewalAction}
    and marker.entity_id="account_recovery_requests"."id"::text)`;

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

    await db.transaction(async (tx) => {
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
          eq(accountRecoveryRequests.status, "PENDING"), sql`not ${isRenewal()}`)).limit(1);
      // A mail-specific failure must not discard the request or invalidate
      // the last usable link. Roll back issuance to a savepoint while keeping
      // the identity lock and the same pending review in the outer transaction.
      if (user.agencyId && canSendActivation("PASSWORD_RESET")) {
        const agencyId=user.agencyId;
        try {
          const queued = await tx.transaction(async delivery => {
            if (!await channelOpen(delivery, "PASSWORD_RESET")) return false;
            const token = generateSessionToken();
            const expiresAt = accessExpiry("PASSWORD_RESET", agencyId);
            const resolution = { status: "LINK_ISSUED", resolvedAt: new Date() };
            const [request] = pending
              ? await delivery.update(accountRecoveryRequests).set(resolution).where(eq(accountRecoveryRequests.id, pending.id))
                  .returning({ id: accountRecoveryRequests.id })
              : await delivery.insert(accountRecoveryRequests).values({ identifier: normalized, userId: user.id, ...resolution })
                  .returning({ id: accountRecoveryRequests.id });

            // Public recovery never revokes an invitation, changes credentials or logs out the user.
            await delivery.delete(accountAccessTokens).where(and(eq(accountAccessTokens.userId, user.id),
              eq(accountAccessTokens.purpose, "PASSWORD_RESET"), isNull(accountAccessTokens.usedAt)));
            const [issued]=await delivery.insert(accountAccessTokens).values({
              userId: user.id, tokenHash: hashToken(token), purpose: "PASSWORD_RESET",
              credentialVersion: user.version, expiresAt, createdBy: user.id,
            }).returning({id:accountAccessTokens.id,at:accountAccessTokens.createdAt});
            await recordIdentityAudit(delivery, {
              actor: null, action: "PASSWORD_RESET_LINK_CREATED", entity: "user", entityId: user.id,
              agencyId, metadata: { method: "self_service", purpose: "PASSWORD_RESET",
                expiresAt: expiresAt.toISOString(), recoveryRequestId: request!.id },
            });
            const saved=await recordMail(delivery,{kind:"PASSWORD_RESET",sourceId:issued!.id,issuedAt:issued!.at,token,
              userId:user.id,agencyId,recoveryId:request!.id});
            if (!saved) throw Error("RECOVERY_EVENT_MISSING");
            return true;
          });
          if (queued) return;
        } catch {
          console.warn("[recovery] manual_review");
        }
      }
      if (!pending) await tx.insert(accountRecoveryRequests).values({identifier:normalized,userId:user.id});
    });
  } catch {
    console.error("[recovery] request_unavailable");
  }
  return RECOVERY_ACKNOWLEDGEMENT;
}


// A renewal request is a request for human review, never a bearer link.
// Check the server-side chain both at intake and when the manager acts.
async function expiredManualInvitation(tx: IdentityTransaction, user: {
  id:string; agencyId:string; email:string; credentialVersion:number;
}, requestedAt?:Date) {
  if(!await channelOpen(tx,"ACTIVATION"))return false;
  const tag=addressTag(user.email);
  const proof=await tx.execute(sql`
    select 1 from ${accountAccessTokens} t
    join visa_os_mail.outbox a on a.source_id=t.id and a.recipient_id=t.user_id
      and a.kind='ACTIVATION' and a.agency_id=${user.agencyId}::uuid and a.address_tag=${tag}
      and a.state='accepted' and a.outcome='accepted' and a.credential_version=t.credential_version
    join visa_os_mail.outbox m on m.parent_id=a.event_id and m.source_id=a.source_id
      and m.kind='ACTIVATION_REMINDER' and m.agency_id=a.agency_id and m.recipient_id=a.recipient_id
      and m.address_tag=a.address_tag and m.state='accepted' and m.outcome='accepted'
    where t.user_id=${user.id}::uuid and t.purpose='ACTIVATION' and t.used_at is null
      and t.credential_version=${user.credentialVersion} and t.expires_at<=statement_timestamp()
      and t.expires_at<=coalesce(${requestedAt?.toISOString()??null}::timestamptz,statement_timestamp())
      and not exists(select 1 from ${accountAccessTokens} other where other.user_id=t.user_id
        and other.purpose='ACTIVATION' and other.used_at is null and other.id<>t.id)
    limit 1`);
  return proof.rowCount===1;
}

export async function requestInvitationReview(identifier:string,ipAddress:string|null=null) {
  const normalized=identifier.trim().normalize("NFKC").toLowerCase();
  try {
    const allowed=await consumeAuthRateLimit("recovery-ip",ipAddress??"unknown",20,60*60_000);
    if(!allowed||normalized.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))return RECOVERY_ACKNOWLEDGEMENT;
    // A request to renew an invitation cannot consume the password reset quota.
    if(!await consumeAuthRateLimit(`invitation-day:${recoveryDay(new Date())}`,normalized,3,86_400_000))
      return RECOVERY_LIMIT_REACHED;
    await db.transaction(async tx=>{
      await lockIdentityState(tx);
      const matches=await tx.select({id:users.id,email:users.email,agencyId:users.agencyId,
        role:users.role,credentialVersion:users.credentialVersion,pending:users.activationPending})
        .from(users).innerJoin(agencies,and(eq(agencies.id,users.agencyId),eq(agencies.status,"ACTIVE")))
        .where(and(eq(users.status,"ACTIVE"),sql`lower(btrim(${users.email}))=${normalized}`)).limit(2);
      const user=matches.length===1?matches[0]:undefined;
      if(!user?.agencyId||!user.pending||!isAgencyRole(user.role))return;
      if(!await expiredManualInvitation(tx,{...user,agencyId:user.agencyId}))return;
      const [existing]=await tx.select({id:accountRecoveryRequests.id}).from(accountRecoveryRequests)
        .where(and(eq(accountRecoveryRequests.userId,user.id),eq(accountRecoveryRequests.identifier,normalized),
          eq(accountRecoveryRequests.status,"PENDING"),isRenewal())).limit(1);
      if(!existing){
        const [request]=await tx.insert(accountRecoveryRequests).values({identifier:normalized,userId:user.id})
          .returning({id:accountRecoveryRequests.id});
        await recordIdentityAudit(tx,{actor:null,action:renewalAction,entity:"recovery_request",entityId:request!.id});
      }
    });
  }catch{ console.warn("[recovery] renewal_unavailable"); }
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
      const [request] = await tx.select({status:accountRecoveryRequests.status,userId:accountRecoveryRequests.userId,
        createdAt:accountRecoveryRequests.createdAt,identifier:accountRecoveryRequests.identifier,renewal:isRenewal()})
        .from(accountRecoveryRequests).where(eq(accountRecoveryRequests.id, requestId)).limit(1);
      if (!request || request.status !== "PENDING" || request.userId !== userId) throw new AppError("VALIDATION", "This recovery request is no longer actionable.");
      if(request.renewal||purpose==="ACTIVATION"){
        if(!request.renewal||!row.user.agencyId||purpose!=="ACTIVATION"||!row.user.activationPending||!isAgencyRole(row.user.role)||
           row.user.email.trim().normalize("NFKC").toLowerCase()!==request.identifier||
           !await expiredManualInvitation(tx,{...row.user,agencyId:row.user.agencyId},request.createdAt)){
          throw new AppError("VALIDATION","This recovery request is no longer actionable.");
        }
      }
      await tx.update(accountRecoveryRequests).set({ status: "LINK_ISSUED", resolvedBy: current.id, resolvedAt: new Date() }).where(eq(accountRecoveryRequests.id, requestId));
    }
    const expiresAt = accessExpiry(purpose, row.user.agencyId);
    await revokeUnusedAccessTokens(tx, userId);
    const [issued]=await tx.insert(accountAccessTokens).values({ userId, tokenHash: hashToken(token), purpose, credentialVersion: row.user.credentialVersion, expiresAt, createdBy: current.id })
      .returning({id:accountAccessTokens.id,at:accountAccessTokens.createdAt});
    if(row.user.agencyId){
      const queued=await recordMail(tx,{kind:purpose,sourceId:issued!.id,issuedAt:issued!.at,token,userId,agencyId:row.user.agencyId,recoveryId:requestId});
      if(requestId&&purpose==="ACTIVATION"&&!queued)throw new AppError("VALIDATION","The access link could not be generated.");
    }
    await recordIdentityAudit(tx, { actor: current, action: purpose === "ACTIVATION" ? "ACTIVATION_LINK_CREATED" : "PASSWORD_RESET_LINK_CREATED", entity: "user", entityId: userId,
      agencyId: row.user.agencyId, metadata: { purpose, expiresAt: expiresAt.toISOString(), recoveryRequestId: requestId } });
    return { user: row.user, expiresAt };
  });
  if (process.env.TRANSACTIONAL_EMAIL_PROVIDER !== "gmail-api") {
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
  await db.transaction(async (tx) => {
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
    if(row.user.agencyId)await recordMail(tx,{
      kind:row.token.purpose==="ACTIVATION"||row.user.activationPending?"ACCOUNT_READY":"PASSWORD_CHANGED",
      userId:row.user.id,agencyId:row.user.agencyId,version,
    });
  });
}

export async function listRecoveryQueue(actor: AuthUser) {
  return db.transaction(async (tx) => {
    await requireRecoveryManager(actor, tx);
    return tx.select({ request: accountRecoveryRequests, name: users.name, username: users.username, email: users.email, userStatus: users.status, activationPending: users.activationPending, renewal:isRenewal(),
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
