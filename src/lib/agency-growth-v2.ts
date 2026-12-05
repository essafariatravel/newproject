import { elapsedDays, toGrowthDate, type GrowthAction, type GrowthStage } from "./agency-growth";

export const ACTIVATION_CAMPAIGN = "first-application-2026-12-05";
export const CAMPAIGN_EVENT = "AGENCY_GROWTH_CAMPAIGN_SENT";
export const CAMPAIGN_EXPECTED = 93;
export const CAMPAIGN_SUBJECT = "ESSAFARIA VISA OS | Votre première demande, notre accompagnement";
export const CAMPAIGN_START = Date.parse("2026-12-05T00:00:00+01:00");
export const CAMPAIGN_END = Date.parse("2026-12-06T00:00:00+01:00");

export function normalizedEmail(s: string): string { return s.trim().toLowerCase(); }

/** High-precision flags only; never remove or suspend a real account. */
export function suspectedTestAccount(...names: (string | null | undefined)[]): boolean {
  return names.some(n => /^(?:rate[\s_-]*limit[\s_-]*probe|gate-\d{10,14}\s+(?:agency\s+[a-z0-9]+|conc)|e2e|(?:qa|fixture)[\s_-]+(?:test|probe|agency|agence)|(?:test|demo)[\s_-]+(?:agency|agence|registration|partner)|(?:agency|agence)[\s_-]+(?:test|demo|fixture))(?:[\s_-]|$)/i.test((n ?? "").trim()));
}

export function priorityScore(stage: GrowthStage, action: GrowthAction, lastLogin: Date | null, created: Date | null, now: Date): number {
  // Internal workload prioritization, not an automated outreach authorization or revenue prediction.
  if (["blocked", "cooldown", "newAccount"].includes(action)) return 0;
  if (["dataReview", "noUser", "pendingAccess"].includes(action)) return 85;
  const weight = { acquisition: 70, activation: 75, conversion: 55, retention: 30, reactivation: 65, review: 85 }[stage];
  const login = elapsedDays(lastLogin, now);
  const age = elapsedDays(created, now);
  return Math.min(100, weight + (login !== null && login >= 0 && login < 7 ? 10 : 0) +
    (stage === "acquisition" && age !== null && age >= 7 ? 10 : 0));
}

export type CampaignEntry = { email: string; messageId: string; sentAt: string };
export type CampaignManifest = { campaignId: string; subject: string; entries: CampaignEntry[] };

export function parseCampaignManifest(text: string, now: Date): CampaignManifest {
  if (text.length > 100_000) throw new Error("Invalid campaign file");
  const m = JSON.parse(text) as Partial<CampaignManifest> | null;
  if (!m || m.campaignId !== ACTIVATION_CAMPAIGN || m.subject !== CAMPAIGN_SUBJECT ||
      !Array.isArray(m.entries) || m.entries.length !== CAMPAIGN_EXPECTED) throw new Error("Invalid campaign file");
  const ids = new Set<string>(), emails = new Set<string>();
  const entries = m.entries.map(e => {
    if (!e || typeof e.email !== "string" || typeof e.messageId !== "string" || typeof e.sentAt !== "string") throw new Error("Invalid campaign entry");
    const email = normalizedEmail(e.email), messageId = e.messageId.toLowerCase(), date = toGrowthDate(e.sentAt);
    const ms = date?.getTime() ?? NaN;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        !/^[a-f0-9]{12,64}$/.test(messageId) || !Number.isFinite(ms) ||
        ms < CAMPAIGN_START || ms >= CAMPAIGN_END || ms > now.getTime() ||
        ids.has(messageId) || emails.has(email)) throw new Error("Invalid or duplicate campaign entry");
    ids.add(messageId); emails.add(email);
    return { email, messageId, sentAt: date!.toISOString() };
  });
  return { campaignId: ACTIVATION_CAMPAIGN, subject: CAMPAIGN_SUBJECT, entries: entries.sort((a,b) => a.messageId < b.messageId ? -1 : a.messageId > b.messageId ? 1 : 0) };
}

export type CampaignMatchAgency = { id: string; email: string; legalName: string; tradingName: string | null; status: string };
export type CampaignMatch = { entry: CampaignEntry; agencyId: string | null; result: "matched" | "unmatched" | "ambiguous" | "suspectedTest" };
export function matchCampaign(entries: CampaignEntry[], agencies: CampaignMatchAgency[]): CampaignMatch[] {
  const byEmail = new Map<string, CampaignMatchAgency[]>();
  for (const a of agencies) {
    const key = normalizedEmail(a.email);
    byEmail.set(key, [...(byEmail.get(key) ?? []), a]);
  }
  return entries.map(entry => {
    const matches = byEmail.get(entry.email) ?? [];
    if (matches.length !== 1) return { entry, agencyId: null, result: matches.length ? "ambiguous" : "unmatched" };
    const a = matches[0]!;
    if (suspectedTestAccount(a.legalName, a.tradingName)) return { entry, agencyId: null, result: "suspectedTest" };
    return { entry, agencyId: a.id, result: "matched" };
  });
}

export type ImportedContact = { agencyId: string; sentAt: Date; messageId: string };
export function readImportedContact(row: { agencyId: string | null; metadata: Record<string, unknown> | null }): ImportedContact | null {
  const meta = row.metadata;
  const date = toGrowthDate(meta?.sentAt);
  if (!row.agencyId || !date || meta?.campaignId !== ACTIVATION_CAMPAIGN || typeof meta.messageId !== "string" ||
      date.getTime() < CAMPAIGN_START || date.getTime() >= CAMPAIGN_END) return null;
  return { agencyId: row.agencyId, sentAt: date, messageId: meta.messageId };
}
export function latestDate(a: Date | null, b: Date | null): Date | null {
  return !a ? b : !b ? a : a.getTime() >= b.getTime() ? a : b;
}

export function campaignMetrics(contacts: ImportedContact[], accounts: { id: string; firstSubmitted: Date | null; submitted: number }[], now: Date) {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const seen = new Set<string>();
  let matched = 0, preexisting = 0, after7 = 0, after30 = 0, observed = 0, unknown = 0, eligible = 0, mature7 = 0, mature30 = 0;
  for (const c of [...contacts].sort((a,b) => a.sentAt.getTime() - b.sentAt.getTime())) {
    if (seen.has(c.agencyId)) continue;
    seen.add(c.agencyId);
    const a = byId.get(c.agencyId);
    if (!a || c.sentAt > now) { unknown++; continue; }
    matched++;
    if ((a.submitted > 0 && !a.firstSubmitted) || (a.submitted === 0 && a.firstSubmitted) || (a.firstSubmitted && a.firstSubmitted > now)) { unknown++; continue; }
    if (a.firstSubmitted && a.firstSubmitted <= c.sentAt) { preexisting++; continue; }
    eligible++;
    const elapsed = elapsedDays(c.sentAt, now)!;
    if (elapsed >= 7) mature7++;
    if (elapsed >= 30) mature30++;
    if (!a.firstSubmitted) continue;
    const delta = elapsedDays(c.sentAt, a.firstSubmitted)!;
    if (delta > 0) { observed++; if (delta <= 7) after7++; if (delta <= 30) after30++; }
  }
  return { imported: seen.size, matched, preexisting, eligible, observed, after7, after30, unknown, mature7, mature30 };
}
