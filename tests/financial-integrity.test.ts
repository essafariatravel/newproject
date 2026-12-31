import { describe, expect, it } from "vitest";
import { suiteSetup } from "./helpers/global-state";
import { agencyByEmail } from "./helpers/fixtures";
import { db } from "@/lib/db";
import { agencies, walletTransactions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { runIntegrityChecks } from "@/lib/integrity";

suiteSetup();

describe("financial integrity reconciliation", () => {
  it("has no critical financial corruption in the seeded fixture", async () => {
    const report = await runIntegrityChecks();
    expect(report.status).not.toBe("violation");
    expect(report.status).not.toBe("unavailable");
    expect(report.checks?.negativeBalances).toBe(0);
    expect(report.checks?.walletArithmeticAnomalies).toBe(0);
    expect(report.checks?.walletLedgerContinuityAnomalies).toBe(0);
    expect(report.checks?.walletBalanceMismatches).toBe(0);
    expect(report.checks?.duplicateApplicationCharges).toBe(0);
    expect(report.checks?.processedTopupAnomalies).toBe(0);
  });

  it("reconciles same-timestamp transactions by ledger reference, not random UUID, and still flags a real discrepancy", async () => {
    const agency = await agencyByEmail("ops@agencyb.example");
    const timestamp = new Date("2026-12-31T15:40:12.137Z");
    const common = { agencyId: agency.id, applicationId: null, currency: "DZD", actorId: null, reason: "synthetic integrity regression", createdAt: timestamp };
    await db.insert(walletTransactions).values([
      { ...common, id: "00000000-0000-4000-8000-000000000010", reference: "WLT-2026-900001", type: "CREDIT", amount: "117500.00", balanceBefore: "0.00", balanceAfter: "117500.00" },
      { ...common, id: "ffffffff-ffff-4fff-8fff-ffffffffffff", reference: "WLT-2026-900002", type: "DEBIT", amount: "8500.00", balanceBefore: "117500.00", balanceAfter: "109000.00" },
      { ...common, id: "00000000-0000-4000-8000-000000000011", reference: "WLT-2026-900003", type: "DEBIT", amount: "8500.00", balanceBefore: "109000.00", balanceAfter: "100500.00" },
    ]);
    await db.update(agencies).set({ balance: "100500.00" }).where(eq(agencies.id, agency.id));
    const consistent = await runIntegrityChecks();
    expect(consistent.checks?.walletLedgerContinuityAnomalies).toBe(0);
    expect(consistent.checks?.walletArithmeticAnomalies).toBe(0);
    expect(consistent.checks?.walletBalanceMismatches).toBe(0);

    // An actual wrong balance must remain an incident, not be suppressed.
    await db.update(agencies).set({ balance: "109000.00" }).where(eq(agencies.id, agency.id));
    try {
      const inconsistent = await runIntegrityChecks();
      expect(inconsistent.status).toBe("violation");
      expect(inconsistent.checks?.walletBalanceMismatches).toBe(1);
    } finally {
      await db.update(agencies).set({ balance: "100500.00" }).where(eq(agencies.id, agency.id));
    }
  });

  it("detects a malformed ledger row as a data-integrity violation", async () => {
    const agency = await agencyByEmail("ops@agencya.example");

    await db.insert(walletTransactions).values({
      agencyId: agency.id,
      applicationId: null,
      type: "CREDIT",
      amount: "1.00",
      currency: "DZD",
      balanceBefore: "0.00",
      balanceAfter: "0.00",
      reason: "integrity-test-malformed-row",
      actorId: null,
    });

    const report = await runIntegrityChecks();
    expect(report.status).toBe("violation");
    expect(report.checks?.walletArithmeticAnomalies).toBeGreaterThan(0);
  });
});
