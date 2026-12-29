import type { AuthUser } from "./types";

export const journeyRoute = "/admin/agency-growth/parcours";
export const steps = ["destination", "price", "visa", "start", "documents", "review", "pause", "resume"] as const;
export type Step = typeof steps[number];
export type PortalChoice = "unknown" | "blocked" | "review" | "daily" | "weekly" | "monthly";
export type ProfileSummary = {
  id: string; legalName: string; tradingName: string | null;
  login: Date | null; logins: number; days: number; ready: boolean;
  first: Date | null; last: Date | null; submitted: number; uploads: number;
  choice: PortalChoice; contacted: Date | null; answered: Date | null;
  recentContacts: string[]; service: number; paused: boolean;
  step: Step | null; signal: Date | null; latestIso: string | null; stages: Step[];
  observed: RegionCount[]; deposits: RegionCount[]; selected: string[];
};
export type RegionCount = { iso: string; count: number };

export function journeyOwner(user: AuthUser) {
  return user.role === "SUPER_ADMIN" && user.agencyId === null && user.userStatus === "ACTIVE"
    && user.mustChangePassword === false && user.mfaPending === false && !!user.sessionId;
}

export function journeyAgency(value: unknown) {
  if (value === undefined) return null;
  return typeof value === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
    ? value.toLowerCase() : false;
}

export function validCampaignDates(input: readonly string[], now: Date) {
  return input.flatMap(s => {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(s)) return [];
    const at = new Date(s);
    if (!Number.isFinite(at.getTime()) || at > now || at.toISOString().slice(0,19) !== s.slice(0,19)) return [];
    return [at];
  }).sort((a,b) => b.getTime() - a.getTime());
}

type AdviceInput = Pick<ProfileSummary, "choice" | "logins" | "login" | "ready" | "submitted" | "step" | "uploads" | "paused">;
/** Internal diagnostic only. This code has no contact eligibility state. */
export function nextReview(row: AdviceInput) {
  if (row.choice === "blocked") return "blocked";
  if (row.choice === "review") return "reviewIdentity";
  if (!row.ready) return "access";
  if (row.submitted) return row.submitted > 1 ? "returning" : "firstCase";
  if (row.uploads > 0) return "upload";
  if (row.paused) return "deferred";
  if (row.step === "review") return "check";
  if (row.step === "documents" || row.step === "start" || row.step === "resume") return "prepare";
  if (row.step) return "catalogue";
  if (row.logins >= 2) return "guide";
  return row.login ? "observe" : "access";
}
