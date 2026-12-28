import "server-only";
import { and, desc, eq, exists, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { qualifiedTable } from "@/lib/database-schema";
import {
  agencies, applicants, applications, countries, documents, documentTypes, vfsChinaBindings,
  passportMrzEvidence, statuses,
} from "@/db/schema";
import { AppError, isStaffRole, type AuthUser } from "@/lib/types";
import { currentOperationActor } from "@/lib/operation-identity";
import { assertAgencyOperational } from "@/lib/agency-identity";
import { recordAudit } from "@/lib/audit";
import { extractVerifiedPassportMrz } from "@/lib/passport-mrz";
import { activePilot, pilotHash, requiresProductionPilot, type Pilot } from "./vfs-pilot-profile";
import { vfsChinaStaffBindingEnabled } from "@/lib/vfs-china-bindings";
import { VFS_CHINA_PASSPORT_STATUSES, VFS_CHINA_PASSPORT_TYPES } from "@/lib/vfs-china-certificate";

export type PassportOcrRecordOutcome = "RECORDED" | "UNCHANGED" | "REVIEW_REQUIRED" | "VERIFIED_DRY_RUN";

type PassportReader = Pick<typeof db, "select">;

function latestPassportQuery(reader: PassportReader, applicationId: string | typeof applications.id) {
  return reader.select({
    id: documents.id,
    status: documents.status,
    applicantId: documents.applicantId,
  }).from(documents)
    .where(and(
      eq(documents.applicationId, applicationId),
      exists(reader.select({ id: documentTypes.id }).from(documentTypes).where(and(
        eq(documentTypes.id, documents.documentTypeId),
        inArray(documentTypes.code, VFS_CHINA_PASSPORT_TYPES),
      ))),
      ne(documents.status, "REJECTED"),
    ))
    .orderBy(desc(documents.createdAt), desc(documents.id)).limit(1);
}

/** Resolve the approved passport before storage access, then repeat under the
 * application lock before recording evidence or releasing document bytes. */
export async function pilotPassportInScope(reader: PassportReader, p: Pilot, lock = false) {
  if (activePilot()?.digest !== p.digest) return false;
  const selection = reader.select({
    reference: vfsChinaBindings.vfsReference, traveler: applicants.id, owner: documents.applicantId,
  }).from(documents)
    .innerJoin(applications, eq(applications.id, documents.applicationId))
    .innerJoin(agencies, eq(agencies.id, applications.agencyId))
    .innerJoin(applicants, eq(applicants.applicationId, applications.id))
    .innerJoin(countries, eq(countries.id, applications.countryId))
    .innerJoin(statuses, eq(statuses.id, applications.statusId))
    .innerJoin(documentTypes, eq(documentTypes.id, documents.documentTypeId))
    .innerJoin(vfsChinaBindings, eq(vfsChinaBindings.applicationId, applications.id))
    .where(and(
      eq(applications.id, p.applicationId), eq(applications.agencyId, p.agencyId), eq(agencies.status, "ACTIVE"),
      ne(vfsChinaBindings.savedBy, p.actorId),
      eq(countries.iso2, "CN"), eq(statuses.isTerminal, false), inArray(statuses.code, ["IN_PROCESS", "EMBASSY_SENT"]),
      eq(documents.id, p.documentId), eq(documents.sha256, p.documentSha256), eq(documents.mimeType, "application/pdf"),
      inArray(documentTypes.code, VFS_CHINA_PASSPORT_TYPES), inArray(documents.status, VFS_CHINA_PASSPORT_STATUSES),
      sql`not exists (select 1 from ${sql.raw(qualifiedTable("application_cancellation_requests"))} c
        where c.application_id = ${applications.id} and c.status in ('PENDING', 'APPROVED'))`,
    )).limit(2);
  const [first, extra] = await (lock ? selection.for("share") : selection);
  if (!first || extra || (first.owner && first.owner !== first.traveler) ||
      pilotHash(first.reference) !== p.bindingSha256) return false;
  const latest = latestPassportQuery(reader, p.applicationId);
  const [passport] = await (lock ? latest.for("share") : latest);
  return passport?.id === p.documentId && activePilot()?.digest === p.digest;
}

/** Use in a query joining applications, applicants and passportMrzEvidence. */
export function currentPassportMrzEvidence(reader: PassportReader, lockPassport = false) {
  const passportQuery = latestPassportQuery(reader, applications.id);
  // Staff review can change the passport status without locking the application.
  const latestPassport = (lockPassport ? passportQuery.for("share") : passportQuery).as("vfs_latest_passport");
  const passportOcrVerified = sql<boolean>`coalesce(${and(
    eq(latestPassport.id, passportMrzEvidence.documentId),
    inArray(latestPassport.status, VFS_CHINA_PASSPORT_STATUSES),
    or(isNull(latestPassport.applicantId), eq(latestPassport.applicantId, applicants.id)),
  )}, false)`;
  return { latestPassport, passportOcrVerified };
}

/**
 * Persist an OCR-derived passport number only after ALL TD3 MRZ check digits
 * passed. The OCR engine is a trusted internal dependency; raw OCR text is
 * never logged or retained. No client-facing action accepts arbitrary OCR text.
 *
 * This is an ingestion sink, not an OCR engine. The actual image/PDF OCR worker
 * must be qualified independently before automatic processing is enabled.
 */
export async function recordVerifiedPassportFromOcr(input: {
  documentId: string;
  ocrText: string;
  actor: AuthUser;
  extractorVersion: string;
  pilot?: Pilot | null;
}): Promise<PassportOcrRecordOutcome> {
  const p = input.pilot;
  if (requiresProductionPilot() && (!p || p.mode !== "dry-run" || p.digest !== activePilot()?.digest ||
      input.documentId !== p.documentId || input.actor.id !== p.actorId))
    throw new AppError("NOT_FOUND", "Passport not found.");
  if (!vfsChinaStaffBindingEnabled(p?.applicationId)) throw new AppError("NOT_ENABLED", "VFS China OCR storage is disabled.");
  if (!/^[A-Za-z0-9._-]{2,60}$/.test(input.extractorVersion))
    throw new AppError("VALIDATION", "Invalid internal extractor version.");
  if (input.actor.mustChangePassword) throw new AppError("FORBIDDEN", "Please complete sign-in first.");
  const parsed = extractVerifiedPassportMrz(input.ocrText);
  if (!parsed) return "REVIEW_REQUIRED";

  let stage = "actor-authorization";
  try {
  return await db.transaction(async (tx) => {
    await currentOperationActor(tx, input.actor);
    stage = "document-lock";
    // Explicitly lock the owning application using an unqualified FOR UPDATE target.
    // Drizzle's .for("update", { of: applications }) emits a schema-qualified
    // relation in the OF clause for pgSchema tables; PostgreSQL rejects it (42601).
    const locked = await tx.execute(sql`select id from ${sql.raw(qualifiedTable("applications"))}
      where id = (select application_id from ${sql.raw(qualifiedTable("documents"))}
        where id = ${input.documentId}::uuid)
      for update`);
    if (!locked.rows.length) throw new AppError("NOT_FOUND", "Passport document not found.");
    if (p && !await pilotPassportInScope(tx, p, true)) throw new AppError("NOT_FOUND", "Passport not found.");
    stage = "document-lookup";
    const [doc] = await tx.select({
      id: documents.id,
      applicationId: documents.applicationId,
      docStatus: documents.status,
      docType: documentTypes.code,
      agencyId: applications.agencyId,
      countryIso2: countries.iso2,
      terminal: statuses.isTerminal,
    }).from(documents)
      .innerJoin(documentTypes, eq(documentTypes.id, documents.documentTypeId))
      .innerJoin(applications, eq(applications.id, documents.applicationId))
      .innerJoin(countries, eq(countries.id, applications.countryId))
      .innerJoin(statuses, eq(statuses.id, applications.statusId))
      .where(eq(documents.id, input.documentId))
      .limit(1);

    if (!doc) throw new AppError("NOT_FOUND", "Passport document not found.");
    if (doc.countryIso2 !== "CN" || doc.terminal ||
        !VFS_CHINA_PASSPORT_TYPES.some((type) => type === doc.docType) ||
        !VFS_CHINA_PASSPORT_STATUSES.some((status) => status === doc.docStatus)) {
      throw new AppError("INVALID_DOCUMENT", "Only an open China dossier's passport document can be read.");
    }
    if (input.actor.agencyId) {
      if (input.actor.agencyId !== doc.agencyId)
        throw new AppError("FORBIDDEN", "The passport is not owned by this agency.");
    } else if (!isStaffRole(input.actor.role)) {
      throw new AppError("FORBIDDEN", "Invalid OCR operation actor.");
    }
    stage = "agency-check";
    await assertAgencyOperational(tx, doc.agencyId, doc.applicationId);
    stage = "latest-document";

    // A replacement passport may have been submitted while OCR was running.
    // Never persist an older document as the current verified identity.
    const [latestPassport] = await latestPassportQuery(tx, doc.applicationId);
    if (!latestPassport || latestPassport.id !== doc.id) return "REVIEW_REQUIRED";

    stage = "applicant-check";
    const traveler = await tx.select({ id: applicants.id, passportNumber: applicants.passportNumber })
      .from(applicants).where(eq(applicants.applicationId, doc.applicationId)).limit(2);
    if (traveler.length !== 1) return "REVIEW_REQUIRED";
    if (traveler[0]!.passportNumber &&
        traveler[0]!.passportNumber.trim().toUpperCase() !== parsed.passportNumber) return "REVIEW_REQUIRED";

    stage = "evidence-check";
    const [existing] = await tx.select({
      documentId: passportMrzEvidence.documentId,
    }).from(passportMrzEvidence)
      .where(eq(passportMrzEvidence.applicationId, doc.applicationId)).limit(1);

    if (existing) {
      if (existing.documentId === doc.id &&
          traveler[0]!.passportNumber?.trim().toUpperCase() === parsed.passportNumber) return "UNCHANGED";
      return "REVIEW_REQUIRED";
    }

    if (p && activePilot()?.digest !== p.digest) throw new AppError("NOT_ENABLED", "Pilot expired.");
    if (p?.ocr === "verify") return "VERIFIED_DRY_RUN";

    // The extracted passport number and its evidence become visible together.
    if (!traveler[0]!.passportNumber) {
      stage = "applicant-update";
      await tx.update(applicants).set({ passportNumber: parsed.passportNumber })
        .where(eq(applicants.id, traveler[0]!.id));
    }
    stage = "evidence-insert";
    await tx.insert(passportMrzEvidence).values({
      applicationId: doc.applicationId,
      documentId: doc.id,
      verifiedBy: input.actor.id,
      extractorVersion: input.extractorVersion,
    });
    stage = "audit-insert";
    await recordAudit({
      actor: input.actor,
      action: "PASSPORT_MRZ_VERIFIED",
      entity: "application",
      entityId: doc.applicationId,
      agencyId: doc.agencyId,
      metadata: { sourceDocumentId: doc.id, extractorVersion: input.extractorVersion },
    }, tx);
    return "RECORDED";
  });
  } catch (error) {
    if (process.env.VERCEL_ENV === "preview" && process.env.VFS_CHINA_OCR_TEST_DOCUMENT_ID) {
      const e = error as { name?: unknown; code?: unknown; cause?: { code?: unknown } };
      const kind = typeof e?.name === "string" && /^[A-Za-z0-9_]{2,50}$/.test(e.name) ? e.name : "UnknownError";
      const rawCode = typeof e?.cause?.code === "string" ? e.cause.code : typeof e?.code === "string" ? e.code : "";
      const safeCode = /^[A-Z0-9_]{2,40}$/.test(rawCode) ? rawCode : "unspecified";
      // No passport numbers, OCR text, names, document IDs, SQL text or secrets.
      console.error("[vfs-ocr-preview] stage=" + stage + " kind=" + kind + " code=" + safeCode);
    }
    throw error;
  }
}

export async function isPassportMrzVerified(applicationId: string): Promise<boolean> {
  if (!vfsChinaStaffBindingEnabled(applicationId)) return false;
  const p = activePilot();
  if (requiresProductionPilot() && (!p || !await pilotPassportInScope(db, p))) return false;
  const { latestPassport, passportOcrVerified } = currentPassportMrzEvidence(db);
  const rows = await db.select({ passportNumber: applicants.passportNumber, passportOcrVerified })
    .from(applications)
    .innerJoin(applicants, eq(applicants.applicationId, applications.id))
    .innerJoin(passportMrzEvidence, eq(passportMrzEvidence.applicationId, applications.id))
    .leftJoinLateral(latestPassport, sql`true`)
    .where(eq(applications.id, applicationId)).limit(2);
  return rows.length === 1 && Boolean(rows[0]!.passportNumber) && rows[0]!.passportOcrVerified;
}
