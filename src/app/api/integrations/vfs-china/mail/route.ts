import { NextResponse } from "next/server";
import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  applicants, applications, countries, documents, documentTypes,
  passportMrzEvidence, statuses, users, vfsChinaBindings, vfsChinaMailEvents,
} from "@/db/schema";
import { agencyAudience } from "@/lib/notification-audience";
import { recordApplicationDecision } from "@/lib/applications";
import { AppError, MAX_UPLOAD_BYTES } from "@/lib/types";
import { sha256Hex } from "@/lib/file-integrity";
import { validateDocumentFormat } from "@/lib/upload-validation";
import { readRequestBodyLimited } from "@/lib/http-body";
import { activePilot, pilotHash, type Pilot } from "@/lib/vfs-pilot-profile";
import { currentPassportMrzEvidence, pilotPassportInScope } from "@/lib/passport-ocr-evidence";
import {
  hasVfsCertificateHeading, inspectVfsChinaMail, matchVfsChinaCertificate, parseVfsCertificateText,
  type ChinaApplicationCandidate, type VfsChinaCertificate,
} from "@/lib/vfs-china-certificate";
import {
  isVfsChinaPreviewTarget, requireSignedVfsRequest, vfsIntegrationEnabled, vfsMailDecisionEnabled,
  vfsServiceActor, MAX_VFS_INTAKE_BYTES,
} from "@/lib/vfs-integration-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const MAX_PDF_B64 = Math.ceil(MAX_UPLOAD_BYTES / 3) * 4;

const mailShape = z.object({
  gmailMessageId: z.string().regex(/^[A-Za-z0-9_-]{8,120}$/),
  from: z.string().max(300),
  recipients: z.array(z.string().max(300)).min(1).max(12),
  subject: z.string().max(250),
  body: z.string().max(25_000),
  pdfFilename: z.string().max(130),
  pdfBase64: z.string().min(100).max(MAX_PDF_B64).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  certificateText: z.string().min(35).max(80_000),
  gmailDmarcVerified: z.literal(true),
  previewDryRun: z.literal(true).optional(),
  pilotMode: z.enum(["dry-run", "one-certificate"]).optional(),
}).strict();

function failure(err: unknown): NextResponse {
  if (err instanceof z.ZodError || err instanceof SyntaxError) {
    return NextResponse.json({ code: "VALIDATION" }, { status: 400, headers: HEADERS });
  }
  if (err instanceof AppError) {
    return NextResponse.json({ code: err.code }, {
      status: err.code === "NOT_ENABLED" ? 404 :
        err.code === "UNAUTHENTICATED" ? 401 :
        err.code === "NOT_CONFIGURED" ? 503 : 400,
      headers: HEADERS,
    });
  }
  return NextResponse.json({ code: "UNAVAILABLE" }, { status: 503, headers: HEADERS });
}

async function existingEvent(messageId: string, reference: string | undefined, p?: Pilot | null) {
  const sameMessage = eq(vfsChinaMailEvents.gmailMessageId, messageId);
  const [row] = await db.select().from(vfsChinaMailEvents)
    .where(p ? and(sameMessage, eq(vfsChinaMailEvents.applicationId, p.applicationId),
      inArray(vfsChinaMailEvents.applicationId, db.select({ id: applications.id }).from(applications)
        .where(and(eq(applications.id, p.applicationId), eq(applications.agencyId, p.agencyId)))))
      : or(sameMessage, reference ? eq(vfsChinaMailEvents.certificateReference, reference) : undefined))
    .orderBy(desc(sameMessage), desc(eq(vfsChinaMailEvents.status, "COMPLETED")), desc(vfsChinaMailEvents.gmailMessageId))
    .limit(1);
  return row ?? null;
}

async function candidateForVfsReference(
  certificate: VfsChinaCertificate, executor: Pick<typeof db, "select"> = db, lockPassport = false, pilot?: Pilot,
): Promise<ChinaApplicationCandidate[]> {
  // Resolve the binding, its traveller and the current passport in the same database snapshot.
  const { latestPassport, passportOcrVerified } = currentPassportMrzEvidence(executor, lockPassport);

  return executor.select({
    applicationId: applications.id,
    agencyId: applications.agencyId,
    destinationIso2: countries.iso2,
    statusCode: statuses.code,
    isTerminal: statuses.isTerminal,
    vfsReference: vfsChinaBindings.vfsReference,
    passportNumber: applicants.passportNumber,
    passportOcrVerified,
  }).from(vfsChinaBindings)
    .innerJoin(applications, eq(vfsChinaBindings.applicationId, applications.id))
    .innerJoin(countries, eq(applications.countryId, countries.id))
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .leftJoin(applicants, eq(applicants.applicationId, applications.id))
    .leftJoin(passportMrzEvidence, eq(passportMrzEvidence.applicationId, applications.id))
    .leftJoinLateral(latestPassport, sql`true`)
    .where(and(
      inArray(vfsChinaBindings.vfsReference, [certificate.reference, certificate.applicationFormNumber]),
      pilot ? and(eq(applications.id, pilot.applicationId), eq(applications.agencyId, pilot.agencyId),
        eq(latestPassport.id, pilot.documentId)) : undefined,
    )).limit(3);
}

// Check both reference forms across all bindings. Read no other applicant's identity.
async function uniquePilotBinding(p: Pilot, certificate: VfsChinaCertificate,
  reader: Pick<typeof db, "select"> = db, lock = false) {
  if (!await pilotPassportInScope(reader, p, lock)) return false;
  if (p.mode === "one-certificate") {
    // Refuse before claiming the message, then hold one eligible recipient through the decision.
    const recipients = reader.select({ id: users.id }).from(users)
      .where(agencyAudience(p.agencyId)).orderBy(users.id).limit(1);
    const [recipient] = await (lock ? recipients.for("share") : recipients);
    if (!recipient) return false;
  }
  const [row] = await reader.select({ single: sql<boolean>`count(*) = 1` })
    .from(vfsChinaBindings)
    .where(inArray(vfsChinaBindings.vfsReference, [certificate.reference, certificate.applicationFormNumber]));
  return row?.single === true && activePilot()?.digest === p.digest;
}

type MailLease = { eventId: string; attempt: number };
type Claim = ({ state: "CLAIMED" } & MailLease) | { state: "BUSY" | "DONE" | "MISMATCH" };

function ownsMailLease(lease: MailLease) {
  return and(
    eq(vfsChinaMailEvents.gmailMessageId, lease.eventId),
    eq(vfsChinaMailEvents.attempts, lease.attempt),
    eq(vfsChinaMailEvents.status, "PROCESSING"),
  );
}

/**
 * The Gmail key is unique in the ledger. Transaction locks also serialize
 * identical certificates and dossiers under distinct Gmail IDs. The attempt
 * number prevents a delayed worker from ending a lease held by its successor.
 */
async function claimMail(input: {
  messageId: string; reference: string; pdfHash: string; applicationId: string;
}): Promise<Claim> {
  return db.transaction(async (tx) => {
    const keys = [`app:${input.applicationId}`, `pdf:${input.pdfHash}`, `ref:${input.reference}`];
    for (const key of keys) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`essafaria:vfs-mail:${key}`}, 0))`);
    }
    const [old, duplicate] = await tx.select().from(vfsChinaMailEvents).where(or(
      eq(vfsChinaMailEvents.gmailMessageId, input.messageId),
      eq(vfsChinaMailEvents.certificateReference, input.reference),
      eq(vfsChinaMailEvents.pdfSha256, input.pdfHash),
      eq(vfsChinaMailEvents.applicationId, input.applicationId),
    )).limit(2).for("update");
    if (duplicate) return { state: "MISMATCH" };
    const now = new Date(), leasedUntil = new Date(now.getTime() + 10 * 60_000);
    if (old) {
      if (old.certificateReference !== input.reference ||
          old.pdfSha256 !== input.pdfHash || old.applicationId !== input.applicationId)
        return { state: "MISMATCH" };
      if (old.status === "COMPLETED") return { state: "DONE" };
      if (old.leasedUntil > now) return { state: "BUSY" };
      const attempt = old.attempts + 1;
      await tx.update(vfsChinaMailEvents).set({
        status: "PROCESSING", attempts: attempt,
        leasedUntil, lastErrorCode: null, updatedAt: now,
      }).where(eq(vfsChinaMailEvents.gmailMessageId, old.gmailMessageId));
      return { state: "CLAIMED", eventId: old.gmailMessageId, attempt };
    }
    const [newEvent] = await tx.insert(vfsChinaMailEvents).values({
      gmailMessageId: input.messageId,
      certificateReference: input.reference,
      pdfSha256: input.pdfHash,
      applicationId: input.applicationId,
      leasedUntil,
    }).onConflictDoNothing().returning({ id: vfsChinaMailEvents.gmailMessageId });
    return newEvent ? { state: "CLAIMED", eventId: newEvent.id, attempt: 1 } : { state: "BUSY" };
  });
}

function outcome(outcome: string): NextResponse {
  return NextResponse.json({ outcome }, { headers: HEADERS });
}

/**
 * Signed event from an OWNER-installed Gmail Apps Script that independently
 * verifies Gmail Authentication-Results and extracts the PDF text using Docs.
 * This is not a public "approve dossier" API: 3 feature gates, HMAC, unique
 * Staff reference, MRZ evidence, canonical decision transition + audit.
 */
export async function POST(request: Request) {
  try {
    if (!vfsIntegrationEnabled()) throw new AppError("NOT_ENABLED", "VFS integration is disabled.");
    // Only the server-side Gmail connector may submit a certificate. No browser origin is allowed.
    if (request.headers.get("origin") !== null || request.headers.has("sec-fetch-site"))
      return NextResponse.json({ code: "FORBIDDEN" }, { status: 403, headers: HEADERS });
    const raw = await readRequestBodyLimited(request, MAX_VFS_INTAKE_BYTES);
    const pilot = await requireSignedVfsRequest(request, raw, "mail");
    const input = mailShape.parse(JSON.parse(raw.toString("utf8")) as unknown);
    const automaticDecisionEnabled = vfsMailDecisionEnabled();
    if (pilot ? (input.pilotMode !== pilot.mode || input.previewDryRun ||
          pilotHash(input.gmailMessageId) !== pilot.messageSha256 ||
          (pilot.mode === "one-certificate") !== automaticDecisionEnabled) : input.pilotMode !== undefined)
      return outcome("REVIEW_REQUIRED");
    if (input.previewDryRun && !isVfsChinaPreviewTarget()) return outcome("REVIEW_REQUIRED");
    // A synthetic Preview smoke test must NEVER enter the decision workflow,
    // even if someone accidentally enables the auto-decision feature flag.
    const syntheticProbe = input.gmailMessageId.startsWith("PREVIEWDRYRUN_");
    if (syntheticProbe && (!isVfsChinaPreviewTarget() ||
        process.env.VFS_CHINA_AUTO_DECISION_ENABLED !== "false" || automaticDecisionEnabled))
      return outcome("REVIEW_REQUIRED");
    const decisionEnabled = automaticDecisionEnabled && !input.previewDryRun;
    const file = Buffer.from(input.pdfBase64, "base64");
    if (file.length < 100 || file.length > MAX_UPLOAD_BYTES ||
        file.toString("base64") !== input.pdfBase64 ||
        !/%%EOF[\t\n\r\f \0]*$/.test(file.subarray(-1024).toString("latin1")))
      return outcome("REVIEW_REQUIRED");
    const filename = input.pdfFilename;
    try {
      validateDocumentFormat({ name: filename, type: "application/pdf", data: file });
    } catch { return outcome("REVIEW_REQUIRED"); }

    const certificate = parseVfsCertificateText(input.certificateText);
    if (!certificate || (!syntheticProbe && !hasVfsCertificateHeading(input.certificateText)))
      return outcome("REVIEW_REQUIRED");
    const pdfHash = sha256Hex(file);
    if (pilot && (syntheticProbe || pdfHash !== pilot.certificateSha256 ||
        ![certificate.reference, certificate.applicationFormNumber].some(ref => pilotHash(ref) === pilot.bindingSha256)))
      return outcome("REVIEW_REQUIRED");
    // Idempotency must never bypass mail-source verification.
    const source = {
      from: input.from, recipients: input.recipients, subject: input.subject,
      body: input.body, pdfFilename: filename,
      gmailDmarcVerified: input.gmailDmarcVerified,
    };
    if (inspectVfsChinaMail(source) !== certificate.reference) return outcome("REVIEW_REQUIRED");
    try {
      const pdf = await PDFDocument.load(file, { updateMetadata: false, throwOnInvalidObject: true });
      if (pdf.getPageCount() === 0) return outcome("REVIEW_REQUIRED");
    } catch { return outcome("REVIEW_REQUIRED"); }

    const prior = await existingEvent(input.gmailMessageId, decisionEnabled ? certificate.reference : undefined, pilot);
    if (prior) {
      if (prior.pdfSha256 !== pdfHash || prior.certificateReference !== certificate.reference)
        return outcome("REVIEW_REQUIRED");
      if (prior.status === "COMPLETED") return outcome("ALREADY_PROCESSED");
      // Recovery: the canonical approval transaction may have committed but
      // a response/ledger update may have been lost after the PDF was stored.
      // An exact approved-document SHA confirms success without reapproving.
      const [recorded] = await db.select({ id: documents.id })
        .from(documents)
        .innerJoin(documentTypes, eq(documents.documentTypeId, documentTypes.id))
        .innerJoin(applications, eq(documents.applicationId, applications.id))
        .innerJoin(statuses, eq(applications.statusId, statuses.id))
        .where(and(
          eq(documents.applicationId, prior.applicationId),
          eq(documents.sha256, pdfHash),
          eq(documents.status, "ACCEPTED"),
          eq(documentTypes.code, "DECISION_VISA_APPROVAL"),
          eq(statuses.code, "APPROVED"),
        )).limit(1);
      if (recorded) {
        if (decisionEnabled) {
          await db.update(vfsChinaMailEvents).set({
            status: "COMPLETED", decisionDocumentId: recorded.id,
            completedAt: new Date(), updatedAt: new Date(), lastErrorCode: null,
          }).where(and(
            eq(vfsChinaMailEvents.gmailMessageId, prior.gmailMessageId),
            eq(vfsChinaMailEvents.attempts, prior.attempts),
            eq(vfsChinaMailEvents.status, prior.status),
          ));
        }
        return outcome("ALREADY_PROCESSED");
      }
    }

    if (pilot && !await uniquePilotBinding(pilot, certificate)) return outcome("REVIEW_REQUIRED");
    const candidates = pilot ? await candidateForVfsReference(certificate, db, false, pilot)
      : await candidateForVfsReference(certificate);
    // TRUST BOUNDARY: this fact comes only from our owner-controlled,
    // HMAC-authenticated Apps Script. Never accept unsigned email claims.
    const match = matchVfsChinaCertificate(source, certificate, candidates);

    if (match.state === "IGNORED_OFFLINE") return outcome("IGNORED_OFFLINE");
    if (match.state !== "MATCHED") return outcome("REVIEW_REQUIRED");

    if (pilot && (match.applicationId !== pilot.applicationId || match.agencyId !== pilot.agencyId ||
        activePilot()?.digest !== pilot.digest)) return outcome("REVIEW_REQUIRED");
    // The dry-run path stops before any lease, storage or decision.
    if (!decisionEnabled) return outcome("MATCHED_DRY_RUN");

    const actor = await vfsServiceActor();
    if (pilot && (actor.id !== pilot.actorId || activePilot()?.digest !== pilot.digest)) return outcome("REVIEW_REQUIRED");
    const claimed = await claimMail({
      messageId: input.gmailMessageId,
      reference: certificate.reference,
      pdfHash,
      applicationId: match.applicationId,
    });
    if (claimed.state === "DONE") return outcome("ALREADY_PROCESSED");
    if (claimed.state === "BUSY") return outcome("PROCESSING");
    if (claimed.state !== "CLAIMED") return outcome("REVIEW_REQUIRED");

    try {
      const decided = await recordApplicationDecision({
        actor, applicationId: match.applicationId, outcome: "APPROVED",
        file: { name: filename, type: "application/pdf", size: file.length, data: file },
        assertEligibility: async (tx, locked) => {
          const [activeLease] = await tx.select({ id: vfsChinaMailEvents.gmailMessageId }).from(vfsChinaMailEvents)
            .where(and(ownsMailLease(claimed), gt(vfsChinaMailEvents.leasedUntil, new Date())))
            .limit(1).for("update");
          if (!activeLease) throw new AppError("INVALID_STATE", "VFS mail lease expired.");

          if (pilot && (locked.id !== pilot.applicationId || locked.agencyId !== pilot.agencyId ||
              !await uniquePilotBinding(pilot, certificate, tx, true)))
            throw new AppError("INVALID_STATE", "Pilot scope changed.");
          const current = matchVfsChinaCertificate(source, certificate,
            await candidateForVfsReference(certificate, tx, true, pilot ?? undefined));
          if (current.state !== "MATCHED" || current.applicationId !== locked.id || current.agencyId !== locked.agencyId ||
              locked.agencyId !== match.agencyId)
            throw new AppError("INVALID_STATE", "VFS certificate requires review.");
        },
      });
      await db.update(vfsChinaMailEvents).set({
        status: "COMPLETED", decisionDocumentId: decided.documentId,
        completedAt: new Date(), lastErrorCode: null, updatedAt: new Date(),
      }).where(ownsMailLease(claimed));
      return outcome("APPROVED");
    } catch (err) {
      // No retry until next lease, so a partial storage failure can be
      // reconciled. Never leak source content or passport details to callers.
      const errorCode = err instanceof AppError ? err.code : "UNAVAILABLE";
      await db.update(vfsChinaMailEvents).set({
        status: "REVIEW_REQUIRED", lastErrorCode: errorCode,
        leasedUntil: new Date(Date.now() + 10 * 60_000), updatedAt: new Date(),
      }).where(ownsMailLease(claimed)).catch(() => {});
      return outcome("REVIEW_REQUIRED");
    }
  } catch (err) { return failure(err); }
}
