// Imports restricted to server-side services. No Next.js Server Action or HTTP endpoint.
import { after } from "next/server";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { db, pool } from "@/lib/db";
import { hashToken } from "@/lib/crypto";
import { accountAccessTokens, accountActivationTokens, agencyRegistrations, agencies,
  applications, documentRequests, notifications, users } from "@/db/schema";
import { gmailReadiness, sendGmail, type AccessKind, type PortalMail } from "./gmail.mjs";

function background(flag: "VISA_OS_GMAIL_ACCESS" | "VISA_OS_GMAIL_UPDATES", task: () => Promise<void>) {
  if (process.env.VERCEL_ENV !== "production" || process.env[flag] !== "1" || !gmailReadiness().ready) return;
  try {
    after(async () => {
      try { await task(); }
      catch { console.warn("[portal-mail] dispatch_unavailable"); }
    });
  } catch { console.warn("[portal-mail] no_request_context"); }
}

async function deliver(input: PortalMail) {
  const result = await sendGmail(pool, input);
  if (result !== "accepted" && result !== "duplicate") {
    console.warn("[portal-mail]", { type: input.type, result });
  }
}

const agencyRoles = ["AGENCY_ADMIN", "AGENCY_USER"];
const activeOwner = and(eq(users.status, "ACTIVE"), eq(agencies.status, "ACTIVE"), inArray(users.role, agencyRoles));

export function queueGmailUpdates(eventIds: string[]) {
  if (!eventIds.length) return;
  background("VISA_OS_GMAIL_UPDATES", async () => {
    // Reconstruct the recipient from the committed notification and the actual dossier.
    // A staff user, a suspended agency or a mismatched owner is excluded by these joins.
    const rows = await db.select({
      eventId: notifications.id, type: notifications.type, to: users.email,
      locale: agencyRegistrations.locale, openRequest: documentRequests.id,
      decidedAt: applications.decisionAt,
    }).from(notifications)
      .innerJoin(users, eq(users.id, notifications.userId))
      .innerJoin(agencies, and(eq(agencies.id, users.agencyId), eq(agencies.id, notifications.agencyId)))
      .innerJoin(applications, and(eq(applications.id, notifications.applicationId), eq(applications.agencyId, agencies.id)))
      .leftJoin(documentRequests, and(eq(documentRequests.id, notifications.documentRequestId),
        eq(documentRequests.applicationId, applications.id), eq(documentRequests.status, "OPEN")))
      .leftJoin(agencyRegistrations, and(eq(agencyRegistrations.agencyId, agencies.id), eq(agencyRegistrations.status, "APPROVED")))
      .where(and(inArray(notifications.id, eventIds), activeOwner,
        inArray(notifications.type, ["DOCUMENT_REQUESTED", "APPLICATION_DECISION"])));
    for (const r of rows) {
      if (r.type !== "DOCUMENT_REQUESTED" && r.type !== "APPLICATION_DECISION") continue;
      if (r.type === "DOCUMENT_REQUESTED" ? !r.openRequest : !r.decidedAt) continue;
      await deliver({eventId: r.eventId, type: r.type, to: r.to, locale: r.locale ?? "fr"});
    }
  });
}

export function queueGmailAccess(input: {
  type: AccessKind; token: string; userId: string | null; agencyId: string | null; issuedTo: string;
}) {
  const {type, token, agencyId, userId, issuedTo} = input;
  if (!agencyId || !userId) return;
  background("VISA_OS_GMAIL_ACCESS", async () => {
    // Resolve against the current account after commit. Never enqueue the raw link in SQL.
    const hash = hashToken(token);
    const validUser = and(activeOwner, eq(users.id, userId), eq(agencies.id, agencyId), eq(users.email, issuedTo));
    if (type === "REGISTRATION_ACTIVATION") {
      const a = accountActivationTokens;
      const [r] = await db.select({
        eventId: a.id, to: users.email, locale: agencyRegistrations.locale, expiresAt: a.expiresAt,
      }).from(a).innerJoin(users, eq(users.id, a.userId)).innerJoin(agencies, eq(agencies.id, users.agencyId))
        .innerJoin(agencyRegistrations, and(eq(agencyRegistrations.agencyId, agencies.id),
          eq(agencyRegistrations.adminUserId, users.id), eq(agencyRegistrations.status, "APPROVED")))
        .where(and(validUser, eq(users.role, "AGENCY_ADMIN"), eq(a.tokenHash, hash),
          eq(a.purpose, "AGENCY_ADMIN_ACTIVATION"), isNull(a.usedAt), gt(a.expiresAt, new Date()))).limit(1);
      if (r) await deliver({...r, type, path: "/activate/" + token});
      return;
    }
    const a = accountAccessTokens;
    const [r] = await db.select({
      eventId: a.id, to: users.email, locale: agencyRegistrations.locale, expiresAt: a.expiresAt,
    }).from(a).innerJoin(users, eq(users.id, a.userId)).innerJoin(agencies, eq(agencies.id, users.agencyId))
      .leftJoin(agencyRegistrations, and(eq(agencyRegistrations.agencyId, agencies.id), eq(agencyRegistrations.status, "APPROVED")))
      .where(and(validUser, eq(a.tokenHash, hash), eq(a.purpose, type), isNull(a.usedAt),
        eq(a.credentialVersion, users.credentialVersion), gt(a.expiresAt, new Date()))).limit(1);
    if (r) await deliver({...r, locale: r.locale ?? "fr", type, path: "/reset-access/" + token});
  });
}
