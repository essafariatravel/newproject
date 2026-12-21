/** Run with the repository's isolated PostgreSQL fixture only. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { suiteSetup } from "./helpers/global-state";
import { agencyByEmail, authUser, userByEmail } from "./helpers/fixtures";
import { GET } from "@/app/api/agency/wallet/receipt/route";
import { db } from "@/lib/db";
import { walletTransactions } from "@/db/schema";
import * as auth from "@/lib/auth";
import * as audit from "@/lib/audit";
import * as limiter from "@/lib/auth-rate-limit";
import { AppError } from "@/lib/types";

suiteSetup();

function get(id: string, query = "") {
  return GET(new Request("http://localhost/api/agency/wallet/receipt?id=" + id + query));
}

async function admin(key: "a" | "b") {
  const email = key + "-admin@test.example";
  const { id } = await userByEmail(email);
  const agency = await agencyByEmail("ops@agency" + key + ".example");
  return authUser({ id, email, agencyId: agency.id, role: "AGENCY_ADMIN" });
}

async function transaction(agencyId: string, after = "80.00") {
  const [row] = await db.insert(walletTransactions).values({
    agencyId, type: "DEBIT", amount: "20.25", currency: "DZD", balanceBefore: "100.25",
    balanceAfter: after, reason: "receipt fixture",
  }).returning();
  if (!row) throw new Error("Missing receipt fixture");
  return row;
}

describe("wallet receipt", () => {
  beforeEach(() => {
    vi.spyOn(auth, "getSessionUser").mockResolvedValue(null);
    vi.spyOn(audit, "recordAuditStrict").mockResolvedValue(undefined);
    vi.spyOn(limiter, "consumeAuthRateLimit").mockResolvedValue(true);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it("refuses unsigned, locked, staff and non-admin sessions before querying", async () => {
    expect((await get("invalid")).status).toBe(401);
    const user = await admin("a");
    for (const account of [
      { ...user, mustChangePassword: true }, { ...user, role: "AGENCY_USER" as const },
      { ...user, role: "SUPER_ADMIN" as const }, { ...user, agencyId: null },
    ]) {
      vi.mocked(auth.getSessionUser).mockResolvedValue(account);
      expect((await get("invalid")).status).toBe(403);
    }
    expect(limiter.consumeAuthRateLimit).not.toHaveBeenCalled();
    expect(audit.recordAuditStrict).not.toHaveBeenCalled();
  });

  it("never honors a tenant supplied by the caller", async () => {
    const owner = await admin("a");
    const row = await transaction(owner.agencyId!);
    vi.mocked(auth.getSessionUser).mockResolvedValue(await admin("b"));
    const missing = await get("00000000-0000-0000-0000-000000000000");
    const foreign = await get(row.id, "&agencyId=" + owner.agencyId);
    expect(missing.status).toBe(404);
    expect(foreign.status).toBe(404);
    expect(await foreign.text()).toEqual(await missing.text());
    expect(audit.recordAuditStrict).not.toHaveBeenCalled();
  });

  it("downloads a private PDF only after recording the scoped export", async () => {
    const owner = await admin("a");
    const row = await transaction(owner.agencyId!);
    vi.mocked(auth.getSessionUser).mockResolvedValue(owner);
    const response = await get(row.id, "&lang=en");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("content-disposition")).toContain(row.reference);
    expect(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    expect(audit.recordAuditStrict).toHaveBeenCalledWith(expect.objectContaining({
      agencyId: owner.agencyId, entityId: row.id, action: "WALLET_RECEIPT_EXPORTED", metadata: { locale: "en" },
    }));
    vi.mocked(audit.recordAuditStrict).mockRejectedValue(new AppError("AUDIT_FAILED", "test"));
    const refused = await get(row.id);
    expect(refused.status).toBe(503);
    expect(refused.headers.get("content-type")).not.toContain("application/pdf");
  });

  it("rejects an inconsistent movement and limits repeated requests", async () => {
    const owner = await admin("a");
    const row = await transaction(owner.agencyId!, "60.00");
    vi.mocked(auth.getSessionUser).mockResolvedValue(owner);
    expect((await get(row.id)).status).toBe(409);
    vi.mocked(limiter.consumeAuthRateLimit).mockResolvedValue(false);
    const refused = await get(row.id);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("60");
    expect(audit.recordAuditStrict).not.toHaveBeenCalled();
  });
});
