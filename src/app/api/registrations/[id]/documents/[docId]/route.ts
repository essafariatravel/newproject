import { previewExceedsLimit } from "@/lib/document-preview-limits";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getRegistrationDocument } from "@/lib/registrations";
import { storageProvider } from "@/lib/storage";
import { AppError } from "@/lib/types";
import { recordAuditStrict } from "@/lib/audit";
import { db } from "@/lib/db";
import { currentOperationActor } from "@/lib/operation-identity";
import { downloadContentDisposition } from "@/lib/download-content-disposition";
import { assertStoredFileIntegrity } from "@/lib/file-integrity";

export const dynamic = "force-dynamic";

/**
 * Staff-only download of an agency-registration document (private storage).
 * Never exposed publicly; every download is audited.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; docId: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.mustChangePassword) {
    return NextResponse.json({ error: "You must set a new password before continuing.", code: "PASSWORD_CHANGE_REQUIRED" }, { status: 403 });
  }
  if (!hasPermission(user, "registrations.view")) {
    // Do not leak existence of the record.
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const { id, docId } = await params;
  try {
    const doc = await getRegistrationDocument(id, docId);
    if (!doc) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    if (_request.headers.get("X-Document-Intent") === "preview" && previewExceedsLimit(doc.sizeBytes)) {
      return NextResponse.json({error:"PREVIEW_TOO_LARGE"}, {status:413,headers:{"Cache-Control":"private, no-store"}});
    }
    const { data } = await storageProvider().get(doc.storageKey);
    assertStoredFileIntegrity({ data, expectedSizeBytes: doc.sizeBytes, expectedSha256: doc.sha256 });
    await db.transaction(async tx => {
      const actor = await currentOperationActor(tx, user);
      await recordAuditStrict({
        actor,
        action: "REGISTRATION_DOCUMENT_DOWNLOADED",
        entity: "agency_registration_document",
        entityId: doc.id,
        metadata: { registrationId: id, evidenceIntegrity: "VERIFIED", accessIntent: _request.headers.get("X-Document-Intent")==="preview" ? "PREVIEW" : "DOWNLOAD" },
      }, tx);
    });
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Length": String(data.length),
        "Content-Disposition": downloadContentDisposition(doc.originalFilename),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof AppError) {
      if (err.code === "AUDIT_FAILED") return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 });
      if (err.code === "UNAUTHENTICATED") return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
      return NextResponse.json({ error: "Not found." }, { status: err.code === "NOT_FOUND" ? 404 : 400 });
    }
    console.error("registration-document-download-failed");
    return NextResponse.json({ error: "Download failed." }, { status: 500 });
  }
}
