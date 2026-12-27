/** A receipt documents one recorded movement, never a pending bank transfer. */
import { staleWorkspace } from "@/lib/agency-workspace-scope";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { agencies, applications, walletTransactions } from "@/db/schema";
import { recordAuditStrict } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/rbac";
import { AppError } from "@/lib/types";
import { buildWalletReceiptPdf } from "@/lib/wallet-pdf";

export const dynamic = "force-dynamic";

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const uuidShape = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function failure(status: number, code: string) {
  return NextResponse.json({ code }, {
    status,
    headers: status === 429 ? { ...privateHeaders, "Retry-After": "60" } : privateHeaders,
  });
}

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return failure(401, "AUTH_REQUIRED");
    if (user.mustChangePassword) return failure(403, "PASSWORD_CHANGE_REQUIRED");
    if (staleWorkspace(request, user)) return failure(409, "SESSION_CHANGED");
    if (user.role !== "AGENCY_ADMIN" || !user.agencyId || !hasPermission(user, "transactions.view.own"))
      return failure(403, "FORBIDDEN");
    if (!await consumeAuthRateLimit("wallet-receipt-user-minute", user.id, 6, 60_000))
      return failure(429, "RATE_LIMITED");

    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    if (!id || !uuidShape.test(id)) return failure(404, "NOT_FOUND");
    const locale = params.get("lang") === "en" ? "en" : "fr";

    // Only the session selects the tenant. Never read a linked case from another agency.
    const [row] = await db.select({
      agency: { id: agencies.id, legalName: agencies.legalName, tradingName: agencies.tradingName },
      reference: walletTransactions.reference,
      applicationReference: applications.reference,
      createdAt: walletTransactions.createdAt,
      type: walletTransactions.type,
      currency: walletTransactions.currency,
      amount: walletTransactions.amount,
      balanceBefore: walletTransactions.balanceBefore,
      balanceAfter: walletTransactions.balanceAfter,
    }).from(walletTransactions)
      .innerJoin(agencies, eq(agencies.id, walletTransactions.agencyId))
      .leftJoin(applications, and(
        eq(applications.id, walletTransactions.applicationId),
        eq(applications.agencyId, walletTransactions.agencyId),
      ))
      .where(and(eq(walletTransactions.id, id), eq(walletTransactions.agencyId, user.agencyId)))
      .limit(1);
    if (!row) return failure(404, "NOT_FOUND");

    // NUMERIC(14,2) fits safely in integer cents. Never print contradictory figures.
    const amount = Number(row.amount);
    const balanceBefore = Number(row.balanceBefore);
    const balanceAfter = Number(row.balanceAfter);
    const delta = Math.round(balanceAfter * 100) - Math.round(balanceBefore * 100);
    if (!row.reference || ![amount, balanceBefore, balanceAfter].every(Number.isFinite) ||
        amount <= 0 || Math.abs(delta) !== Math.round(amount * 100))
      return failure(409, "RECEIPT_UNAVAILABLE");

    const pdf = await buildWalletReceiptPdf({
      ...row, generatedAt: new Date(), amount, balanceBefore, balanceAfter,
      direction: delta > 0 ? "CREDIT" : "DEBIT",
    }, locale);
    await recordAuditStrict({
      actor: user, action: "WALLET_RECEIPT_EXPORTED", entity: "wallet_transaction",
      entityId: id, agencyId: user.agencyId, metadata: { locale },
    });

    const safeRef = row.reference.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        ...privateHeaders,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="ESSAFARIA-${safeRef}.pdf"`,
      },
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "AUDIT_FAILED") return failure(503, "AUDIT_FAILED");
    return failure(500, "RECEIPT_UNAVAILABLE");
  }
}
