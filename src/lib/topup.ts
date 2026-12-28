import { recordMail } from "@/lib/visa-os-gmail/portal-gmail";
import { requirePermission } from "@/lib/rbac";
import {logEvent,logErrorOnce} from "@/lib/observability";
import { configuredStorageProvider } from "@/lib/storage-config";
/**
 * Wallet top-up requests — §10.
 *
 * The agency wallet is prepaid and there is NO payment gateway in V1, so an
 * agency that runs out of credit must never hit a dead end. It raises a
 * persisted request; authorised staff review it and credit the wallet through
 * the normal wallet service; the resulting ledger row is linked back to the
 * request.
 *
 * Guarantees enforced here (server-side):
 *   - an agency can only create/see its OWN requests (tenant scoping),
 *   - an agency can never mark its own request processed,
 *   - processing is idempotent: the request is claimed with a conditional
 *     UPDATE inside the same transaction that moves the money, and the ledger
 *     row is linked with a UNIQUE index (one credit ⇔ one request),
 *   - the credit itself goes through `applyWalletMutation` — the single wallet
 *     mutation primitive, so all wallet invariants (no negative balance,
 *     immutable ledger, DZD only) hold identically.
 */
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { db, pool } from "@/lib/db";
import {
  agencies,
  applications,
  walletTopupRequests,
  walletTransactions,
  auditLogs,
  notifications,
  users,
} from "@/db/schema";
import { qualifiedTable } from "@/lib/database-schema";
import { AppError, type AuthUser, MAX_UPLOAD_BYTES, STAFF_ROLES, isStaffRole } from "@/lib/types";
import { randomUUID } from "node:crypto";
import { storageProvider, storageReferenceCommitted } from "@/lib/storage";
import { fileNameProblem, fileNameErrorMessage } from "@/lib/filename";
import { validateDocumentFormat } from "@/lib/upload-validation";
import { assertStoredFileIntegrity, sha256Hex } from "@/lib/file-integrity";
import { applyWalletMutation, getBalance } from "@/lib/wallet";
import { recordAuditPg } from "@/lib/audit";
import { staffAudience } from "@/lib/notification-audience";
import { agencyUserIds, notifyUsers } from "@/lib/notifications";
import { currentOperationActor, currentOperationActorPg } from "@/lib/operation-identity";

/** Roles allowed to move money (crediting a processed top-up). */
export const TOPUP_PROCESSING_ROLES = STAFF_ROLES;

export const TOPUP_STATUSES = ["PENDING", "PROCESSED", "REJECTED", "CANCELLED"] as const;
export type TopupStatus = (typeof TOPUP_STATUSES)[number];

export interface TopupRequestRow {
  id: string;
  reference: string;
  agencyId: string;
  amount: string;
  currency: string;
  note: string | null;
  status: string;
  createdAt: Date;
  processedAt: Date | null;
  decisionNote: string | null;
  walletTransactionId: string | null;
  walletReference: string | null;
  proofFilename: string | null;
  requestedByName: string | null;
  processedByName: string | null;
  agencyName?: string | null;
}

/* ------------------------------------------------------------------ */
/* Agency side                                                        */
/* ------------------------------------------------------------------ */

export interface TopupProofFile { name: string; type: string; size: number; data: Buffer }

export function validateTopupProof(file: TopupProofFile | undefined): asserts file is TopupProofFile {
  if (!file || file.size <= 0 || file.data.length === 0) throw new AppError("NO_FILE", "Upload your bank transfer receipt.");
  if (file.size > MAX_UPLOAD_BYTES || file.data.length > MAX_UPLOAD_BYTES) throw new AppError("FILE_TOO_LARGE", "Files must be 2 MB or smaller.");
  const problem = fileNameProblem(file.name);
  if (problem) throw new AppError("INVALID_FILENAME", fileNameErrorMessage(problem));
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) throw new AppError("UNSUPPORTED_TYPE", "Upload a matching PDF, JPG or PNG receipt.");
  validateDocumentFormat(file);
}

interface ReceiptSnapshot {
  key: string | null;
  filename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  sha256: string | null;
}

function invalidStoredReceipt(): AppError {
  return new AppError("PROOF_INVALID", "The stored receipt is invalid. Reject this request and ask the Agency to upload a valid receipt.");
}

/** Metadata alone cannot authorize money when the original storage is corrupt. */
function assertStoredReceipt(proof: ReceiptSnapshot, stored: { data: Buffer; mimeType: string }): void {
  if (!proof.filename || !proof.mimeType || !proof.sizeBytes || proof.sizeBytes !== stored.data.length ||
      stored.mimeType.split(";")[0]?.trim().toLowerCase() !== proof.mimeType) throw invalidStoredReceipt();
  try {
    assertStoredFileIntegrity({ data: stored.data, expectedSizeBytes: proof.sizeBytes, expectedSha256: proof.sha256 });
    validateTopupProof({ name: proof.filename, type: proof.mimeType, size: proof.sizeBytes, data: stored.data });
  } catch {
    throw invalidStoredReceipt();
  }
}

/** A receipt never causes a payment or returns another operator's data. */
export async function topupReceipt(actor: AuthUser, attempt: string): Promise<string | null> {
  if (actor.role !== "AGENCY_ADMIN" || !actor.agencyId || actor.mustChangePassword)
    throw new AppError("FORBIDDEN", "Unavailable");
  const agency = actor.agencyId;
  return db.transaction(async tx => {
    await currentOperationActor(tx, actor, "read");
    const [row] = await tx.select({reference: walletTopupRequests.reference}).from(walletTopupRequests)
      .where(and(eq(walletTopupRequests.agencyId, agency), eq(walletTopupRequests.requestedBy, actor.id),
        eq(walletTopupRequests.idempotencyKey, attempt))).limit(1);
    return row?.reference ?? null;
  });
}

export async function createTopupRequest(params: {
  agencyId: string;
  amount: number;
  note?: string | null;
  actor: AuthUser;
  proof?: TopupProofFile;
  idempotencyKey?: string;
}): Promise<{ id: string; reference: string; amount: string }> {
  if (params.actor.role !== "AGENCY_ADMIN" || !params.actor.agencyId || params.actor.agencyId !== params.agencyId || params.actor.mustChangePassword) throw new AppError("FORBIDDEN", "Only your agency administrator can request a wallet top-up.");
  if (params.idempotencyKey && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.idempotencyKey)) throw new AppError("VALIDATION", "Refresh this form before submitting.");
  const { amount } = params;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new AppError("INVALID_AMOUNT", "Enter a top-up amount greater than zero.");
  }
  if (amount > 100_000_000) {
    throw new AppError("INVALID_AMOUNT", "This amount is too large. Contact ESSAFARIA for large fundings.");
  }
  const amountAbs = (Math.round(amount * 100) / 100).toFixed(2);
  if (Number(amountAbs) <= 0) throw new AppError("INVALID_AMOUNT", "Enter an amount of at least 0.01 DZD.");
  if ((params.note?.trim().length ?? 0) > 500) throw new AppError("VALIDATION", "The note is too long.");

  function checkReplay(row: typeof walletTopupRequests.$inferSelect) {
    if (row.requestedBy !== params.actor.id || row.amount !== amountAbs ||
        (params.proof && (row.proofSha256 !== sha256Hex(params.proof.data) || (row.note ?? "") !== (params.note?.trim() ?? "")))) {
      throw new AppError("ATTEMPT_CHANGED", "This receipt belongs to a different request.");
    }
    return { id: row.id, reference: row.reference, amount: row.amount };
  }
  if (params.idempotencyKey) {
    const existing = await db.transaction(async tx => {
      await currentOperationActor(tx, params.actor);
      const [row] = await tx.select().from(walletTopupRequests).where(and(eq(walletTopupRequests.agencyId, params.agencyId), eq(walletTopupRequests.idempotencyKey, params.idempotencyKey!)));
      return row;
    });
    if (existing) return checkReplay(existing);
  }
  validateTopupProof(params.proof);
  const proof = params.proof;
  const proofSha256 = sha256Hex(proof.data);

  const requestId = randomUUID();
  const key = `topup-proofs/${params.agencyId}/${requestId}/${randomUUID()}`;
  await storageProvider().put(key, proof.data, proof.type);
  // A lost COMMIT acknowledgement must never erase a referenced proof.
  let committing=false;
  try {
    const result = await db.transaction(async (tx) => {
      const actor = await currentOperationActor(tx, params.actor);
      const [agency] = await tx.select({ id: agencies.id, status: agencies.status }).from(agencies).where(eq(agencies.id, params.agencyId)).for("update");
      if (!agency || agency.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This agency cannot request a top-up.");
      if (params.idempotencyKey) {
        const [existing] = await tx.select().from(walletTopupRequests).where(and(eq(walletTopupRequests.agencyId, params.agencyId), eq(walletTopupRequests.idempotencyKey, params.idempotencyKey)));
        if (existing) return { ...checkReplay(existing), reused: true };
      }
      const [pending] = await tx.select({ id: walletTopupRequests.id }).from(walletTopupRequests).where(and(eq(walletTopupRequests.agencyId, params.agencyId), eq(walletTopupRequests.status, "PENDING")));
      if (pending) throw new AppError("TOPUP_PENDING", "You already have a pending top-up request.");
      const [row] = await tx.insert(walletTopupRequests).values({ id: requestId, agencyId: params.agencyId, amount: amountAbs, currency: "DZD", note: params.note?.trim() || null,
        requestedBy: actor.id, status: "PENDING", proofStorageKey: key, proofFilename: proof.name, proofMimeType: proof.type,
        proofSizeBytes: proof.data.length, proofSha256, idempotencyKey: params.idempotencyKey ?? null }).returning();
      await tx.insert(auditLogs).values({ actorId: actor.id, actorEmail: actor.email, actorRole: actor.role,
        action: "WALLET_TOPUP_REQUESTED", entity: "wallet_topup_request", entityId: row!.id, agencyId: params.agencyId,
        metadata: { reference: row!.reference, amount: amountAbs, currency: "DZD", evidenceIntegrity: "SHA256_RECORDED" } });
      const staff = await tx.select({ id: users.id }).from(users).where(staffAudience());
      if (staff.length) await tx.insert(notifications).values(staff.map((u) => ({ userId: u.id, type: "TOPUP_REQUESTED", title: `Wallet top-up request ${row!.reference}`,
        body: `${actor.agencyName ?? "Agency"} requested ${amountAbs} DZD.`, link: `/admin/billing#topup-${row!.id}`, topupRequestId: row!.id, agencyId: params.agencyId })));
      await recordMail(tx,{kind:"TOPUP_REQUESTED",sourceId:row!.id,agencyId:params.agencyId});
      await storageReferenceCommitted(tx, key);
      committing=true;
      return { id: row!.id, reference: row!.reference, amount: row!.amount, reused: false };
    });
    if (result.reused) await storageProvider().delete(key).catch(() => {});
    return { id: result.id, reference: result.reference, amount: result.amount };
  } catch (error) {
    if(!committing) await storageProvider().delete(key).catch(() => {});
    throw error;
  }
}

/** Agency-facing list: always scoped to the caller's own agency. */
export async function listTopupRequestsForAgency(agencyId: string, limit = 25, filters: {offset?:number; status?:TopupStatus; reference?:string; from?:Date; to?:Date} = {}): Promise<TopupRequestRow[]> {
  const rows = await db
    .select({
      id: walletTopupRequests.id,
      reference: walletTopupRequests.reference,
      agencyId: walletTopupRequests.agencyId,
      amount: walletTopupRequests.amount,
      currency: walletTopupRequests.currency,
      note: walletTopupRequests.note,
      status: walletTopupRequests.status,
      createdAt: walletTopupRequests.createdAt,
      processedAt: walletTopupRequests.processedAt,
      decisionNote: walletTopupRequests.decisionNote,
      walletTransactionId: walletTopupRequests.walletTransactionId,
      walletReference: walletTransactions.reference,
      proofFilename: walletTopupRequests.proofFilename,
    })
    .from(walletTopupRequests)
    .leftJoin(walletTransactions, eq(walletTopupRequests.walletTransactionId, walletTransactions.id))
    .where(and(eq(walletTopupRequests.agencyId, agencyId),filters.status?eq(walletTopupRequests.status,filters.status):undefined,filters.reference?sql`strpos(lower(${walletTopupRequests.reference}),lower(${filters.reference})) > 0`:undefined,filters.from?gte(walletTopupRequests.createdAt,filters.from):undefined,filters.to?lt(walletTopupRequests.createdAt,filters.to):undefined))
    .orderBy(desc(walletTopupRequests.createdAt),desc(walletTopupRequests.id))
    .limit(limit).offset(filters.offset??0);
  return rows.map((r) => ({ ...r, requestedByName: null, processedByName: null }));
}

/* ------------------------------------------------------------------ */
/* Staff side                                                         */
/* ------------------------------------------------------------------ */

export async function listTopupRequests(options?: {
  status?: TopupStatus | "ALL";
  agencyId?: string;
  focusId?: string;
  limit?: number;
}): Promise<(TopupRequestRow & { agencyStatus: string; agencyBalance: string })[]> {
  const conditions = [];
  if (options?.status && options.status !== "ALL") {
    conditions.push(eq(walletTopupRequests.status, options.status));
  }
  if (options?.agencyId) conditions.push(eq(walletTopupRequests.agencyId, options.agencyId));

  const base = db
    .select({
      id: walletTopupRequests.id,
      reference: walletTopupRequests.reference,
      agencyId: walletTopupRequests.agencyId,
      amount: walletTopupRequests.amount,
      currency: walletTopupRequests.currency,
      note: walletTopupRequests.note,
      status: walletTopupRequests.status,
      createdAt: walletTopupRequests.createdAt,
      processedAt: walletTopupRequests.processedAt,
      decisionNote: walletTopupRequests.decisionNote,
      walletTransactionId: walletTopupRequests.walletTransactionId,
      walletReference: walletTransactions.reference,
      proofFilename: walletTopupRequests.proofFilename,
      agencyName: agencies.legalName,
      agencyStatus: agencies.status,
      agencyBalance: agencies.balance,
    })
    .from(walletTopupRequests)
    .innerJoin(agencies, eq(walletTopupRequests.agencyId, agencies.id))
    .leftJoin(walletTransactions, eq(walletTopupRequests.walletTransactionId, walletTransactions.id));

  const rows = await (conditions.length > 0 ? base.where(and(...conditions)) : base)
    .orderBy(...(options?.focusId ? [sql`case when ${walletTopupRequests.id} = ${options.focusId}::uuid then 0 else 1 end`] : []),
      desc(walletTopupRequests.createdAt))
    .limit(options?.limit ?? 100);
  return rows.map((r) => ({ ...r, requestedByName: null, processedByName: null }));
}

/**
 * Process a pending request.
 *
 * Claiming the request, moving the money and linking the ledger happen in ONE
 * transaction. Receipt storage is read first, then its key is checked under
 * the request lock. A retry can never double-credit because the second attempt
 * finds no PENDING row.
 */
export async function processTopupRequest(params: {
  requestId: string;
  actor: AuthUser;
  decision: "CREDIT" | "REJECT";
  decisionNote?: string | null;
  /** Credit amount may be adjusted by staff (partial funding); defaults to the requested amount. */
  amount?: number;
  ipAddress?: string | null;
}): Promise<{
  status: "PROCESSED" | "REJECTED";
  reference: string;
  walletTransactionId: string | null;
  amount: string;
  balanceAfter: string | null;
}> {
  const started=performance.now();
  const timings:Record<string,number>={};
  let checkpoint=started;
  const mark=(phase:string)=>{const now=performance.now();timings[phase]=Math.round(now-checkpoint);checkpoint=now;};
  // Authorization lives in the service, not only in the action/page that calls
  // it: agency roles (and VISA_AGENT, which may VIEW wallets but never move
  // money) can never process their own or anyone else's top-up request.
  if (!isStaffRole(params.actor.role) || params.actor.agencyId || params.actor.mustChangePassword) {
    throw new AppError("FORBIDDEN", "Your role cannot process wallet top-ups.");
  }

  const note = params.decisionNote?.trim() || null;
  if (!["CREDIT", "REJECT"].includes(params.decision)) throw new AppError("VALIDATION", "Choose an approval or rejection.");
  if (note && note.length > 500) throw new AppError("VALIDATION", "The decision note is too long.");
  if (params.decision === "REJECT" && !note) {
    throw new AppError("REASON_REQUIRED", "Give a reason for rejecting this top-up request.");
  }

  // The database storage provider needs its own pool connection. Complete the
  // read before holding a transaction client or the request's row lock.
  let verifiedProof: ReceiptSnapshot | null = null;
  let proofVerificationFailure: { error: unknown } | undefined;
  if (params.decision === "CREDIT") {
    const [request] = await db.select({
      reference: walletTopupRequests.reference,
      status: walletTopupRequests.status,
      proofStorageKey: walletTopupRequests.proofStorageKey,
      proofFilename: walletTopupRequests.proofFilename,
      proofMimeType: walletTopupRequests.proofMimeType,
      proofSizeBytes: walletTopupRequests.proofSizeBytes,
      proofSha256: walletTopupRequests.proofSha256,
    }).from(walletTopupRequests).where(eq(walletTopupRequests.id, params.requestId)).limit(1);
    if (!request) throw new AppError("NOT_FOUND", "Top-up request not found.");
    if (request.status !== "PENDING") {
      throw new AppError("TOPUP_ALREADY_PROCESSED", `Top-up request ${request.reference} was already ${request.status.toLowerCase()}.`);
    }
    verifiedProof = { key: request.proofStorageKey, filename: request.proofFilename,
      mimeType: request.proofMimeType, sizeBytes: request.proofSizeBytes, sha256: request.proofSha256 };
    if (verifiedProof.key) {
      try {
        const stored = await storageProvider().get(verifiedProof.key);
        assertStoredReceipt(verifiedProof, stored);
      } catch (error) {
        // The locked status guard must still take precedence if another caller
        // processed this request while its receipt was being read.
        proofVerificationFailure = { error };
      }
    }
  }

  mark("proof_check_ms");
  const client = await pool.connect();
  mark("connection_ms");
  let outcome: {
    status: "PROCESSED" | "REJECTED";
    reference: string;
    walletTransactionId: string | null;
    amount: string;
    balanceAfter: string | null;
    agencyId: string;
  };
  try {
    await client.query("begin");
    const actor = await currentOperationActorPg(client, params.actor);
    requirePermission(actor,"wallet.adjust");
    mark("identity_lock_ms");

    // 1. Claim — FOR UPDATE + status guard makes concurrent processing impossible.
    const claim = await client.query<{
      id: string;
      reference: string;
      agency_id: string;
      amount: string;
      status: string;
      note: string | null;
      proof_storage_key: string | null;
      proof_filename: string | null;
      proof_mime_type: string | null;
      proof_size_bytes: number | null;
      proof_sha256: string | null;
    }>(
      `select id, reference, agency_id, amount::text as amount, status, note, proof_storage_key,
              proof_filename, proof_mime_type, proof_size_bytes, proof_sha256
         from ${qualifiedTable("wallet_topup_requests")}
        where id = $1
        for update`,
      [params.requestId],
    );
    const req = claim.rows[0];
    if (!req) {
      await client.query("rollback");
      throw new AppError("NOT_FOUND", "Top-up request not found.");
    }
    if (req.status !== "PENDING") {
      await client.query("rollback");
      throw new AppError(
        "TOPUP_ALREADY_PROCESSED",
        `Top-up request ${req.reference} was already ${req.status.toLowerCase()}.`,
      );
    }

    if (params.decision === "REJECT") {
      await client.query(
        `update ${qualifiedTable("wallet_topup_requests")}
            set status = 'REJECTED', decision_note = $2, processed_by = $3,
                processed_at = now(), updated_at = now()
          where id = $1 and status = 'PENDING'`,
        [req.id, note, actor.id],
      );
      await recordAuditPg(client, { actor, action: "WALLET_TOPUP_REJECTED", entity: "wallet_topup_request",
        entityId: req.id, agencyId: req.agency_id, metadata: { reference: req.reference, reason: note }, ipAddress: params.ipAddress ?? null });
      await recordMail(client,{kind:"WALLET_TOPUP_DECIDED",sourceId:req.id,agencyId:req.agency_id});
      await client.query("commit");
      outcome = {
        status: "REJECTED",
        reference: req.reference,
        walletTransactionId: null,
        amount: req.amount,
        balanceAfter: null,
        agencyId: req.agency_id,
      };
    } else {
      if (!req.proof_storage_key) throw new AppError("PROOF_REQUIRED", "A bank transfer receipt is required before crediting this request.");
      if (!verifiedProof || req.proof_storage_key !== verifiedProof.key || req.proof_filename !== verifiedProof.filename ||
          req.proof_mime_type !== verifiedProof.mimeType || req.proof_size_bytes !== verifiedProof.sizeBytes || req.proof_sha256 !== verifiedProof.sha256) {
        throw new AppError("PROOF_CHANGED", "The bank transfer receipt changed. Review the request again before crediting it.");
      }
      if (proofVerificationFailure) throw proofVerificationFailure.error;
      if (configuredStorageProvider() !== "supabase") {
        // Keep DB storage proof valid through the financial commit. Re-read on
        // this client; a second provider call while holding locks can deadlock
        // a small pool. The row lock also prevents concurrent blob deletion.
        const blob = (await client.query<{ data: Buffer; mime_type: string; size_bytes: number }>(
          `select data, mime_type, size_bytes from ${qualifiedTable("document_blobs")} where key=$1 for share`,
          [req.proof_storage_key],
        )).rows[0];
        if (!blob || blob.size_bytes !== verifiedProof.sizeBytes) throw invalidStoredReceipt();
        assertStoredReceipt(verifiedProof, { data: blob.data, mimeType: blob.mime_type });
      }
      const requested = Number(req.amount);
      const credit = params.amount === undefined ? requested : params.amount;
      if (!Number.isFinite(credit) || credit <= 0) {
        await client.query("rollback");
        throw new AppError("INVALID_AMOUNT", "Credit amount must be greater than zero.");
      }
      if (credit > requested) {
        await client.query("rollback");
        throw new AppError(
          "INVALID_AMOUNT",
          `Credit cannot exceed the requested amount (${requested} DZD). Raise a wallet adjustment instead.`,
        );
      }
      mark("locked_proof_check_ms");
      const amountAbs = (Math.round(credit * 100) / 100).toFixed(2);
      if (Number(amountAbs) <= 0) throw new AppError("INVALID_AMOUNT", "Credit amount must be at least 0.01 DZD.");

      // 2. Move the money through the single wallet primitive.
      const mutation = await applyWalletMutation(client, {
        agencyId: req.agency_id,
        operation: "CREDIT",
        amountAbs,
        reason: `Wallet top-up ${req.reference}`,
        actorId: actor.id,
      });

      mark("wallet_mutation_ms");
      // 3. Link + close the request (unique index guarantees 1:1).
      const updated = await client.query<{ id: string }>(
        `update ${qualifiedTable("wallet_topup_requests")}
            set status = 'PROCESSED', wallet_transaction_id = $2, decision_note = $3,
                processed_by = $4, processed_at = now(), updated_at = now()
          where id = $1 and status = 'PENDING'
          returning id`,
        [req.id, mutation.transactionId, note ?? `Credited ${amountAbs} DZD.`, actor.id],
      );
      if (!updated.rows[0]) {
        await client.query("rollback");
        throw new AppError("TOPUP_ALREADY_PROCESSED", `Top-up request ${req.reference} was already processed.`);
      }

      await client.query(
        `insert into ${qualifiedTable("audit_logs")}
           (actor_id, actor_email, actor_role, agency_id, action, entity, entity_id, metadata, ip_address)
         values ($1, $2, $3, $4, 'WALLET_TOPUP_PROCESSED', 'wallet_topup_request', $5, $6::jsonb, $7)`,
        [
          actor.id,
          actor.email,
          actor.role,
          req.agency_id,
          req.id,
          JSON.stringify({
            reference: req.reference,
            amount: amountAbs,
            currency: "DZD",
            walletTransactionId: mutation.transactionId,
            walletReference: mutation.reference,
            balanceBefore: mutation.balanceBefore,
            balanceAfter: mutation.balanceAfter,
            evidenceId: req.id,
            evidenceIntegrity: "VERIFIED",
            processingTimingsMs: {...timings},
          }),
          params.ipAddress ?? null,
        ],
      );
      await recordMail(client,{kind:"WALLET_TOPUP_DECIDED",sourceId:req.id,agencyId:req.agency_id});
      await client.query("commit");
      outcome = {
        status: "PROCESSED",
        reference: req.reference,
        walletTransactionId: mutation.transactionId,
        amount: amountAbs,
        balanceAfter: mutation.balanceAfter,
        agencyId: req.agency_id,
      };
    }
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  mark("commit_and_release_ms");
  // Notification failure cannot invalidate an already committed credit.
  try {
  const recipients = await agencyUserIds(outcome.agencyId);
  const money = (value: string | number | null | undefined) => {
    const n = typeof value === "string" ? Number(value) : value;
    if (n === null || n === undefined || !Number.isFinite(n)) return null;
    return new Intl.NumberFormat("en-DZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  };
  const credited = money(outcome.amount);
  const balanceNow = money(outcome.balanceAfter);
  await notifyUsers(recipients, {
    type: "WALLET_TOPUP_DECIDED",
    title:
      outcome.status === "PROCESSED"
        ? `Wallet topped up — ${credited ?? outcome.amount} DZD`
        : "Wallet top-up request rejected",
    body:
      outcome.status === "PROCESSED"
        ? `Request ${outcome.reference} was credited to your wallet${credited ? ` (+${credited} DZD)` : ""}` +
          `${balanceNow ? `. New balance: ${balanceNow} DZD.` : "."}`
        : `Request ${outcome.reference} was rejected. ${note ?? ""}`.trim(),
    link: "/portal/wallet",
    agencyId: outcome.agencyId,
  });
  } catch(error) { logErrorOnce("wallet.topup.notification_failed",error,{severity:"error",classification:"BUSINESS_FAILURE",result:"notification_failed",action:"wallet_topup"}); }
  mark("notification_ms");
  logEvent({eventName:"wallet.topup.processed",action:"wallet_topup",result:outcome.status,durationMs:Math.round(performance.now()-started),metadata:timings});

  return {
    status: outcome.status,
    reference: outcome.reference,
    walletTransactionId: outcome.walletTransactionId,
    amount: outcome.amount,
    balanceAfter: outcome.balanceAfter,
  };
}

/** Staff dashboard indicator. */
export async function countPendingTopups(): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(walletTopupRequests)
    .where(eq(walletTopupRequests.status, "PENDING"));
  return rows[0]?.count ?? 0;
}

/** Context used by the submission screen to explain a shortfall precisely. */
export async function topupShortfall(
  agencyId: string,
  required: number,
): Promise<{ balance: string; missing: number; pendingReference: string | null }> {
  const balance = await getBalance(agencyId);
  const current = Number(balance.balance);
  const missing = Math.max(0, Math.round((required - current) * 100) / 100);
  const pending = await db
    .select({ reference: walletTopupRequests.reference })
    .from(walletTopupRequests)
    .where(and(eq(walletTopupRequests.agencyId, agencyId), eq(walletTopupRequests.status, "PENDING")))
    .limit(1);
  return { balance: balance.balance, missing, pendingReference: pending[0]?.reference ?? null };
}

/** Guard used by the submission wizard UI (and tests) for "is this bookable". */
export async function topupRequestById(id: string, actor?: AuthUser) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new AppError("NOT_FOUND", "Top-up request not found.");
  if (actor && (actor.mustChangePassword || (actor.agencyId ? actor.role !== "AGENCY_ADMIN" : !isStaffRole(actor.role)))) throw new AppError("FORBIDDEN", "You cannot access top-up receipts.");
  const rows = await db.select().from(walletTopupRequests).where(eq(walletTopupRequests.id, id)).limit(1);
  const row = rows[0] ?? null;
  if (actor?.agencyId && row && row.agencyId !== actor.agencyId) throw new AppError("NOT_FOUND", "Top-up request not found.");
  return row;
}

/** Used by the agency wallet page to show the applications linked to credits. */
export async function topupApplicationsFor(agencyId: string) {
  return db
    .select({ id: applications.id, reference: applications.reference })
    .from(applications)
    .where(eq(applications.agencyId, agencyId))
    .limit(1);
}
