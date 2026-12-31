import { configuredStorageProvider } from "@/lib/storage-config";
import { pool } from "@/lib/db";
import { databaseSchema, qualifiedTable } from "@/lib/database-schema";
import { qualifiedPurgedDecisionSql } from "@/lib/document-retention-receipts";
import { walletIncident } from "@/lib/wallet-monitor";
import { logErrorOnce, logEvent } from "@/lib/observability";

export interface IntegrityCounts {
  negativeBalances: number;
  legacyNonDzdAgencyWallets: number;
  postCutoverNonDzdAgencyWallets: number;
  legacyNonDzdWalletRows: number;
  postCutoverNonDzdWalletRows: number;
  walletArithmeticAnomalies: number;
  walletLedgerContinuityAnomalies: number;
  walletBalanceMismatches: number;
  duplicateApplicationCharges: number;
  processedTopupAnomalies: number;
  legacyFinalDecisionMissingDocument: number;
  finalDecisionMissingDocument: number;
  legacyMissingDocumentBlobs: number | null;
  postCutoverMissingDocumentBlobs: number | null;
}

export interface IntegrityReport {
  status: "healthy" | "degraded" | "violation" | "unavailable";
  checks: IntegrityCounts | null;
  checkedAt: string;
  cutoverAt: string | null;
}

const PREVIEW_OBSERVABILITY_CUTOVER = new Date("2026-10-03T00:00:00.000Z");

export function observabilityCutover(): Date | null {
  const configured = process.env.OBSERVABILITY_CUTOVER_AT?.trim();
  if (configured) {
    const timestamp = Date.parse(configured);
    return Number.isFinite(timestamp) ? new Date(timestamp) : null;
  }

  // Preview/test retain the validated 2026-10-03 baseline. Production must
  // explicitly record the real activation instant so pre-deployment writes are
  // never misclassified as post-cutover integrity violations.
  if (process.env.VERCEL_ENV === "production") return null;
  return PREVIEW_OBSERVABILITY_CUTOVER;
}

function int(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Read-only invariants check.
 *
 * Returns aggregate counts only: no agency, applicant, application, document or
 * wallet identifiers ever leave this function.
 */
export async function runIntegrityChecks(): Promise<IntegrityReport> {
  const checkedAt = new Date().toISOString();
  const cutover = observabilityCutover();
  if (!cutover) {
    logEvent({
      eventName: "integrity.configuration.invalid",
      severity: "error",
      classification: "BUSINESS_FAILURE",
      result: "technical_failed",
      errorCode: "OBSERVABILITY_CUTOVER_INVALID",
      action: "integrity_check",
      metadata: {
        configured: Boolean(process.env.OBSERVABILITY_CUTOVER_AT?.trim()),
        environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown",
      },
    });
    return { status: "unavailable", checks: null, checkedAt, cutoverAt: null };
  }

  try {
    const qualifiedRetention = await qualifiedPurgedDecisionSql(pool, databaseSchema());
    const result = await pool.query<{
      negative_balances: number | string;
      legacy_non_dzd_agency_wallets: number | string;
      post_cutover_non_dzd_agency_wallets: number | string;
      legacy_non_dzd_wallet_rows: number | string;
      post_cutover_non_dzd_wallet_rows: number | string;
      wallet_arithmetic_anomalies: number | string;
      wallet_ledger_continuity_anomalies: number | string;
      wallet_balance_mismatches: number | string;
      duplicate_application_charges: number | string;
      processed_topup_anomalies: number | string;
      legacy_final_decision_missing_document: number | string;
      final_decision_missing_document: number | string;
    }>(`
      with currency_cutover as (
        select coalesce(
          (
            select applied_at
            from ${qualifiedTable("schema_migrations")}
            where name = '0011_dzd_only_and_wallet_ref.sql'
            limit 1
          ),
          '-infinity'::timestamptz
        ) as applied_at
      ),
      observability_cutover as (
        select $1::timestamptz as applied_at
      )
      select
        (
          select count(*) from ${qualifiedTable("agencies")}
          where balance < 0
        )::int as negative_balances,
        (
          select count(*) from ${qualifiedTable("agencies")} a, currency_cutover c
          where a.currency <> 'DZD' and a.created_at < c.applied_at
        )::int as legacy_non_dzd_agency_wallets,
        (
          select count(*) from ${qualifiedTable("agencies")} a, currency_cutover c
          where a.currency <> 'DZD' and a.created_at >= c.applied_at
        )::int as post_cutover_non_dzd_agency_wallets,
        (
          select count(*) from ${qualifiedTable("wallet_transactions")} wt, currency_cutover c
          where wt.currency <> 'DZD' and wt.created_at < c.applied_at
        )::int as legacy_non_dzd_wallet_rows,
        (
          select count(*) from ${qualifiedTable("wallet_transactions")} wt, currency_cutover c
          where wt.currency <> 'DZD' and wt.created_at >= c.applied_at
        )::int as post_cutover_non_dzd_wallet_rows,
        (
          select count(*) from ${qualifiedTable("wallet_transactions")}
          where
            (
              type in ('CREDIT', 'COMMERCIAL_DISCOUNT')
              and balance_after <> balance_before + amount
            )
            or
            (
              type in ('DEBIT', 'APPLICATION_CHARGE', 'COMMERCIAL_SURCHARGE')
              and balance_after <> balance_before - amount
            )
        )::int as wallet_arithmetic_anomalies,
        (
          select count(*)
          from (
            select
              agency_id,
              balance_before,
              lag(balance_after) over (
                partition by agency_id
                order by created_at, reference
              ) as previous_after
            from ${qualifiedTable("wallet_transactions")}
          ) ordered
          where previous_after is not null
            and balance_before <> previous_after
        )::int as wallet_ledger_continuity_anomalies,
        (
          select count(*)
          from ${qualifiedTable("agencies")} a
          join lateral (
            select balance_after
            from ${qualifiedTable("wallet_transactions")} wt
            where wt.agency_id = a.id
            -- Use the same order as the ledger continuity check. Multiple
            -- transactions in one SQL transaction share created_at; UUIDs
            -- are random, whereas wallet references follow the ledger sequence.
            order by wt.created_at desc, wt.reference desc
            limit 1
          ) latest on true
          where a.balance <> latest.balance_after
        )::int as wallet_balance_mismatches,
        (
          select count(*)
          from (
            select application_id
            from ${qualifiedTable("wallet_transactions")}
            where type = 'APPLICATION_CHARGE' and application_id is not null
            group by application_id
            having count(*) > 1
          ) duplicates
        )::int as duplicate_application_charges,
        (
          select count(*)
          from ${qualifiedTable("wallet_topup_requests")} r
          left join ${qualifiedTable("wallet_transactions")} wt
            on wt.id = r.wallet_transaction_id
          where r.status = 'PROCESSED'
            and (
              r.wallet_transaction_id is null
              or wt.id is null
              or wt.agency_id <> r.agency_id
              or wt.type <> 'CREDIT'
              or wt.currency <> 'DZD'
            )
        )::int as processed_topup_anomalies,
        (
          select count(*)
          from ${qualifiedTable("applications")} a
          join ${qualifiedTable("statuses")} s on s.id = a.status_id
          cross join observability_cutover oc
          where s.code in ('APPROVED', 'REJECTED')
            and coalesce(a.decision_at, a.updated_at) < oc.applied_at
            and not (${qualifiedRetention})
            and not exists (
              select 1
              from ${qualifiedTable("documents")} d
              join ${qualifiedTable("document_types")} dt on dt.id = d.document_type_id
              where d.application_id = a.id
                and d.status = 'ACCEPTED'
                and (
                  (s.code = 'APPROVED' and dt.code = 'DECISION_VISA_APPROVAL')
                  or
                  (s.code = 'REJECTED' and dt.code = 'DECISION_REFUSAL_LETTER')
                )
            )
        )::int as legacy_final_decision_missing_document,
        (
          select count(*)
          from ${qualifiedTable("applications")} a
          join ${qualifiedTable("statuses")} s on s.id = a.status_id
          cross join observability_cutover oc
          where s.code in ('APPROVED', 'REJECTED')
            and coalesce(a.decision_at, a.updated_at) >= oc.applied_at
            and not (${qualifiedRetention})
            and not exists (
              select 1
              from ${qualifiedTable("documents")} d
              join ${qualifiedTable("document_types")} dt on dt.id = d.document_type_id
              where d.application_id = a.id
                and d.status = 'ACCEPTED'
                and (
                  (s.code = 'APPROVED' and dt.code = 'DECISION_VISA_APPROVAL')
                  or
                  (s.code = 'REJECTED' and dt.code = 'DECISION_REFUSAL_LETTER')
                )
            )
        )::int as final_decision_missing_document
    `, [cutover]);

    const row = result.rows[0]!;
    let legacyMissingDocumentBlobs: number | null = null;
    let postCutoverMissingDocumentBlobs: number | null = null;
    if ((configuredStorageProvider() ?? "db") === "db") {
      const blobs = await pool.query<{
        legacy_missing: number | string;
        post_cutover_missing: number | string;
      }>(`
        select
          count(*) filter (
            where b.key is null and d.created_at < $1::timestamptz
          )::int as legacy_missing,
          count(*) filter (
            where b.key is null and d.created_at >= $1::timestamptz
          )::int as post_cutover_missing
        from ${qualifiedTable("documents")} d
        left join ${qualifiedTable("document_blobs")} b on b.key = d.storage_key
      `, [cutover]);
      legacyMissingDocumentBlobs = int(blobs.rows[0]?.legacy_missing);
      postCutoverMissingDocumentBlobs = int(blobs.rows[0]?.post_cutover_missing);
    }

    const checks: IntegrityCounts = {
      negativeBalances: int(row.negative_balances),
      legacyNonDzdAgencyWallets: int(row.legacy_non_dzd_agency_wallets),
      postCutoverNonDzdAgencyWallets: int(row.post_cutover_non_dzd_agency_wallets),
      legacyNonDzdWalletRows: int(row.legacy_non_dzd_wallet_rows),
      postCutoverNonDzdWalletRows: int(row.post_cutover_non_dzd_wallet_rows),
      walletArithmeticAnomalies: int(row.wallet_arithmetic_anomalies),
      walletLedgerContinuityAnomalies: int(row.wallet_ledger_continuity_anomalies),
      walletBalanceMismatches: int(row.wallet_balance_mismatches),
      duplicateApplicationCharges: int(row.duplicate_application_charges),
      processedTopupAnomalies: int(row.processed_topup_anomalies),
      legacyFinalDecisionMissingDocument: int(row.legacy_final_decision_missing_document),
      finalDecisionMissingDocument: int(row.final_decision_missing_document),
      legacyMissingDocumentBlobs,
      postCutoverMissingDocumentBlobs,
    };

    const criticalChecks = [
      checks.negativeBalances,
      checks.postCutoverNonDzdAgencyWallets,
      checks.postCutoverNonDzdWalletRows,
      checks.walletArithmeticAnomalies,
      checks.walletLedgerContinuityAnomalies,
      checks.walletBalanceMismatches,
      checks.duplicateApplicationCharges,
      checks.processedTopupAnomalies,
      checks.finalDecisionMissingDocument,
      checks.postCutoverMissingDocumentBlobs ?? 0,
    ];
    const violation = criticalChecks.some((value) => value > 0);
    const legacyAnomalies =
      checks.legacyNonDzdAgencyWallets +
      checks.legacyNonDzdWalletRows +
      checks.legacyFinalDecisionMissingDocument +
      (checks.legacyMissingDocumentBlobs ?? 0);
    const degraded = !violation && legacyAnomalies > 0;

    if(walletIncident(checks)){
      logEvent({eventName:"wallet.integrity",severity:"critical",classification:"DATA_INTEGRITY_FAILURE",
        action:"wallet_reconciliation",result:"violation",metadata:{
          arithmetic:checks.walletArithmeticAnomalies,continuity:checks.walletLedgerContinuityAnomalies,
          balance:checks.walletBalanceMismatches,duplicate_charges:checks.duplicateApplicationCharges,
          topups:checks.processedTopupAnomalies,negative_balances:checks.negativeBalances,
          currency:checks.postCutoverNonDzdWalletRows+checks.postCutoverNonDzdAgencyWallets,
        }});
    }
    if (violation) {
      logEvent({
        eventName: "integrity.violation",
        severity: "critical",
        classification: "DATA_INTEGRITY_FAILURE",
        result: "violation",
        metadata: { checks },
      });
    } else if (degraded) {
      logEvent({
        eventName: "wallet.configuration.degraded",
        severity: "warning",
        result: "degraded",
        action: "integrity_check",
        metadata: {
          legacy_non_dzd_agencies: checks.legacyNonDzdAgencyWallets,
          legacy_non_dzd_wallet_rows: checks.legacyNonDzdWalletRows,
          legacy_final_decisions_missing_document:
            checks.legacyFinalDecisionMissingDocument,
          legacy_missing_document_blobs: checks.legacyMissingDocumentBlobs,
        },
      });
    }

    return {
      status: violation ? "violation" : degraded ? "degraded" : "healthy",
      checks,
      checkedAt,
      cutoverAt: cutover.toISOString(),
    };
  } catch (error) {
    logErrorOnce("integrity.check.failed", error, {
      severity: "error",
      classification: "BUSINESS_FAILURE",
      result: "technical_failed",
      action: "integrity_check",
    });
    return {
      status: "unavailable",
      checks: null,
      checkedAt,
      cutoverAt: cutover.toISOString(),
    };
  }
}
