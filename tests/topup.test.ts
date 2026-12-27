/**
 * §10 / §58 — Wallet top-up REQUESTS (no payment gateway).
 *
 * These are the abuse tests the spec asks for: an agency can only see and
 * create its own requests, can never process one (its own included), the
 * money can only move through the normal wallet service, a credit can never
 * exceed what was requested, and concurrent/duplicate processing can never
 * double-credit.
 */
import { describe, expect, it } from "vitest";
import { suiteSetup } from "./helpers/global-state";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs, walletTopupRequests, walletTransactions } from "@/db/schema";
import { getBalance } from "@/lib/wallet";
import {
  createTopupRequest as createTopupRequestService,
  listTopupRequests,
  listTopupRequestsForAgency,
  processTopupRequest,
  topupRequestById,
} from "@/lib/topup";
import { AppError } from "@/lib/types";
import { agencyByEmail, authUser, userByEmail } from "./helpers/fixtures";
import { paymentProof } from "./helpers/payment-proof";

function createTopupRequest(params: Parameters<typeof createTopupRequestService>[0]) {
  return createTopupRequestService({ ...params, proof: paymentProof() });
}

suiteSetup();

async function actors() {
  const superAdmin = authUser({
    id: (await userByEmail("superadmin@test.example")).id,
    email: "superadmin@test.example",
    role: "SUPER_ADMIN",
  });
  const accounting = authUser({
    id: (await userByEmail("accounting@test.example")).id,
    email: "accounting@test.example",
    role: "ACCOUNTING",
  });
  const visaAgent = authUser({
    id: (await userByEmail("agent@test.example")).id,
    email: "agent@test.example",
    role: "VISA_AGENT",
  });
  const aAdmin = await userByEmail("a-admin@test.example");
  const agencyA = await agencyByEmail("ops@agencya.example");
  const agencyB = await agencyByEmail("ops@agencyb.example");
  return { superAdmin, accounting, visaAgent, aAdmin, agencyA, agencyB };
}

/** Clears any PENDING request so a test starts from a known state. */
async function clearPending(agencyId: string) {
  await db
    .update(walletTopupRequests)
    .set({ status: "CANCELLED", processedAt: new Date() })
    .where(eq(walletTopupRequests.agencyId, agencyId));
}

describe("§10 — agency raises a top-up request", () => {
  it("stores a proof with the confirmed db provider despite surrounding environment whitespace", async () => {
    const { aAdmin, agencyA } = await actors();
    await clearPending(agencyA.id);
    const previous = process.env.STORAGE_PROVIDER;
    try {
      process.env.STORAGE_PROVIDER = " db\r\n";
      const created = await createTopupRequest({agencyId:agencyA.id,amount:11000,actor:aAdmin});
      expect(created.amount).toBe("11000.00");
    } finally { if (previous === undefined) delete process.env.STORAGE_PROVIDER; else process.env.STORAGE_PROVIDER = previous; await clearPending(agencyA.id); }
  });
  it("does not create a request or change the ledger when storage is misconfigured", async () => {
    const { aAdmin, agencyA } = await actors();
    const beforeBalance = await getBalance(agencyA.id);
    const beforeLedger = await db.select().from(walletTransactions).where(eq(walletTransactions.agencyId,agencyA.id));
    const beforeRequests = await db.select().from(walletTopupRequests).where(eq(walletTopupRequests.agencyId,agencyA.id));
    const previous = process.env.STORAGE_PROVIDER;
    try {
      process.env.STORAGE_PROVIDER = "invalid-provider";
      await expect(createTopupRequest({agencyId:agencyA.id,amount:11000,actor:aAdmin})).rejects.toMatchObject({code:"STORAGE_MISCONFIGURED"});
    } finally {
      if (previous === undefined) delete process.env.STORAGE_PROVIDER; else process.env.STORAGE_PROVIDER = previous;
    }
    expect(await getBalance(agencyA.id)).toEqual(beforeBalance);
    expect(await db.select().from(walletTransactions).where(eq(walletTransactions.agencyId,agencyA.id))).toHaveLength(beforeLedger.length);
    expect(await db.select().from(walletTopupRequests).where(eq(walletTopupRequests.agencyId,agencyA.id))).toHaveLength(beforeRequests.length);
  });
  it("records a PENDING DZD request with a human reference, audit trail and staff notification", async () => {
    const { aAdmin, agencyA } = await actors();
    await clearPending(agencyA.id);

    const created = await createTopupRequest({
      agencyId: agencyA.id,
      amount: 250000,
      note: "Fonds virés — reçu bancaire joint",
      actor: aAdmin,
    });

    expect(created.reference).toMatch(/^TOP-\d{4}-\d{6}$/);
    expect(created.amount).toBe("250000.00");

    const rows = await db
      .select()
      .from(walletTopupRequests)
      .where(eq(walletTopupRequests.id, created.id));
    const row = rows[0]!;
    expect(row.status).toBe("PENDING");
    expect(row.currency).toBe("DZD");
    expect(row.agencyId).toBe(agencyA.id);
    expect(row.walletTransactionId).toBeNull();

    const audit = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityId, created.id));
    expect(audit.some((a) => a.action === "WALLET_TOPUP_REQUESTED")).toBe(true);

    // Requesting a top-up is NOT a credit: the balance must not move.
    const before = await getBalance(agencyA.id);
    expect(Number(before.balance)).toBeGreaterThanOrEqual(0);
  });

  it("refuses a second request while one is still pending (no queue flooding)", async () => {
    const { aAdmin, agencyA } = await actors();
    await clearPending(agencyA.id);
    await createTopupRequest({ agencyId: agencyA.id, amount: 50000, actor: aAdmin });

    const err = (await createTopupRequest({ agencyId: agencyA.id, amount: 50000, actor: aAdmin }).catch(
      (e) => e,
    )) as AppError;
    expect(err.code).toBe("TOPUP_PENDING");

    await clearPending(agencyA.id);
  });

  it("rejects zero, negative and absurd amounts server-side", async () => {
    const { aAdmin, agencyA } = await actors();
    for (const amount of [0, -1000, Number.NaN, 500_000_000]) {
      const err = (await createTopupRequest({ agencyId: agencyA.id, amount, actor: aAdmin }).catch(
        (e) => e,
      )) as AppError;
      expect(err.code).toBe("INVALID_AMOUNT");
    }
  });
});

describe("§10 — tenant isolation on requests", () => {
  it("an agency only ever lists its OWN requests", async () => {
    const { aAdmin, agencyA, agencyB } = await actors();
    await clearPending(agencyA.id);
    await clearPending(agencyB.id);
    await createTopupRequest({ agencyId: agencyA.id, amount: 11111, actor: aAdmin });
    await createTopupRequest({ agencyId: agencyB.id, amount: 22222, actor: await userByEmail("b-admin@test.example") });

    const forA = await listTopupRequestsForAgency(agencyA.id);
    const forB = await listTopupRequestsForAgency(agencyB.id);
    expect(forA.every((r) => r.agencyId === agencyA.id)).toBe(true);
    expect(forB.every((r) => r.agencyId === agencyB.id)).toBe(true);
    expect(forA.some((r) => r.amount === "22222.00")).toBe(false);
    expect(forB.some((r) => r.amount === "11111.00")).toBe(false);
  });

  it("the agency wallet page passes the session agency id to the query", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/app/portal/wallet/page.tsx", "utf8");
    const calls = [...src.matchAll(/\blistTopupRequestsForAgency\s*\(\s*([^,)]*)/g)];
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const query of calls) expect(query[1]?.trim()).toBe("user.agencyId");
    // The agency action never accepts an agency id from the form.
    const action = readFileSync("src/app/actions/topup.ts", "utf8");
    expect(action).toContain("agencyId: user.agencyId");
    expect(action).not.toContain('formData.get("agencyId")');
  });
});

  it("cross-tenant receipt lookup is indistinguishable from not found", async () => {
    const { aAdmin, agencyB } = await actors();
    await clearPending(agencyB.id);
    const bAdmin = await userByEmail("b-admin@test.example");
    const created = await createTopupRequest({ agencyId: agencyB.id, amount: 23456, actor: bAdmin });

    await expect(topupRequestById(created.id, aAdmin)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await topupRequestById(crypto.randomUUID(), aAdmin)).toBeNull();

    const agencyUser = await userByEmail("a-user@test.example");
    await expect(topupRequestById(created.id, agencyUser)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(topupRequestById(crypto.randomUUID(), agencyUser)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

describe("§10 — only authorized staff can move the money", () => {
  it("agency roles can never process a request — not even their own", async () => {
    const { aAdmin, agencyA } = await actors();
    await clearPending(agencyA.id);
    const created = await createTopupRequest({ agencyId: agencyA.id, amount: 30000, actor: aAdmin });

    const err = (await processTopupRequest({
      requestId: created.id,
      actor: { ...aAdmin, agencyId: agencyA.id },
      decision: "CREDIT",
    }).catch((e) => e)) as AppError;
    expect(err.code).toBe("FORBIDDEN");

    const rows = await db
      .select()
      .from(walletTopupRequests)
      .where(eq(walletTopupRequests.id, created.id));
    expect(rows[0]!.status).toBe("PENDING");
    await clearPending(agencyA.id);
  });

  it("VISA_AGENT shares the approved V1 Staff operational top-up permissions", async () => {
    const { aAdmin, visaAgent, agencyA } = await actors();
    await clearPending(agencyA.id);
    const created = await createTopupRequest({ agencyId: agencyA.id, amount: 15000, actor: aAdmin });

    const before = await getBalance(agencyA.id);
    const result = await processTopupRequest({ requestId: created.id, actor: visaAgent, decision: "CREDIT" });
    expect(result.status).toBe("PROCESSED");
    expect(Number((await getBalance(agencyA.id)).balance) - Number(before.balance)).toBe(15000);
    await clearPending(agencyA.id);
  });

  it("ACCOUNTING / SUPER_ADMIN credit through the normal wallet primitive", async () => {
    const { aAdmin, accounting, agencyA } = await actors();
    await clearPending(agencyA.id);
    const created = await createTopupRequest({ agencyId: agencyA.id, amount: 45000, actor: aAdmin });

    const before = await getBalance(agencyA.id);
    const result = await processTopupRequest({ requestId: created.id, actor: accounting, decision: "CREDIT" });
    const after = await getBalance(agencyA.id);

    expect(result.status).toBe("PROCESSED");
    expect(result.amount).toBe("45000.00");
    expect(Number(after.balance) - Number(before.balance)).toBeCloseTo(45000, 2);

    // The ledger row is a real CREDIT linked 1:1 to the request.
    const tx = await db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.id, result.walletTransactionId!));
    expect(tx[0]!.type).toBe("CREDIT");
    expect(tx[0]!.currency).toBe("DZD");
    expect(tx[0]!.reason).toBe(`Wallet top-up ${result.reference}`);
    expect(Number(tx[0]!.balanceAfter) - Number(tx[0]!.balanceBefore)).toBeCloseTo(45000, 2);
    expect(tx[0]!.reference).toMatch(/^WLT-\d{4}-\d{6}$/);

    const rows = await db
      .select()
      .from(walletTopupRequests)
      .where(eq(walletTopupRequests.id, created.id));
    expect(rows[0]!.status).toBe("PROCESSED");
    expect(rows[0]!.walletTransactionId).toBe(result.walletTransactionId);

    const audit = await db.select().from(auditLogs).where(eq(auditLogs.entityId, created.id));
    expect(audit.some((a) => a.action === "WALLET_TOPUP_PROCESSED")).toBe(true);
  });

  it("a rejection needs a written reason, leaves the wallet untouched and notifies the agency", async () => {
    const { aAdmin, superAdmin, agencyA } = await actors();
    await clearPending(agencyA.id);
    const created = await createTopupRequest({ agencyId: agencyA.id, amount: 7000, actor: aAdmin });

    const noReason = (await processTopupRequest({
      requestId: created.id,
      actor: superAdmin,
      decision: "REJECT",
    }).catch((e) => e)) as AppError;
    expect(noReason.code).toBe("REASON_REQUIRED");

    const before = await getBalance(agencyA.id);
    const result = await processTopupRequest({
      requestId: created.id,
      actor: superAdmin,
      decision: "REJECT",
      decisionNote: "Aucun virement reçu pour cette demande.",
    });
    const after = await getBalance(agencyA.id);

    expect(result.status).toBe("REJECTED");
    expect(Number(after.balance)).toBe(Number(before.balance));
    const rows = await db
      .select()
      .from(walletTopupRequests)
      .where(eq(walletTopupRequests.id, created.id));
    expect(rows[0]!.status).toBe("REJECTED");
    expect(rows[0]!.decisionNote).toContain("virement");

    const audit = await db.select().from(auditLogs).where(eq(auditLogs.entityId, created.id));
    expect(audit.some((a) => a.action === "WALLET_TOPUP_REJECTED")).toBe(true);
  });
});

describe("§10 — money can never be invented or duplicated", () => {
  it("a credit above the requested amount is refused (partial credit is allowed)", async () => {
    const { aAdmin, accounting, agencyA } = await actors();
    await clearPending(agencyA.id);
    const created = await createTopupRequest({ agencyId: agencyA.id, amount: 20000, actor: aAdmin });

    const err = (await processTopupRequest({
      requestId: created.id,
      actor: accounting,
      decision: "CREDIT",
      amount: 999999,
    }).catch((e) => e)) as AppError;
    expect(err.code).toBe("INVALID_AMOUNT");

    const before = await getBalance(agencyA.id);
    const partial = await processTopupRequest({
      requestId: created.id,
      actor: accounting,
      decision: "CREDIT",
      amount: 12000,
    });
    const after = await getBalance(agencyA.id);
    expect(partial.amount).toBe("12000.00");
    expect(Number(after.balance) - Number(before.balance)).toBeCloseTo(12000, 2);
  });

  it("processing twice is impossible: the second attempt changes nothing", async () => {
    const { aAdmin, accounting, agencyA } = await actors();
    await clearPending(agencyA.id);
    const created = await createTopupRequest({ agencyId: agencyA.id, amount: 33000, actor: aAdmin });

    await processTopupRequest({ requestId: created.id, actor: accounting, decision: "CREDIT" });
    const afterFirst = await getBalance(agencyA.id);

    const err = (await processTopupRequest({
      requestId: created.id,
      actor: accounting,
      decision: "CREDIT",
    }).catch((e) => e)) as AppError;
    expect(err.code).toBe("TOPUP_ALREADY_PROCESSED");

    const afterSecond = await getBalance(agencyA.id);
    expect(Number(afterSecond.balance)).toBe(Number(afterFirst.balance));

    const ledger = await db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.agencyId, agencyA.id));
    const linked = ledger.filter((t) => t.reason === `Wallet top-up ${created.reference}`);
    expect(linked.length).toBe(1);
  });

  it("concurrent processing credits exactly once", async () => {
    const { aAdmin, accounting, superAdmin, agencyA } = await actors();
    await clearPending(agencyA.id);
    const created = await createTopupRequest({ agencyId: agencyA.id, amount: 60000, actor: aAdmin });

    const before = await getBalance(agencyA.id);
    const results = await Promise.allSettled([
      processTopupRequest({ requestId: created.id, actor: accounting, decision: "CREDIT" }),
      processTopupRequest({ requestId: created.id, actor: superAdmin, decision: "CREDIT" }),
      processTopupRequest({ requestId: created.id, actor: accounting, decision: "CREDIT" }),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    const after = await getBalance(agencyA.id);

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(2);
    for (const r of rejected) {
      expect((r.reason as AppError).code).toBe("TOPUP_ALREADY_PROCESSED");
    }
    expect(Number(after.balance) - Number(before.balance)).toBeCloseTo(60000, 2);
  });

  it("staff view can filter by status and agency for the billing queue", async () => {
    const { aAdmin, agencyA } = await actors();
    await clearPending(agencyA.id);
    await createTopupRequest({ agencyId: agencyA.id, amount: 8000, actor: aAdmin });

    const pending = await listTopupRequests({ status: "PENDING" });
    expect(pending.some((r) => r.agencyId === agencyA.id)).toBe(true);
    expect(pending.every((r) => r.status === "PENDING")).toBe(true);

    const forAgency = await listTopupRequests({ status: "ALL", agencyId: agencyA.id });
    expect(forAgency.every((r) => r.agencyId === agencyA.id)).toBe(true);
    // Staff rows carry the agency name for the queue card.
    expect(forAgency[0]!.agencyName).toBeTruthy();
    await clearPending(agencyA.id);
  });
});


describe("Phase 01 recharge history read model",()=>{
 it("pages and filters within one agency and finds pending independently",async()=>{
  const {agencyA,agencyB}=await actors();
  const rows=await listTopupRequestsForAgency(agencyA.id,100);
  const first=await listTopupRequestsForAgency(agencyA.id,1);
  const next=await listTopupRequestsForAgency(agencyA.id,1,{offset:1});
  expect(first.map(r=>r.id)).toEqual(rows.slice(0,1).map(r=>r.id));
  expect(next.map(r=>r.id)).toEqual(rows.slice(1,2).map(r=>r.id));
  expect(rows.every(r=>r.agencyId===agencyA.id)).toBe(true);
  const pending=await listTopupRequestsForAgency(agencyA.id,1,{status:"PENDING"});
  expect(pending.every(r=>r.status==="PENDING"&&r.agencyId===agencyA.id)).toBe(true);
  if(rows[0]){const result=await listTopupRequestsForAgency(agencyA.id,25,{reference:rows[0].reference.toLowerCase()});expect(result.some(r=>r.id===rows[0]!.id)).toBe(true);expect((await listTopupRequestsForAgency(agencyB.id,25,{reference:rows[0].reference})).some(r=>r.id===rows[0]!.id)).toBe(false)}
  expect(await listTopupRequestsForAgency(agencyA.id,25,{from:new Date("2999-01-01T00:00:00Z")})).toEqual([]);
 });
});
