import { strictEqual } from "node:assert";
import { it } from "vitest";
import { agencyDelayExceeded } from "../src/lib/agency-delay";

// Sunday 10 January, three working days allowed: Mon, Tue, Wed.
const sample = {
  status: "filed", terminal: false, cancelPending: false,
  submitted: "2027-01-10T08:00:00.000Z", minDays: 1, maxDays: 3,
};

it("allows the entire last indicative day and never restarts on a stage change", () => {
  for (const status of ["sent", "review", "processing", "embassy", "filed"]) {
    strictEqual(agencyDelayExceeded({ ...sample, status }, "2027-01-13"), false);
    strictEqual(agencyDelayExceeded({ ...sample, status }, "2027-01-14"), true);
  }
});

it("uses Algerian local dates for submissions near midnight, not UTC or server time", () => {
  for (const submitted of ["2027-01-10T23:10:00Z", new Date("2027-01-11T00:10:00+01:00")]) {
    strictEqual(agencyDelayExceeded({ ...sample, submitted }, "2027-01-14"), false);
    strictEqual(agencyDelayExceeded({ ...sample, submitted }, "2027-01-15"), true);
  }
});

it("skips Friday and Saturday and handles long estimates across weeks and years", () => {
  const thursday = { ...sample, submitted: "2026-12-31", maxDays: 1 };
  strictEqual(agencyDelayExceeded(thursday, "2027-01-03"), false);
  strictEqual(agencyDelayExceeded(thursday, "2027-01-04"), true);
  strictEqual(agencyDelayExceeded({ ...thursday, maxDays: 11 }, "2027-01-17"), false);
  strictEqual(agencyDelayExceeded({ ...thursday, maxDays: 11 }, "2027-01-18"), true);
});

it("hides delay alerts on work for the agency, pending cancellation, drafts and decisions", () => {
  for (const status of ["replace", "draft", "cancelled", "approved", "refused", "ready", "unknown"]) {
    strictEqual(agencyDelayExceeded({ ...sample, status }, "2027-01-29"), false);
  }
  strictEqual(agencyDelayExceeded({ ...sample, terminal: true }, "2027-01-29"), false);
  strictEqual(agencyDelayExceeded({ ...sample, cancelPending: true }, "2027-01-29"), false);
});

it("does not infer missing, invalid, on-request or inconsistent estimates", () => {
  for (const data of [
    { minDays: null }, { maxDays: null }, { minDays: 0, maxDays: 0 },
    { minDays: -1 }, { maxDays: 2.5 }, { minDays: 5, maxDays: 4 }, { maxDays: NaN },
  ]) strictEqual(agencyDelayExceeded({ ...sample, ...data }, "2027-02-03"), false);
});

it("does not invent a start date or normalize invalid dates into real ones", () => {
  for (const submitted of [null, "not-a-date", new Date(NaN), "2026-02-30T09:00:00Z", "2027-01-25"]) {
    strictEqual(agencyDelayExceeded({ ...sample, submitted }, "2027-01-24"), false);
  }
  strictEqual(agencyDelayExceeded(sample, "2027-02-29"), false);
});
