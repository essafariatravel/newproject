import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { agencies, agencyRegistrations, applications, auditLogs, users } from "@/db/schema";
import { db } from "@/lib/db";
import { requireGrowthAccess, requireGrowthWrite } from "@/lib/agency-growth-access";
import { loadImportedContacts } from "@/lib/agency-growth-campaign-data";
import { CAMPAIGN_EVENT, campaignMetrics, latestDate, priorityScore, readImportedContact, suspectedTestAccount } from "@/lib/agency-growth-v2";
import { actionQueue, followUpDate, latestActivity } from "@/lib/agency-growth-v3";
import { AppError, type AuthUser } from "@/lib/types";
import {
  classifyGrowth, contactLogAllowed, firstWithinDays, GROWTH_ENTITY, GROWTH_EVENTS,
  nextGrowthAction, toGrowthDate, type GrowthChannel, type GrowthEvent,
} from "@/lib/agency-growth";

const PENDING = ["PENDING", "UNDER_REVIEW", "MORE_INFORMATION_REQUIRED"];


/** Read model: aggregate each population independently to avoid Cartesian counts.
 * Only submitted_at, not draft creation or document activity, is a conversion.
 * No applicant data, credentials, wallet balances or document contents are selected.
 */
export async function loadAgencyGrowth(user: AuthUser, now = new Date()) {
  requireGrowthAccess(user);
  const applicationStats = db.select({
    agencyId: applications.agencyId,
    submitted: sql<number>`count(*)::int`.as("submitted_count"),
    first: sql<Date | null>`min(${applications.submittedAt})`.as("first_submitted"),
    last: sql<Date | null>`max(${applications.submittedAt})`.as("last_submitted"),
  }).from(applications).where(isNotNull(applications.submittedAt))
    .groupBy(applications.agencyId).as("growth_application_stats");

  const memberStats = db.select({
    agencyId: users.agencyId,
    activeCount: sql<number>`count(*) filter (where ${users.status} = 'ACTIVE')::int`.as("active_count"),
    readyCount: sql<number>`count(*) filter (where ${users.status} = 'ACTIVE' and not ${users.activationPending})::int`.as("ready_count"),
    lastLogin: sql<Date | null>`max(${users.lastLoginAt})`.as("last_login"),
  }).from(users).where(and(isNotNull(users.agencyId), inArray(users.role, ["AGENCY_ADMIN", "AGENCY_USER"])))
    .groupBy(users.agencyId).as("growth_member_stats");

  const contactStats = db.select({
    agencyId: auditLogs.agencyId,
    lastContact: sql<Date | null>`max(${auditLogs.createdAt}) filter (where ${auditLogs.action} = 'AGENCY_GROWTH_CONTACT')`.as("last_contact"),
    lastResponse: sql<Date | null>`max(${auditLogs.createdAt}) filter (where ${auditLogs.action} = 'AGENCY_GROWTH_RESPONSE')`.as("last_response"),
    suppressed: sql<boolean>`bool_or(${auditLogs.action} = 'AGENCY_GROWTH_OPT_OUT')`.as("suppressed"),
  }).from(auditLogs).where(and(eq(auditLogs.entity, GROWTH_ENTITY), inArray(auditLogs.action, [...GROWTH_EVENTS])))
    .groupBy(auditLogs.agencyId).as("growth_contact_stats");

  const cutoff = new Date(now.getTime() - 30 * 86_400_000);
  const [rawAgencies, pending, registrationCounts, imported] = await Promise.all([
    db.select({
      id: agencies.id, legalName: agencies.legalName, tradingName: agencies.tradingName,
      city: agencies.city, createdAt: agencies.createdAt,
      submitted: sql<number>`coalesce(${applicationStats.submitted}, 0)::int`,
      firstSubmitted: applicationStats.first,
      lastSubmitted: applicationStats.last,
      activeUsers: sql<number>`coalesce(${memberStats.activeCount}, 0)::int`,
      readyUsers: sql<number>`coalesce(${memberStats.readyCount}, 0)::int`,
      lastLogin: memberStats.lastLogin, lastContact: contactStats.lastContact, lastResponse: contactStats.lastResponse,
      suppressed: sql<boolean>`coalesce(${contactStats.suppressed}, false)`,
    }).from(agencies)
      .leftJoin(applicationStats, eq(applicationStats.agencyId, agencies.id))
      .leftJoin(memberStats, eq(memberStats.agencyId, agencies.id))
      .leftJoin(contactStats, eq(contactStats.agencyId, agencies.id))
      .where(eq(agencies.status, "ACTIVE")).orderBy(asc(agencies.legalName)),
    db.select({
      id: agencyRegistrations.id, legalName: agencyRegistrations.legalName,
      tradingName: agencyRegistrations.tradingName, city: agencyRegistrations.city,
      status: agencyRegistrations.status, createdAt: agencyRegistrations.createdAt,
    }).from(agencyRegistrations).where(inArray(agencyRegistrations.status, PENDING))
      .orderBy(desc(agencyRegistrations.createdAt)),
    db.select({ legalName: agencyRegistrations.legalName, tradingName: agencyRegistrations.tradingName, status: agencyRegistrations.status, createdAt: agencyRegistrations.createdAt, decidedAt: agencyRegistrations.decidedAt }).from(agencyRegistrations).where(sql`(${agencyRegistrations.createdAt} >= ${cutoff} and ${agencyRegistrations.createdAt} <= ${now}) or (${agencyRegistrations.status} = 'APPROVED' and ${agencyRegistrations.decidedAt} >= ${cutoff} and ${agencyRegistrations.decidedAt} <= ${now})`),
    loadImportedContacts(user),
  ]);

  const importedByAgency = new Map<string, Date>();
  for (const c of imported) importedByAgency.set(c.agencyId, latestDate(importedByAgency.get(c.agencyId) ?? null, c.sentAt)!);
  const accounts = rawAgencies.map((row) => {
    const firstSubmitted = toGrowthDate(row.firstSubmitted);
    const lastSubmitted = toGrowthDate(row.lastSubmitted);
    const lastManualContact = toGrowthDate(row.lastContact);
    const campaignContact = importedByAgency.get(row.id) ?? null;
    const lastContact = latestDate(lastManualContact, campaignContact);
    const lastResponse = toGrowthDate(row.lastResponse);
    const lastLogin = toGrowthDate(row.lastLogin);
    const createdAt = toGrowthDate(row.createdAt);
    const submitted = Number(row.submitted);
    const stage = classifyGrowth(submitted, firstSubmitted, lastSubmitted, now);
    const action = nextGrowthAction({
      stage, createdAt, activeUsers: Number(row.activeUsers), readyUsers: Number(row.readyUsers),
      lastLogin, lastContact, suppressed: row.suppressed,
    }, now);
    return {
      id: row.id, legalName: row.legalName, name: row.tradingName?.trim() || row.legalName,
      city: row.city, createdAt, submitted, firstSubmitted, lastSubmitted, lastLogin, lastContact, lastResponse,
      activeUsers: Number(row.activeUsers), suppressed: row.suppressed, stage, action,
      queue: actionQueue(action), nextFollowUp: action === "cooldown" ? followUpDate(lastContact, now) : null,
      latestActivity: latestActivity(createdAt, lastSubmitted, lastLogin, lastContact, lastResponse),
      lastManualContact, campaignContact, suspectedTest: suspectedTestAccount(row.legalName, row.tradingName),
      priority: priorityScore(stage, action, lastLogin, createdAt, now),
      canLogContact: contactLogAllowed(row.suppressed, lastContact, now),
    };
  });
  const registrations = pending.map((row) => ({
    id: row.id, legalName: row.legalName, name: row.tradingName?.trim() || row.legalName,
    city: row.city, status: row.status, createdAt: toGrowthDate(row.createdAt),
    suspectedTest: suspectedTestAccount(row.legalName, row.tradingName),
    queue: actionQueue("registration"), latestActivity: toGrowthDate(row.createdAt),
    priority: priorityScore("acquisition", "registration", null, toGrowthDate(row.createdAt), now),
  }));
  const realAccounts = accounts.filter(a => !a.suspectedTest);
  const realRegistrations = registrations.filter(r => !r.suspectedTest);
  const recent = registrationCounts.filter(r => !suspectedTestAccount(r.legalName, r.tradingName));
  const converted = realAccounts.filter((a) => a.submitted > 0 && a.stage !== "review");
  const inWindow = (d: Date | null) => !!d && d >= cutoff && d <= now;
  return {
    accounts: realAccounts, registrations: realRegistrations,
    flaggedAccounts: accounts.filter(a => a.suspectedTest), flaggedRegistrations: registrations.filter(r => r.suspectedTest),
    campaign: campaignMetrics(imported, realAccounts, now),
    summary: {
      active: realAccounts.length, converted: converted.length,
      first30: converted.filter((a) => firstWithinDays(a.firstSubmitted, now, 30)).length,
      repeat: converted.filter((a) => a.submitted >= 2).length,
      received30: recent.filter(r => inWindow(toGrowthDate(r.createdAt))).length,
      approved30: recent.filter(r => r.status === "APPROVED" && inWindow(toGrowthDate(r.decidedAt))).length,
      suppressed: realAccounts.filter((a) => a.suppressed).length,
      loggedContacts: realAccounts.filter((a) => a.lastManualContact !== null).length,
      loggedReplies: realAccounts.filter((a) => a.lastResponse !== null).length,
    },
  };
}

/** Manual journal only: record a completed action; never send an email or a message.
 * Lock the agency row so concurrent submissions cannot bypass the cooldown or opt-out.
 * An opt-out is deliberately sticky; it is not inferred from registration consent.
 */
export async function recordGrowthEvent(user: AuthUser, input: {
  agencyId: string; event: GrowthEvent; channel: GrowthChannel;
}, messages: { unavailable: string; suppressed: string; cooldown: string; alreadySuppressed: string }) {
  requireGrowthWrite(user);
  await db.transaction(async (tx) => {
    const [agency] = await tx.select({ id: agencies.id, status: agencies.status, legalName: agencies.legalName, tradingName: agencies.tradingName })
      .from(agencies).where(eq(agencies.id, input.agencyId)).for("update");
    if (!agency || agency.status !== "ACTIVE" || suspectedTestAccount(agency.legalName, agency.tradingName)) throw new AppError("BAD_STATE", messages.unavailable);

    const [state] = await tx.select({
      lastContact: sql<Date | null>`max(${auditLogs.createdAt}) filter (where ${auditLogs.action} = 'AGENCY_GROWTH_CONTACT')`,
      suppressed: sql<boolean>`coalesce(bool_or(${auditLogs.action} = 'AGENCY_GROWTH_OPT_OUT'), false)`,
    }).from(auditLogs).where(and(eq(auditLogs.entity, GROWTH_ENTITY), eq(auditLogs.agencyId, agency.id)));
    const campaignRows = await tx.select({ agencyId: auditLogs.agencyId, metadata: auditLogs.metadata }).from(auditLogs)
      .where(and(eq(auditLogs.entity, GROWTH_ENTITY), eq(auditLogs.agencyId, agency.id), eq(auditLogs.action, CAMPAIGN_EVENT)));
    const lastCampaign = campaignRows.reduce<Date | null>((last, row) => latestDate(last, readImportedContact(row)?.sentAt ?? null), null);
    const suppressed = state?.suppressed ?? false;
    if (input.event === "AGENCY_GROWTH_OPT_OUT" && suppressed) {
      throw new AppError("BAD_STATE", messages.alreadySuppressed);
    }
    if (input.event === "AGENCY_GROWTH_CONTACT") {
      if (suppressed) throw new AppError("BAD_STATE", messages.suppressed);
      if (!contactLogAllowed(false, latestDate(toGrowthDate(state?.lastContact), lastCampaign), new Date())) {
        throw new AppError("BAD_STATE", messages.cooldown);
      }
    }
    // Do not use the best-effort audit helper: failure here must abort the action.
    await tx.insert(auditLogs).values({
      actorId: user.id, actorEmail: user.email, actorRole: user.role,
      agencyId: agency.id, entity: GROWTH_ENTITY, entityId: agency.id, action: input.event,
      metadata: { source: "manual", channel: input.channel },
    });
  });
}
