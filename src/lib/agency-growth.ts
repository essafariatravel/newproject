/** Commercial lifecycle model. No side effects and no inferred marketing consent. */
export const GROWTH_ROUTE = "/admin/agency-growth";
export const GROWTH_STAGES = ["acquisition", "activation", "conversion", "retention", "reactivation", "review"] as const;
export type GrowthStage = (typeof GROWTH_STAGES)[number];
export const GROWTH_EVENTS = ["AGENCY_GROWTH_CONTACT", "AGENCY_GROWTH_RESPONSE", "AGENCY_GROWTH_OPT_OUT"] as const;
export type GrowthEvent = (typeof GROWTH_EVENTS)[number];
export const GROWTH_CHANNELS = ["EMAIL", "PHONE", "WHATSAPP", "PORTAL", "OTHER"] as const;
export type GrowthChannel = (typeof GROWTH_CHANNELS)[number];
export const GROWTH_ENTITY = "agency_growth";
export const INACTIVE_DAYS = 60;
export const FOLLOW_UP_DAYS = 7;
export const NEW_ACCOUNT_DAYS = 3;
export const ACQUISITION_TARGET = 100;
const DAY_MS = 86_400_000;

export function canAccessGrowth(user: { role: string; agencyId?: string | null }): boolean {
  return !user.agencyId && (user.role === "SUPER_ADMIN" || user.role === "ADMIN");
}

export function toGrowthDate(value: unknown): Date | null {
  if (!(value instanceof Date) && typeof value !== "string") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function elapsedDays(date: Date | null, now: Date): number | null {
  if (!date || !Number.isFinite(date.getTime()) || !Number.isFinite(now.getTime())) return null;
  return (now.getTime() - date.getTime()) / DAY_MS;
}

export function isRecentContact(lastContact: Date | null, now: Date): boolean {
  const age = elapsedDays(lastContact, now);
  // A future contact timestamp is suspicious: fail closed for another outreach.
  return age !== null && age < FOLLOW_UP_DAYS;
}

export function classifyGrowth(count: number, first: Date | null, last: Date | null, now: Date): GrowthStage {
  if (!Number.isSafeInteger(count) || count < 0) return "review";
  if (count === 0) return first || last ? "review" : "activation";
  const firstAge = elapsedDays(first, now);
  const lastAge = elapsedDays(last, now);
  if (firstAge === null || lastAge === null || firstAge < lastAge || lastAge < 0) return "review";
  if (lastAge >= INACTIVE_DAYS) return "reactivation";
  return count === 1 ? "conversion" : "retention";
}

export type GrowthAction = "blocked" | "dataReview" | "noUser" | "pendingAccess" | "newAccount" | "cooldown" | "checkAccess" | "guide" | "second" | "retain" | "reactivate" | "registration";
export type GrowthActionInput = {
  stage: GrowthStage;
  createdAt: Date | null;
  activeUsers: number;
  readyUsers: number;
  lastLogin: Date | null;
  lastContact: Date | null;
  suppressed: boolean;
};

export function nextGrowthAction(input: GrowthActionInput, now: Date): GrowthAction {
  if (input.suppressed) return "blocked";
  if (input.stage === "acquisition") return "registration";
  if (input.stage === "review") return "dataReview";
  if (input.activeUsers === 0) return "noUser";
  if (input.readyUsers === 0) return "pendingAccess";
  const age = elapsedDays(input.createdAt, now);
  if (input.stage === "activation" && (age === null || age < 0)) return "dataReview";
  if (input.stage === "activation" && age !== null && age < NEW_ACCOUNT_DAYS) return "newAccount";
  if (isRecentContact(input.lastContact, now)) return "cooldown";
  if (input.stage === "activation") return input.lastLogin ? "guide" : "checkAccess";
  if (input.stage === "conversion") return "second";
  if (input.stage === "reactivation") return "reactivate";
  return "retain";
}

export function contactLogAllowed(suppressed: boolean, lastContact: Date | null, now: Date): boolean {
  return !suppressed && !isRecentContact(lastContact, now);
}

export function firstWithinDays(first: Date | null, now: Date, days: number): boolean {
  const age = elapsedDays(first, now);
  return age !== null && age >= 0 && age < days;
}

export function parseGrowthStage(value: unknown): GrowthStage | "all" {
  return typeof value === "string" && (GROWTH_STAGES as readonly string[]).includes(value)
    ? value as GrowthStage : "all";
}

export function parseGrowthPageSize(value: unknown): 20 | 50 | 100 {
  return value === "50" ? 50 : value === "100" ? 100 : 20;
}

export function growthPage(value: unknown, total: number, size: number): number {
  const parsed = typeof value === "string" ? Number(value) : 1;
  return Math.min(Math.max(1, Math.ceil(total / size)), Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1);
}
