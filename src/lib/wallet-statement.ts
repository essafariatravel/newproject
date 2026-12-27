/**
 * PHASE 2.1 — Agency wallet statement PDF.
 *
 * A printed/printable financial statement (NOT an invoice): every figure is
 * derived server-side from the immutable wallet ledger (balanceBefore /
 * balanceAfter snapshots). No values are supplied by the client, no ledger
 * rows are ever created, modified or reversed by this flow.
 *
 * Authorization: AGENCY_ADMIN only, always scoped to the actor's own agency
 * — cross-agency access is rejected even if an agency id is explicitly passed.
 *
 * DZD-only (platform rule §7): DZD is the operational currency and is always
 * the primary section. Historical non-DZD ledger rows (from before the
 * DZD-only migration) are NEVER converted and never summed into DZD totals —
 * they are reported in their own section and counted in `nonDzdRowCount` so
 * nothing disappears silently.
 */
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { agencies, applications, walletTransactions } from "@/db/schema";
import { AppError, type AuthUser } from "@/lib/types";
export { buildWalletStatementPdf } from "@/lib/wallet-pdf";

const DAY_MS = 24 * 60 * 60 * 1000;
export const STATEMENT_MAX_ROWS = 5000;

export interface StatementTx {
  createdAt: Date;
  type: string;
  direction: "CREDIT" | "DEBIT";
  amount: number;
  description: string | null;
  transactionRef?: string | null;
  applicationRef?: string | null;
  applicationId: string | null;
  balanceBefore: number;
  balanceAfter: number;
}

export interface StatementCurrencySection {
  currency: string;
  openingBalance: number;
  totalCredits: number;
  totalDebits: number;
  closingBalance: number;
  transactions: StatementTx[];
}

export interface WalletStatement {
  agency: { id: string; legalName: string; tradingName: string | null };
  from: Date;
  to: Date;
  generatedAt: Date;
  sections: StatementCurrencySection[];
  /** Historical rows in currencies other than DZD (reported, never converted). */
  nonDzdRowCount: number;
  truncated: boolean;
}

/* ---------------------------------- authZ ---------------------------------- */

function assertStatementAccess(actor: AuthUser | undefined, agencyId: string | undefined): asserts actor is AuthUser {
  if (!actor) throw new AppError("AUTH_REQUIRED", "You must be signed in to access wallet statements.");
  if (actor.role !== "AGENCY_ADMIN")
    throw new AppError("FORBIDDEN", "Wallet statement PDFs are issued to agency administrators only.");
  if (!actor.agencyId) throw new AppError("FORBIDDEN", "This account is not attached to an agency.");
  if (agencyId && agencyId !== actor.agencyId)
    throw new AppError("FORBIDDEN", "Wallet statement PDFs are restricted to your own agency.");
}

/* --------------------------------- parsing --------------------------------- */

export function parseStatementRange(raw: { from?: string | null; to?: string | null }): { from: Date; to: Date } {
  const now = new Date();
  const to = raw.to ? parseDate(raw.to, "to") : now;
  const from = raw.from ? parseDate(raw.from, "from") : new Date(to.getTime() - 30 * DAY_MS);
  from.setUTCHours(0, 0, 0, 0); // inclusive from
  to.setUTCHours(23, 59, 59, 999); // inclusive to
  if (from.getTime() > to.getTime()) throw new AppError("VALIDATION", "The 'from' date must not be after the 'to' date.");
  if (to.getTime() > now.getTime() + DAY_MS) throw new AppError("VALIDATION", "The 'to' date cannot lie in the future.");
  if (to.getTime() - from.getTime() > 399 * DAY_MS)
    throw new AppError("VALIDATION", "Statement periods are limited to 400 days. Combine multiple statements for longer ranges.");
  return { from, to };
}

function parseDate(value: string, field: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new AppError("VALIDATION", `Invalid '${field}' date. Use YYYY-MM-DD.`);
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw new AppError("VALIDATION", `Invalid '${field}' date. Use YYYY-MM-DD.`);
  return d;
}

/* --------------------------------- assembly -------------------------------- */

/** Load the statement data for the actor's own agency, strictly server-side. */
export async function getAgencyWalletStatement(params: {
  actor?: AuthUser;
  agencyId?: string;
  from?: string;
  to?: string;
}): Promise<WalletStatement> {
  assertStatementAccess(params.actor, params.agencyId);
  const actor = params.actor;
  const { from, to } = parseStatementRange({ from: params.from, to: params.to });

  const agencyRows = await db.select().from(agencies).where(eq(agencies.id, actor.agencyId!)).limit(1);
  const agency = agencyRows[0];
  if (!agency) throw new AppError("NOT_FOUND", "Agency not found.");

  const rows = await db
    .select({
      createdAt: walletTransactions.createdAt,
      type: walletTransactions.type,
      amount: walletTransactions.amount,
      reason: walletTransactions.reason,
      transactionRef: walletTransactions.reference,
      applicationId: walletTransactions.applicationId,
      balanceBefore: walletTransactions.balanceBefore,
      balanceAfter: walletTransactions.balanceAfter,
      currency: walletTransactions.currency,
      applRef: applications.reference,
    })
    .from(walletTransactions)
    .leftJoin(applications, and(eq(walletTransactions.applicationId, applications.id), eq(walletTransactions.agencyId, applications.agencyId)))
    .where(
      and(
        eq(walletTransactions.agencyId, actor.agencyId!),
        gte(walletTransactions.createdAt, from),
        lte(walletTransactions.createdAt, to),
      ),
    )
    // Group charges share a timestamp. Follow their sequential references, as the agency ledger does.
    .orderBy(asc(walletTransactions.createdAt), asc(walletTransactions.reference), asc(walletTransactions.id))
    .limit(STATEMENT_MAX_ROWS + 1);

  const truncated = rows.length > STATEMENT_MAX_ROWS;
  const inRange = truncated ? rows.slice(0, STATEMENT_MAX_ROWS) : rows;

  // Group per currency — mixed-currency ledgers are reported separately, never summed.
  // Operational currency is DZD (§7); anything else here is historical data.
  const byCurrency = new Map<string, StatementTx[]>();
  for (const r of inRange) {
    // Direction comes from the ledger movement itself, never from a type-name guess.
    const credit = Number(r.balanceAfter) > Number(r.balanceBefore);
    const desc = [r.reason, r.applRef ? `Application ${r.applRef}` : null].filter(Boolean).join(" — ") || null;
    // §18 — commercial adjustments carry their statement label from the spec
    const displayType =
      r.type === "COMMERCIAL_DISCOUNT" ? "Commercial discount/refund"
      : r.type === "COMMERCIAL_SURCHARGE" ? "Commercial surcharge"
      : r.type;
    const tx: StatementTx = {
      createdAt: r.createdAt,
      type: displayType,
      direction: credit ? "CREDIT" : "DEBIT",
      amount: Number(r.amount),
      description: desc,
      transactionRef: r.transactionRef,
      applicationRef: r.applRef,
      applicationId: r.applicationId,
      balanceBefore: Number(r.balanceBefore),
      balanceAfter: Number(r.balanceAfter),
    };
    const list = byCurrency.get(r.currency) ?? [];
    list.push(tx);
    byCurrency.set(r.currency, list);
  }

  const sections: StatementCurrencySection[] = [];
  // DZD first (§7): the operational currency leads the statement.
  const ordered = [...byCurrency.keys()].sort((a, b) =>
    a === "DZD" ? -1 : b === "DZD" ? 1 : a === agency.currency ? -1 : b === agency.currency ? 1 : a.localeCompare(b),
  );
  for (const currency of ordered) {
    const txs = byCurrency.get(currency)!;
    const opening = txs[0]!.balanceBefore;
    const closing = txs[txs.length - 1]!.balanceAfter;
    let credits = 0;
    let debits = 0;
    for (const t of txs) {
      if (t.direction === "CREDIT") credits += t.amount;
      else debits += t.amount;
    }
    sections.push({
      currency,
      openingBalance: opening,
      totalCredits: round2(credits),
      totalDebits: round2(debits),
      closingBalance: closing,
      transactions: txs,
    });
  }

  // Zero-transaction periods still produce a valid statement: opening = closing = current balance.
  if (sections.length === 0) {
    sections.push({
      currency: "DZD",
      openingBalance: Number(agency.balance),
      totalCredits: 0,
      totalDebits: 0,
      closingBalance: Number(agency.balance),
      transactions: [],
    });
  }

  return {
    agency: { id: agency.id, legalName: agency.legalName, tradingName: agency.tradingName },
    from,
    to,
    generatedAt: new Date(),
    sections,
    nonDzdRowCount: inRange.filter((r) => r.currency !== "DZD").length,
    truncated,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
