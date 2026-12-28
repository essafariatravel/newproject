import { NextResponse } from "next/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  applications, countries, documents, documentTypes,
  passportMrzEvidence, statuses,
} from "@/db/schema";
import { storageProvider } from "@/lib/storage";
import { assertStoredFileIntegrity } from "@/lib/file-integrity";
import { pilotPassportInScope, recordVerifiedPassportFromOcr } from "@/lib/passport-ocr-evidence";
import {
  isVfsChinaPreviewTarget, requireSignedVfsRequest, vfsOcrWorkerEnabled, vfsServiceActor,
} from "@/lib/vfs-integration-auth";
import { recordAudit } from "@/lib/audit";
import { currentOperationActor } from "@/lib/operation-identity";
import { AppError } from "@/lib/types";
import { readRequestBodyLimited } from "@/lib/http-body";
import { VFS_CHINA_PASSPORT_STATUSES, VFS_CHINA_PASSPORT_TYPES } from "@/lib/vfs-china-certificate";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const uuid = z.string().uuid();
const QUALIFICATION_BRANCH = "codex/isolated-clean-preview-vfs-ocr-gate-20261201";
const QUALIFICATION_DOCUMENT_ID = "74e68ef1-aa88-47b5-8256-5e022636c51e";

function requireOcrPilotDocumentId(): string {
  const stablePreview = isVfsChinaPreviewTarget();
  // Both Preview branches must stay on the same synthetic pilot after the merge.
  const qualificationPreview = process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === QUALIFICATION_BRANCH &&
    process.env.DATABASE_SCHEMA === "visa_os_preview" &&
    process.env.VFS_CHINA_OCR_QUALIFICATION_ENABLED === "true";
  if ((!stablePreview && !qualificationPreview) || process.env.VFS_CHINA_AUTO_DECISION_ENABLED !== "false")
    throw new AppError("NOT_ENABLED", "OCR requires the VFS Preview.");
  const id = uuid.safeParse(process.env.VFS_CHINA_OCR_TEST_DOCUMENT_ID);
  if (!id.success) throw new AppError("NOT_CONFIGURED", "OCR requires a configured synthetic document.");
  const documentId = id.data.toLowerCase();
  if (documentId !== QUALIFICATION_DOCUMENT_ID)
    throw new AppError("NOT_CONFIGURED", "OCR requires the pinned qualification document.");
  return documentId;
}

// This channel is machine-only. Even a same-site browser cannot submit OCR or obtain a file.
function browserContext(request: Request) {
  return request.headers.get("origin") !== null || request.headers.has("sec-fetch-site");
}

function failed(err: unknown): NextResponse {
  if (err instanceof AppError) {
    const status = err.code === "UNAUTHENTICATED" ? 401 : err.code === "NOT_ENABLED" ? 404
      : err.code === "NOT_FOUND" ? 404 : err.code === "NOT_CONFIGURED" ? 503 : 400;
    return NextResponse.json({ code: err.code }, { status, headers: NO_STORE });
  }
  return NextResponse.json({ code: "UNAVAILABLE" }, { status: 503, headers: NO_STORE });
}

/**
 * Signed OCR worker queue/file endpoint. No agency user can read documents
 * through this path; the service principal and HMAC key are required.
 */
export async function GET(request: Request) {
  try {
    if (!vfsOcrWorkerEnabled()) throw new AppError("NOT_ENABLED", "OCR worker is disabled.");
    if (browserContext(request)) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403, headers: NO_STORE });
    const pilot = await requireSignedVfsRequest(request, new Uint8Array(), "ocr");
    const scopedDocumentId = pilot?.documentId ?? requireOcrPilotDocumentId();
    const u = new URL(request.url);
    const action = u.searchParams.get("action");
    if (action !== "file" && action !== "queue") throw new AppError("VALIDATION", "Invalid OCR action.");
    if (action === "file") {
      const requested = uuid.safeParse(u.searchParams.get("documentId"));
      if (!requested.success || requested.data.toLowerCase() !== scopedDocumentId)
        throw new AppError("NOT_FOUND", "Passport not available in this scope.");
    }
    const actor = await vfsServiceActor();

    if (pilot && (pilot.mode !== "dry-run" || !await pilotPassportInScope(db, pilot))) {
      if (action === "queue") return NextResponse.json({ documents: [] }, { headers: NO_STORE });
      throw new AppError("NOT_FOUND", "Passport not found.");
    }

    const eligibility = and(
      pilot ? and(eq(applications.id, pilot.applicationId), eq(applications.agencyId, pilot.agencyId),
        eq(documents.sha256, pilot.documentSha256), eq(documents.mimeType, "application/pdf")) : undefined,
      eq(countries.iso2, "CN"),
      eq(statuses.isTerminal, false),
      inArray(documentTypes.code, VFS_CHINA_PASSPORT_TYPES),
      eq(documents.id, scopedDocumentId),
      inArray(documents.status, VFS_CHINA_PASSPORT_STATUSES),
      isNull(passportMrzEvidence.applicationId),
    );

    if (action === "queue") {
      const rows = await db.select({
        id: documents.id,
        applicationId: documents.applicationId,
        mime: documents.mimeType,
        bytes: documents.sizeBytes,
      }).from(documents)
        .innerJoin(applications, eq(documents.applicationId, applications.id))
        .innerJoin(countries, eq(applications.countryId, countries.id))
        .innerJoin(statuses, eq(applications.statusId, statuses.id))
        .innerJoin(documentTypes, eq(documents.documentTypeId, documentTypes.id))
        .leftJoin(passportMrzEvidence, eq(passportMrzEvidence.applicationId, applications.id))
        .where(eligibility).limit(1);
      // No names, passport numbers, storage keys or original filenames.
      return NextResponse.json({
        documents: rows.filter(r => r.bytes > 0 && r.bytes <= 2 * 1024 * 1024 &&
          ["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(r.mime))
          .map(({ id, mime }) => ({ id, mime })),
      }, { headers: NO_STORE });
    }

    const [row] = await db.select({
      doc: documents, agencyId: applications.agencyId,
    }).from(documents)
      .innerJoin(applications, eq(documents.applicationId, applications.id))
      .innerJoin(countries, eq(applications.countryId, countries.id))
      .innerJoin(statuses, eq(applications.statusId, statuses.id))
      .innerJoin(documentTypes, eq(documents.documentTypeId, documentTypes.id))
      .leftJoin(passportMrzEvidence, eq(passportMrzEvidence.applicationId, applications.id))
      .where(eligibility).limit(1);
    if (!row || row.doc.sizeBytes < 1 || row.doc.sizeBytes > 2 * 1024 * 1024)
      throw new AppError("NOT_FOUND", "Passport not found.");

    const stored = await storageProvider().get(row.doc.storageKey);
    assertStoredFileIntegrity({
      data: stored.data,
      expectedSizeBytes: row.doc.sizeBytes,
      expectedSha256: row.doc.sha256,
    });
    if (stored.mimeType !== row.doc.mimeType) throw new AppError("INVALID_DOCUMENT", "Storage metadata mismatch.");

    await db.transaction(async (tx) => {
      const verified = await currentOperationActor(tx, actor);
      if (pilot) {
        const [locked] = await tx.select({ id: applications.id }).from(applications)
          .where(eq(applications.id, pilot.applicationId)).limit(1).for("share");
        const [done] = await tx.select({ id: passportMrzEvidence.documentId }).from(passportMrzEvidence)
          .where(eq(passportMrzEvidence.applicationId, pilot.applicationId)).limit(1);
        if (!locked || done || !await pilotPassportInScope(tx, pilot, true))
          throw new AppError("NOT_FOUND", "Passport not found.");
      }
      await recordAudit({
        actor: verified, action: "VFS_CHINA_PASSPORT_OCR_READ",
        entity: "document", entityId: scopedDocumentId, agencyId: row.agencyId,
        metadata: { method: "signed-worker" },
      }, tx);
    });
    return new NextResponse(new Uint8Array(stored.data), {
      headers: { ...NO_STORE, "Content-Type": row.doc.mimeType, "Content-Length": String(stored.data.length) },
    });
  } catch (err) { return failed(err); }
}

const ocrResult = z.object({
  documentId: uuid,
  ocrText: z.string().min(10).max(80_000),
  extractorVersion: z.string().regex(/^[A-Za-z0-9._-]{2,60}$/),
}).strict();

export async function POST(request: Request) {
  try {
    if (!vfsOcrWorkerEnabled()) throw new AppError("NOT_ENABLED", "OCR worker is disabled.");
    if (browserContext(request)) return NextResponse.json({ code: "FORBIDDEN" }, { status: 403, headers: NO_STORE });
    const raw = await readRequestBodyLimited(request, 100_000);
    const pilot = await requireSignedVfsRequest(request, raw, "ocr");
    const scopedDocumentId = pilot?.documentId ?? requireOcrPilotDocumentId();
    const data = ocrResult.parse(JSON.parse(raw.toString("utf8")) as unknown);
    if (pilot?.mode === "one-certificate" || data.documentId.toLowerCase() !== scopedDocumentId)
      throw new AppError("NOT_FOUND", "Passport not available in this scope.");
    const actor = await vfsServiceActor();
    const outcome = await recordVerifiedPassportFromOcr({ ...data, actor, pilot });
    return NextResponse.json({ outcome }, { headers: NO_STORE });
  } catch (err) { return failed(err); }
}
