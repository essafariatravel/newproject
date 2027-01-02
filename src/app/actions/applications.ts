"use server";
import { nonInteractiveStaffIds } from "@/lib/notification-audience";
import { confirmedFilingAtSql, filingHistoryIdSql, filingAction, filingCopy, FILING_CONFIRMED, type FilingState } from "@/lib/filing-confirmation";
import { qualifiedTable } from "@/lib/database-schema";
import { agencyUserIds, notifyUsers } from "@/lib/notifications";
import { getUiLocale } from "@/lib/ui-i18n";
import { currentOperationActor } from "@/lib/operation-identity";

/**
 * Application lifecycle actions — used by both the agency portal and the
 * Back Office. Authorization and tenant checks happen inside each action.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { applications, notifications, priorities, statuses, users, visaTypes } from "@/db/schema";
import { requireStaff, requireUser } from "@/lib/auth";
import { staffUploadFromForm } from "@/lib/staff-uploads";
import { requirePermission } from "@/lib/rbac";
import { assertApplicationAccess } from "@/lib/documents";
import { AppError, isStaffRole, type AuthUser } from "@/lib/types";
import {
  changeApplicationStatus,
  getStatusHistory,
  getSubmissionGate,
  recordApplicationDecision,
  submitApplication,
  type DecisionOutcome,
} from "@/lib/applications";
import { runAction } from "@/lib/action-helpers";
import { recordAudit, type AuditTransaction } from "@/lib/audit";
import { assertAgencyOperational } from "@/lib/agency-identity";

const idSchema = z.string().uuid("Invalid identifier.");

/**
 * Dossiers in a terminal state never participate in bulk changes: an outcome
 * (approved / rejected) and a cancellation are business events, not batch edits.
 */
const FINAL_STATUS_CODES = new Set(["APPROVED", "REJECTED", "CANCELLED", "COMPLETED", "REFUSED"]);

function clientIp(headers: Headers): string | null {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

async function headersOf(): Promise<Headers> {
  const { headers } = await import("next/headers");
  return headers();
}

/** Retained only to refuse callers from obsolete deployed clients. */
async function refuseLegacyMutation(path: string): Promise<never> {
  return runAction(path, async () => {
    await requireUser();
    throw new AppError("OBSOLETE_WORKFLOW", "Use the three-step request wizard. Submitted traveller details are locked.");
  });
}

export async function createApplicationAction(_formData: FormData): Promise<void> {
  return refuseLegacyMutation("/portal/applications/new");
}

export async function addApplicantAction(_formData: FormData): Promise<void> {
  return refuseLegacyMutation("/portal/applications");
}

export async function updateApplicantAction(_formData: FormData): Promise<void> {
  return refuseLegacyMutation("/portal/applications");
}

export async function removeApplicantAction(_formData: FormData): Promise<void> {
  return refuseLegacyMutation("/portal/applications");
}
/* -------------------------------- submit -------------------------------- */

export async function submitApplicationAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = String(formData.get("back") ?? `/portal/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireUser();
    const result = await submitApplication({
      applicationId,
      actor: user,
      overrideReason: formData.get("overrideReason") ? String(formData.get("overrideReason")) : null,
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath("/portal");
    revalidatePath("/portal/wallet");
    revalidatePath("/admin");
    return `Application ${result.reference} submitted. Wallet charged — new balance ${result.charge.balanceAfter}.`;
  });
}

export async function cancelDraftAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = String(formData.get("back") ?? `/portal/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireUser();
    await changeApplicationStatus({
      applicationId,
      toStatusCode: "CANCELLED",
      reason: String(formData.get("reason") ?? "") || null,
      actor: user,
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath("/portal/applications");
    return "Application cancelled.";
  });
}

/* ---------------------------- status & assign --------------------------- */

export async function changeStatusAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = String(formData.get("back") ?? `/admin/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireUser();
    const data = z
      .object({
        toStatusCode: z.string().trim().min(2).max(60),
        reason: z.string().trim().max(1000).optional(),
      })
      .parse({
        toStatusCode: formData.get("toStatusCode"),
        reason: formData.get("reason") || undefined,
      });
    await changeApplicationStatus({
      applicationId,
      toStatusCode: data.toStatusCode,
      reason: data.reason ?? null,
      actor: user,
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath("/admin");
    revalidatePath(`/portal/applications/${applicationId}`);
    return "Application status updated.";
  });
}

/** Record official filing for direct applications without inventing an embassy transition. */
export async function confirmFilingAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = `/admin/applications/${applicationId}`;
  await runAction(back, async () => {
    const user = await requireStaff();
    requirePermission(user, "applications.status.change");
    const copy = filingCopy[await getUiLocale()];
    const historyId = z.union([z.literal(""), idSchema]).parse(formData.get("historyId")) || null;
    if (formData.get("confirmFiling") !== "yes") throw new AppError("VALIDATION", copy.pending);
    const ipAddress = clientIp(await headersOf());
    const saved = await db.transaction(async (tx) => {
      const actor = await currentOperationActor(tx, user);
      requirePermission(actor, "applications.status.change");
      requirePermission(actor, "applications.view.all");
      if (actor.agencyId || !isStaffRole(actor.role)) throw new AppError("FORBIDDEN", "Staff access required.");
      // Acquire the row before reading its evidence. A second click observes the first commit.
      const [app] = await tx.select({ id: applications.id, agencyId: applications.agencyId, reference: applications.reference })
        .from(applications).where(eq(applications.id, applicationId)).for("update");
      if (!app) throw new AppError("NOT_FOUND", "Application not found.");
      const state = await tx.execute<FilingState & Record<string, unknown>>(sql`
        select s.code as "statusCode", (s.active and not s.is_terminal and not s.is_draft) as active,
          a.submitted_at is not null as submitted,
          coalesce(a.visa_rule_snapshot->>'embassyApplicability', vt.embassy_applicability) as embassy,
          ${sql.raw(filingHistoryIdSql())} as "historyId", ${sql.raw(confirmedFilingAtSql())} as "confirmedAt",
          exists(select 1 from ${sql.raw(qualifiedTable("document_requests"))} dr
            where dr.application_id=a.id and dr.status='OPEN') as "openRequest",
          exists(select 1 from ${sql.raw(qualifiedTable("application_cancellation_requests"))} cr
            where cr.application_id=a.id and cr.status='PENDING') as "pendingCancellation"
        from ${applications} a join ${statuses} s on s.id=a.status_id
        join ${visaTypes} vt on vt.id=a.visa_type_id
        where a.id=${app.id} for share of s,vt`);
      const row = state.rows[0];
      const next = row ? filingAction(row, historyId) : "blocked";
      if (next === "blocked") throw new AppError("BAD_STATE", copy.changed);
      if (next === "already-confirmed") return null;
      await tx.update(applications).set({ updatedAt: new Date() }).where(eq(applications.id, app.id));
      await recordAudit({ actor, action: FILING_CONFIRMED, entity: "application", entityId: app.id,
        agencyId: app.agencyId, metadata: { statusHistoryId: historyId }, ipAddress }, tx);
      return app;
    });
    if (saved) {
      await notifyUsers(await agencyUserIds(saved.agencyId), {
        type: "STATUS_CHANGED", title: `Application ${saved.reference}: Filing confirmed`,
        body: "Your application has been filed. We are waiting for a decision.",
        applicationId: saved.id, agencyId: saved.agencyId, link: `/portal/applications/${saved.id}`,
      });
    }
    revalidatePath(back);
    revalidatePath("/portal");
    revalidatePath(`/portal/applications/${applicationId}`);
    return copy.confirmed;
  });
}

/* ------------------------ final decision (staff) ------------------------ */

export async function recordDecisionAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = String(formData.get("back") ?? `/admin/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireStaff();
    requirePermission(user, "applications.review");
    const outcomeRaw = String(formData.get("outcome") ?? "");
    if (!["APPROVED", "REJECTED"].includes(outcomeRaw)) {
      throw new AppError("VALIDATION", "Choose a decision outcome (Approved / Rejected).");
    }
    const file = formData.get("file");
    const decisionFile = formData.has("uploadId") ? staffUploadFromForm(formData) :
      file instanceof File ? { name: file.name, type: file.type, size: file.size, data: Buffer.from(await file.arrayBuffer()) } : undefined;
    const result = await recordApplicationDecision({
      applicationId,
      outcome: outcomeRaw as DecisionOutcome,
      actor: user,
      file: decisionFile,
      note: String(formData.get("note") ?? ""),
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath("/admin");
    revalidatePath(`/portal/applications/${applicationId}`);
    revalidatePath("/admin/documents");
    revalidatePath("/portal/documents");
    return result.documentId ? "Decision recorded and document shared with the agency." : "Decision recorded and agency notified.";
  });
}

async function activeOfficer(tx: AuditTransaction, officerId: string | null) {
  if (!officerId) return null;
  const [officer] = await tx.select({ id: users.id, name: users.name, username: users.username,
    role: users.role, agencyId: users.agencyId, status: users.status, activationPending: users.activationPending })
    .from(users).where(eq(users.id, officerId)).limit(1).for("share");
  if (!officer || !isStaffRole(officer.role) || officer.agencyId || officer.status !== "ACTIVE" || officer.activationPending) {
    throw new AppError("VALIDATION", "Dossiers can only be assigned to active ESSAFARIA staff.");
  }
  return officer;
}

async function writeAssignment(tx: AuditTransaction, app: { id: string; reference: string; agencyId: string; assignedTo: string | null },
  officer: Awaited<ReturnType<typeof activeOfficer>>, actor: AuthUser, bulk: boolean) {
  const assignedTo = officer?.id ?? null;
  if (app.assignedTo === assignedTo) return;
  const [previous] = app.assignedTo ? await tx.select({ name: users.name }).from(users).where(eq(users.id, app.assignedTo)) : [];
  await tx.update(applications).set({ assignedTo, updatedAt: new Date() }).where(eq(applications.id, app.id));
  await recordAudit({ actor, action: "APPLICATION_ASSIGNED", entity: "application", entityId: app.id, agencyId: app.agencyId,
    metadata: { reference: app.reference, oldAssignedTo: app.assignedTo, oldAssignedToName: previous?.name ?? null,
      assignedTo, assignedToName: officer?.name ?? null, assignedToUsername: officer?.username ?? null, bulk } }, tx);
  if (assignedTo && nonInteractiveStaffIds()?.includes(assignedTo)!==false) return;
  if (assignedTo && assignedTo !== actor.id) {
    await tx.insert(notifications).values({ userId: assignedTo, type: "APPLICATION_ASSIGNED", title: `Assigned: ${app.reference}`,
      body: `${actor.name} assigned this dossier to you.`, link: `/admin/applications/${app.id}`, agencyId: app.agencyId, applicationId: app.id });
  }
}

export async function assignOfficerAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = String(formData.get("back") ?? `/admin/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireStaff();
    requirePermission(user, "applications.assign");
    if (user.agencyId) throw new AppError("FORBIDDEN", "Staff access required.");
    const assignedToRaw = formData.get("assignedTo");
    const assignedTo = assignedToRaw && assignedToRaw !== "" ? idSchema.parse(assignedToRaw) : null;
    await db.transaction(async (tx) => {
      await currentOperationActor(tx,user);
      const [app] = await tx.select({ id: applications.id, reference: applications.reference, agencyId: applications.agencyId, assignedTo: applications.assignedTo })
        .from(applications).where(eq(applications.id, applicationId)).limit(1).for("update");
      if (!app) throw new AppError("NOT_FOUND", "Application not found.");
      await assertAgencyOperational(tx, app.agencyId,app.id);
      await writeAssignment(tx, app, await activeOfficer(tx, assignedTo), user, false);
    });
    revalidatePath(back);
    return assignedTo ? "Case officer assigned." : "Assignment cleared.";
  });
}

/* ------------------------------ safe bulk ------------------------------- */
/**
 * §"safe bulk actions (assign / priority / export)".
 *
 * Deliberately narrow: the ONLY bulk operations are assignment and priority.
 * There is no bulk approve, reject, wallet debit or delete anywhere in the
 * product (§decision integrity — every outcome stays an explicit, single-dossier
 * staff action). Rows that are already finished (REJECTED / CANCELLED / APPROVED
 * handled by the same guard) are skipped rather than silently mutated, the count
 * is reported back, and every touched dossier gets its own audit entry.
 */
const BULK_LIMIT = 200;

async function parseBulkIds(formData: FormData, executor: AuditTransaction | typeof db = db) {
  const raw = formData.getAll("ids").map(String).filter((v) => v.trim() !== "");
  if (raw.length === 0) throw new AppError("VALIDATION", "Select at least one dossier first.");
  if (raw.length > BULK_LIMIT) throw new AppError("VALIDATION", `Select at most ${BULK_LIMIT} dossiers at a time.`);
  const ids = [...new Set(raw.map((v) => idSchema.parse(v)))];
  // Tenant/RBAC safe by construction: staff-only, and only ids that really exist.
  const rows = await executor
    .select({ id: applications.id, reference: applications.reference, statusCode: statuses.code, terminal: statuses.isTerminal, agencyId: applications.agencyId, priorityId: applications.priorityId })
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .where(inArray(applications.id, ids)).for("update", { of: applications });
  if (rows.length !== ids.length) throw new AppError("NOT_FOUND", "One of the selected dossiers no longer exists.");
  if (rows.some((r) => r.terminal || FINAL_STATUS_CODES.has(r.statusCode))) {
    throw new AppError(
      "VALIDATION",
      "Finished dossiers (approved / rejected / cancelled) are excluded from bulk changes — open them individually if a correction is needed.",
    );
  }
  return rows;
}

export async function bulkAssignAction(formData: FormData): Promise<void> {
  await runAction("/admin/applications", async () => {
    const user = await requireStaff();
    requirePermission(user, "applications.assign");
    const assignedToRaw = formData.get("assignedTo");
    const assignedTo = assignedToRaw && String(assignedToRaw) !== "" ? idSchema.parse(assignedToRaw) : null;
    const rows = await db.transaction(async (tx) => {
      await currentOperationActor(tx,user);
      const rows = await parseBulkIds(formData, tx);
      const officer = await activeOfficer(tx, assignedTo);
      for (const row of rows) {
        const [current] = await tx.select({ assignedTo: applications.assignedTo }).from(applications).where(eq(applications.id, row.id));
        await writeAssignment(tx, { ...row, assignedTo: current!.assignedTo }, officer, user, true);
      }
      return rows;
    });
    revalidatePath("/admin/applications");
    return assignedTo ? `${rows.length} dossier(s) assigned to the selected officer.` : `Assignment cleared on ${rows.length} dossier(s).`;
  });
}

export async function bulkPriorityAction(formData: FormData): Promise<void> {
  await runAction("/admin/applications", async () => {
    const user = await requireStaff();
    requirePermission(user, "applications.review");
    const { rows, priority } = await db.transaction(async (tx) => {
      await currentOperationActor(tx,user);
      const rows = await parseBulkIds(formData, tx);
      const reason = z.string().trim().min(10, "A priority change reason of at least 10 characters is required.").max(1000).parse(formData.get("reason") ?? "");
      const priorityId = idSchema.parse(formData.get("priorityId"));
      const [priority] = await tx.select().from(priorities).where(and(eq(priorities.id, priorityId), eq(priorities.active, true))).limit(1).for("share");
      if (!priority) throw new AppError("VALIDATION", "Choose a valid priority.");
      if (priority.code === "EXPRESS") throw new AppError("VALIDATION", "Express priority requires an approved business definition before use.");
      for (const row of rows) {
        if (row.priorityId === priorityId) continue;
        const [oldPriority] = await tx.select({ code: priorities.code, name: priorities.name }).from(priorities).where(eq(priorities.id, row.priorityId));
        await tx.update(applications).set({ priorityId, updatedAt: new Date() }).where(eq(applications.id, row.id));
        await recordAudit({ actor: user, action: "APPLICATION_PRIORITY_CHANGED", entity: "application", entityId: row.id, agencyId: row.agencyId,
          metadata: { oldPriorityId: row.priorityId, oldPriorityCode: oldPriority?.code, oldPriorityName: oldPriority?.name,
            newPriorityId: priorityId, newPriorityCode: priority.code, newPriorityName: priority.name, reason, bulk: true } }, tx);
      }
      return { rows, priority };
    });
    revalidatePath("/admin/applications");
    return `Priority "${priority.name}" applied to ${rows.length} dossier(s).`;
  });
}

export async function updateInternalNotesAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = String(formData.get("back") ?? `/admin/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireStaff();
    requirePermission(user, "applications.review");
    if (user.agencyId) throw new AppError("FORBIDDEN", "Staff access required.");
    const notes = z.string().trim().max(5000).parse(formData.get("internalNotes") ?? "");
    await db.transaction(async (tx) => {
      await currentOperationActor(tx,user);
      const [app] = await tx.select({ id: applications.id, reference: applications.reference, agencyId: applications.agencyId, internalNotes: applications.internalNotes })
        .from(applications).where(eq(applications.id, applicationId)).limit(1).for("update");
      if (!app) throw new AppError("NOT_FOUND", "Application not found.");
      await assertAgencyOperational(tx, app.agencyId,app.id);
      if (app.internalNotes === notes) return;
      await tx.update(applications).set({ internalNotes: notes, updatedAt: new Date() }).where(eq(applications.id, applicationId));
      await recordAudit({ actor: user, action: "APPLICATION_NOTES_UPDATED", entity: "application", entityId: applicationId, agencyId: app.agencyId,
        metadata: { reference: app.reference, oldInternalNotes: app.internalNotes, newInternalNotes: notes } }, tx);
    });
    revalidatePath(back);
    return "Internal notes saved.";
  });
}

/* ------------------------------ gate preview ---------------------------- */

export async function submissionGateFor(applicationId: string) {
  const user = await requireUser(),id=idSchema.parse(applicationId);
  await assertApplicationAccess(id,user);
  return getSubmissionGate(id);
}

export async function historyFor(applicationId: string) {
  const user = await requireUser(),id=idSchema.parse(applicationId);
  await assertApplicationAccess(id,user);
  return getStatusHistory(id);
}

/* -------------------- atomic 3-step request (Phase 2.3) -------------------- */

/**
 * Final step of the new portal wizard: ONE FormData carrying traveller rows,
 * notes, and the document files. Everything is validated and committed in a
 * single server transaction in `submitVisaRequest` — no draft state exists.
 * On any enumerated validation failure the user returns to the wizard with a
 * stable, localizable error code strap (`?error=<code>`).
 */
function lastTextField(fd: FormData, key: string): string {
  const vals = fd.getAll(key).filter((x): x is string => typeof x === "string" && x.trim() !== "");
  return vals.length > 0 ? vals[vals.length - 1]!.trim() : "";
}

export async function submitRequestAction(formData: FormData): Promise<void> {
  const { requireAgencyUser } = await import("@/lib/auth");
  const user = await requireAgencyUser();
  const ip = clientIp(await headersOf());
  const { submitVisaRequest } = await import("@/lib/requests");
  type RequestTraveller = import("@/lib/requests").RequestTraveller;

  const idempotencyKey = String(formData.get("idempotencyKey") ?? "");
  // The controlled wizard writes countryId through a hidden input (which a
  // plain FormData submit may precede with an empty first entry); take the
  // LAST non-empty value, matching how browsers/RSC clients merge fields.
  const countryId = lastTextField(formData, "countryId");
  const visaTypeId = lastTextField(formData, "visaTypeId");
  const priorityCode = String(formData.get("priorityCode") ?? "") || null;
  const agencyNotes = String(formData.get("agencyNotes") ?? "") || null;

  // Phase 2-Final: ONE applicant — full name + nationality only.
  const travellers: RequestTraveller[] = [];
  const fullName = String(formData.get("t0_fullName") ?? "").trim();
  const nationality = String(formData.get("t0_nationality") ?? "").trim();
  if (fullName || nationality) {
    travellers.push({ fullName, nationality });
  }

  // Files: every entry named file_<documentTypeId> (multiple allowed).
  const documents: { documentTypeId: string; file: { name: string; type: string; size: number; data: Buffer } }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("file_") || typeof value === "string") continue;
    const documentTypeId = key.slice(5);
    if (!/^[0-9a-f-]{36}$/i.test(documentTypeId)) continue;
    if (value.size === 0 && !value.name) continue; // untouched picker
    documents.push({
      documentTypeId,
      file: { name: value.name, type: value.type, size: value.size, data: Buffer.from(await value.arrayBuffer()) },
    });
  }

  const { redirect } = await import("next/navigation");
  let applicationId = "";
  try {
    const result = await submitVisaRequest({
      actor: user,
      idempotencyKey,
      countryId,
      visaTypeId,
      priorityCode,
      agencyNotes,
      travellers,
      documents,
      ipAddress: ip,
    });
    applicationId = result.applicationId;
  } catch (error) {
    if (error instanceof AppError) {
      redirect(`/portal/applications/new?error=${encodeURIComponent(error.code)}`);
    }
    console.error("submit-request-failed", error);
    redirect("/portal/applications/new?error=INTERNAL");
  }

  revalidatePath("/portal/applications");
  redirect(`/portal/applications/${applicationId}?submitted=1`);
}
