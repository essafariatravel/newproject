import { and, eq, sql } from "drizzle-orm";
import { agencies, auditLogs } from "@/db/schema";
import { db } from "@/lib/db";
import { AppError, type AuthUser } from "@/lib/types";
import { requireGrowthAccess, requireGrowthWrite } from "@/lib/agency-growth-access";
import { ACTIVATION_CAMPAIGN, CAMPAIGN_EVENT, matchCampaign, readImportedContact, type CampaignManifest } from "@/lib/agency-growth-v2";
import { GROWTH_ENTITY } from "@/lib/agency-growth";

export async function loadImportedContacts(user: AuthUser) {
  requireGrowthAccess(user);
  const rows = await db.select({ agencyId: auditLogs.agencyId, metadata: auditLogs.metadata })
    .from(auditLogs).where(and(eq(auditLogs.entity, GROWTH_ENTITY), eq(auditLogs.action, CAMPAIGN_EVENT)));
  return rows.flatMap(r => { const c = readImportedContact(r); return c ? [c] : []; });
}

export async function reconcileCampaign(user: AuthUser, manifest: CampaignManifest, write: boolean) {
  requireGrowthAccess(user);
  if (user.role !== "SUPER_ADMIN") throw new AppError("FORBIDDEN", "Only the super administrator can reconcile a campaign.");
  if (write) requireGrowthWrite(user);
  // Validate every recipient against all agency records, including suspended ones.
  // Serialize imports across serverless instances, and lock mapped agencies in deterministic order.
  return db.transaction(async tx => {
    if (write) await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ACTIVATION_CAMPAIGN}))`);
    const directory = await tx.select({
      id: agencies.id, email: agencies.email, legalName: agencies.legalName,
      tradingName: agencies.tradingName, status: agencies.status,
    }).from(agencies);
    const existing = await tx.select({ agencyId: auditLogs.agencyId, metadata: auditLogs.metadata })
      .from(auditLogs).where(and(eq(auditLogs.entity, GROWTH_ENTITY), eq(auditLogs.action, CAMPAIGN_EVENT)));
    const previous = existing.flatMap(r => { const c = readImportedContact(r); return c ? [c] : []; });
    const ids = new Set(previous.map(x => x.agencyId)), messages = new Set(previous.map(x => x.messageId));
    const result = { total: manifest.entries.length, matched: 0, already: 0, inserted: 0, unmatched: 0, ambiguous: 0, suspectedTest: 0, conflicts: 0 };
    const matches = matchCampaign(manifest.entries, directory);
    for (const m of matches.sort((a,b) => (a.agencyId ?? "").localeCompare(b.agencyId ?? ""))) {
      if (!m.agencyId) { if(m.result !== "matched") result[m.result]++; continue; }
      const id = m.agencyId;
      result.matched++;
      if (ids.has(id) || messages.has(m.entry.messageId)) {
        if (previous.some(x => x.agencyId === id && x.messageId === m.entry.messageId)) result.already++;
        else result.conflicts++;
        continue;
      }
      if (!write) { ids.add(id); messages.add(m.entry.messageId); continue; }
      const [locked] = await tx.select({ id: agencies.id, email: agencies.email, legalName: agencies.legalName, tradingName: agencies.tradingName, status: agencies.status })
        .from(agencies).where(eq(agencies.id, id)).for("update");
      if (!locked || matchCampaign([m.entry], [locked])[0]?.agencyId !== id) { result.conflicts++; continue; }
      await tx.insert(auditLogs).values({
        actorId: user.id, actorEmail: user.email, actorRole: user.role, agencyId: id,
        action: CAMPAIGN_EVENT, entity: GROWTH_ENTITY, entityId: id,
        // Audit createdAt is import time, sentAt is the historical observation. No email address or email body persisted.
        metadata: { source: "gmail_export", channel: "EMAIL", campaignId: ACTIVATION_CAMPAIGN,
          messageId: m.entry.messageId, sentAt: m.entry.sentAt, delivery: "sent_not_confirmed_delivered" },
      });
      ids.add(id); messages.add(m.entry.messageId); result.inserted++;
    }
    return result;
  }, { isolationLevel: "serializable", accessMode: write ? "read write" : "read only" });
}
