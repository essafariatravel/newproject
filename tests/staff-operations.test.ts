import { describe, expect, it } from "vitest";
import {
  canSelectDossier, queueFilters, queueLink, reviewTarget, intakeCheck, workloadSummary,
} from "@/app/admin/operations";

describe("staff queue shortcuts", () => {
  it("restores legacy saved views without overriding explicit filters", () => {
    expect(queueFilters({ view: "mine" })).toEqual({ assigned: "me" });
    expect(queueFilters({ view: "aging", aging: "3" })).toEqual({ aging: "3" });
    expect(queueFilters({ view: "docs-requested" })).toEqual({ documents: "requested" });
    expect(queueFilters({ view: "invalid" })).toEqual({});
  });

  it("combines filters without carrying page, feedback or unsupported parameters", () => {
    const before = queueFilters({ view: "mine", page: "3", ok: "done", per: "50", q: "عباس & Léa", documents: "missing" });
    const url = new URL(queueLink(before, "urgent"), "https://example.test");
    expect(Object.fromEntries(url.searchParams)).toEqual({ assigned: "me", documents: "missing", q: "عباس & Léa", priority: "URGENT", per: "50" });
    expect(before).not.toHaveProperty("priority");
  });

  it("removes only an active filter or replaces a conflicting filter", () => {
    expect(queueLink({ assigned: "me", aging: "7" }, "mine")).toBe("/admin/applications?aging=7");
    expect(queueLink({ documents: "missing" }, "docs-requested")).toBe("/admin/applications?documents=requested");
    expect(queueLink({ assigned: "me" }, "mine")).toBe("/admin/applications");
  });
});

describe("read-only staff suggestions", () => {
  const row = { app: { id: "file", assignedTo: null }, statusCode: "SUBMITTED", isTerminal: false, staffNextAction: "Review submitted documents" };
  it("links directly to the correct tab, distinguishing open requests from review", () => {
    expect(reviewTarget(row)).toMatchObject({ href: "/admin/applications/file?tab=documents", label: "Review submitted documents" });
    expect(reviewTarget({ ...row, staffNextAction: "Await requested documents" })).toMatchObject({ label: "Open documents", waiting: true });
    expect(reviewTarget({ ...row, statusCode: "DOCUMENTS_CHECKING", staffNextAction: "Review dossier" }).href).toContain("?tab=documents");
    expect(reviewTarget({ ...row, statusCode: "IN_PROCESS", staffNextAction: "Process application" }).href).toBe("/admin/applications/file");
  });

  it.each(["APPROVED", "REJECTED", "CANCELLED", "COMPLETED", "REFUSED"])("excludes legacy %s even if the flag is inconsistent", statusCode => {
    const closed = { ...row, statusCode };
    expect(canSelectDossier(closed)).toBe(false);
    expect(reviewTarget(closed)).toEqual({ href: "/admin/applications/file", label: "View final dossier", waiting: false });
  });

  it("respects configured terminal states as well", () => {
    expect(canSelectDossier({ ...row, isTerminal: true })).toBe(false);
    expect(canSelectDossier(row)).toBe(true);
  });

  it("only flags observed gaps at intake and never infers checklist compliance", () => {
    const intake = { ...row, applicantCount: 1, documentCount: 1 };
    expect(intakeCheck(intake)).toBeNull();
    expect(intakeCheck({ ...intake, applicantCount: 0 })).toBe("noApplicant");
    expect(intakeCheck({ ...intake, documentCount: 0 })).toBe("noFiles");
    expect(intakeCheck({ ...intake, documentCount: 0, statusCode: "DRAFT" })).toBeNull();
    expect(intakeCheck({ ...intake, documentCount: 0, isTerminal: true })).toBeNull();
  });

  it("counts assigned dossiers by officer row, including homonyms and zero workloads", () => {
    expect(workloadSummary([{ assigned: 4 }, { assigned: 0 }, { assigned: 2 }])).toEqual({ total: 6, staffed: 2, officers: 3 });
    expect(workloadSummary([])).toEqual({ total: 0, staffed: 0, officers: 0 });
  });
});
