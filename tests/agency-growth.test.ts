import { describe, expect, it } from "vitest";
import {
  canAccessGrowth, classifyGrowth, contactLogAllowed, firstWithinDays, growthPage,
  nextGrowthAction, parseGrowthPageSize, parseGrowthStage, toGrowthDate,
} from "@/lib/agency-growth";

const now = new Date("2026-12-05T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
const base = {
  stage: "activation" as const, createdAt: ago(10), activeUsers: 1, readyUsers: 1,
  lastLogin: ago(2), lastContact: null, suppressed: false,
};

describe("Smart Agency Activation", () => {
  it("restricts access to management without tenant identity", () => {
    expect(canAccessGrowth({ role: "SUPER_ADMIN", agencyId: null })).toBe(true);
    expect(canAccessGrowth({ role: "ADMIN", agencyId: null })).toBe(true);
    expect(canAccessGrowth({ role: "AGENCY_ADMIN", agencyId: "a" })).toBe(false);
    expect(canAccessGrowth({ role: "ACCOUNTING", agencyId: null })).toBe(false);
    expect(canAccessGrowth({ role: "VISA_AGENT", agencyId: null })).toBe(false);
    expect(canAccessGrowth({ role: "ADMIN", agencyId: "a" })).toBe(false);
  });
  it("classifies only actual submissions, not drafts", () => {
    expect(classifyGrowth(0, null, null, now)).toBe("activation");
  });
  it("distinguishes first and repeat submissions", () => {
    expect(classifyGrowth(1, ago(5), ago(5), now)).toBe("conversion");
    expect(classifyGrowth(2, ago(50), ago(2), now)).toBe("retention");
  });
  it("prioritizes reactivation once 60 elapsed days have passed", () => {
    expect(classifyGrowth(1, ago(60), ago(60), now)).toBe("reactivation");
    expect(classifyGrowth(10, ago(200), ago(59.99), now)).toBe("retention");
    expect(classifyGrowth(10, ago(200), ago(60), now)).toBe("reactivation");
  });
  it("does not silently classify inconsistent counts or timestamps", () => {
    expect(classifyGrowth(-1, null, null, now)).toBe("review");
    expect(classifyGrowth(0, ago(1), ago(1), now)).toBe("review");
    expect(classifyGrowth(2, null, ago(2), now)).toBe("review");
    expect(classifyGrowth(1, ago(1), ago(2), now)).toBe("review");
    expect(classifyGrowth(1, ago(-1), ago(-1), now)).toBe("review");
    expect(toGrowthDate("bad timestamp")).toBeNull();
  });
  it("separates account setup, activation and onboarding needs", () => {
    expect(nextGrowthAction({ ...base, activeUsers: 0 }, now)).toBe("noUser");
    expect(nextGrowthAction({ ...base, readyUsers: 0 }, now)).toBe("pendingAccess");
    expect(nextGrowthAction({ ...base, lastLogin: null }, now)).toBe("checkAccess");
    expect(nextGrowthAction(base, now)).toBe("guide");
  });
  it("does not immediately suggest outreach to new accounts", () => {
    expect(nextGrowthAction({ ...base, createdAt: ago(2) }, now)).toBe("newAccount");
    expect(nextGrowthAction({ ...base, createdAt: ago(3) }, now)).toBe("guide");
  });
  it("applies a seven-day cooldown, including future timestamps", () => {
    expect(contactLogAllowed(false, ago(6.99), now)).toBe(false);
    expect(contactLogAllowed(false, ago(7), now)).toBe(true);
    expect(contactLogAllowed(false, ago(-1), now)).toBe(false);
    expect(nextGrowthAction({ ...base, lastContact: ago(1) }, now)).toBe("cooldown");
  });
  it("always respects a recorded opt-out", () => {
    expect(contactLogAllowed(true, null, now)).toBe(false);
    expect(nextGrowthAction({ ...base, suppressed: true, activeUsers: 0 }, now)).toBe("blocked");
  });
  it("offers stage-specific next actions", () => {
    expect(nextGrowthAction({ ...base, stage: "conversion" }, now)).toBe("second");
    expect(nextGrowthAction({ ...base, stage: "retention" }, now)).toBe("retain");
    expect(nextGrowthAction({ ...base, stage: "reactivation" }, now)).toBe("reactivate");
    expect(nextGrowthAction({ ...base, stage: "acquisition" }, now)).toBe("registration");
    expect(nextGrowthAction({ ...base, stage: "review" }, now)).toBe("dataReview");
  });
  it("uses bounded observation windows and excludes future events", () => {
    expect(firstWithinDays(ago(29), now, 30)).toBe(true);
    expect(firstWithinDays(ago(30), now, 30)).toBe(false);
    expect(firstWithinDays(ago(-1), now, 30)).toBe(false);
  });
  it("safely normalizes query inputs and pagination", () => {
    expect(parseGrowthStage("retention")).toBe("retention");
    expect(parseGrowthStage(["retention"])).toBe("all");
    expect(parseGrowthStage("unexpected")).toBe("all");
    expect(parseGrowthPageSize("50")).toBe(50);
    expect(parseGrowthPageSize("999999")).toBe(20);
    expect(growthPage("9999", 108, 20)).toBe(6);
    expect(growthPage("-1", 108, 20)).toBe(1);
    expect(growthPage("3", 0, 20)).toBe(1);
  });
});
