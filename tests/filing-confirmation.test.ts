import { describe, it } from "vitest";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import {
  confirmedFilingAtSql, filingAction, filingCopy, filingHistoryIdSql, FILING_CONFIRMED,
  type FilingState,
} from "../src/lib/filing-confirmation";

const direct: FilingState = {
  active: true, statusCode: "IN_PROCESS", submitted: true, embassy: "NOT_APPLICABLE",
  historyId: "cycle-2", pendingCancellation: false, openRequest: false, confirmedAt: null,
};

describe("Direct filing in the agency's four-step tracking", () => {
  it("allows a staff confirmation for direct and optional programmes only", () => {
    assert.equal(filingAction(direct, direct.historyId), "confirm");
    assert.equal(filingAction({ ...direct, embassy: "OPTIONAL" }, direct.historyId), "confirm");
    for (const embassy of ["APPLICABLE", "", "OTHER"]) {
      assert.equal(filingAction({ ...direct, embassy }, direct.historyId), "blocked");
    }
  });

  it("blocks stale forms, missing documents, a pending cancellation and closed files", () => {
    for (const change of [{ openRequest: true }, { pendingCancellation: true },
      { active: false }, { submitted: false }, { historyId: "cycle-3" },
      ...["DRAFT", "SUBMITTED", "DOCUMENTS_CHECKING", "DOCUMENTS_REQUESTED", "EMBASSY_SENT",
        "AWAITING_DECISION", "APPROVED", "REJECTED", "CANCELLED"].map(statusCode => ({ statusCode }))]) {
      assert.equal(filingAction({ ...direct, ...change }, direct.historyId), "blocked");
    }
    assert.equal(filingAction(direct, null), "blocked");
    assert.equal(filingAction({ ...direct, historyId: null }, null), "confirm");
  });

  it("recognises a retry without inserting another event or sending another notice", () => {
    assert.equal(filingAction({ ...direct, confirmedAt: "2027-01-02T09:45:00Z" }, direct.historyId), "already-confirmed");
    assert.equal(filingAction({ ...direct, confirmedAt: new Date(1) }, direct.historyId), "already-confirmed");
  });

  it("scopes evidence to the exact tenant, file and status entry without relying on text", () => {
    const query = confirmedFilingAtSql("a");
    assert.ok(query.includes(FILING_CONFIRMED));
    assert.ok(query.includes("fc.agency_id=a.agency_id"));
    assert.ok(query.includes("fc.entity_id=cast(a.id as text)"));
    assert.ok(query.includes(filingHistoryIdSql("a")));
    assert.ok(query.includes("fh.to_status_id=a.status_id"));
    assert.doesNotMatch(query, /vfs|reason|internal_notes|reference/i);
    assert.ok(confirmedFilingAtSql("a", "h").includes("cast(h.id as text)"));
    assert.throws(() => confirmedFilingAtSql("a.id"));
    assert.throws(() => confirmedFilingAtSql("a", "bad alias"));
  });

  it("stores evidence in the staff transaction before notifying the agency", () => {
    const action = readFileSync("src/app/actions/applications.ts", "utf8")
      .split("export async function confirmFilingAction")[1]!.split("export async function recordDecisionAction")[0]!;
    assert.match(action, /requireStaff\(\)[\s\S]+currentOperationActor\(tx, user\)[\s\S]+requirePermission\(actor, "applications.status.change"\)/);
    assert.match(action, /for\("update"\)[\s\S]+confirmedFilingAtSql\(\)[\s\S]+already-confirmed[\s\S]+recordAudit[\s\S]+if \(saved\)[\s\S]+agencyUserIds\(saved.agencyId\)/);
    assert.doesNotMatch(action, /changeApplicationStatus\(|statusId:|chargeApplicationSubmission/);
    for (const locale of ["fr", "en", "ar"] as const) assert.ok(filingCopy[locale].question.length > 20);
  });
});
