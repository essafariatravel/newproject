"use server";

/**
 * Document actions — upload (agency + staff), review (staff), delete (agency,
 * draft only), replacement & additional requests (staff).
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { isStaffUploader, staffUploadFromForm } from "@/lib/staff-uploads";
import { requirePermission } from "@/lib/rbac";
import { AppError, DOCUMENT_REVIEW_ROLES } from "@/lib/types";
import { deleteDocument, reviewDocument, uploadDocument, uploadResubmission } from "@/lib/documents";
import { requestAdditionalDocument, requestDocumentReplacement } from "@/lib/document-requests";
import { runAction, actionResultPath } from "@/lib/action-helpers";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";

const idSchema = z.string().uuid("Invalid identifier.");

function clientIp(headers: Headers): string | null {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

async function headersOf(): Promise<Headers> {
  const { headers } = await import("next/headers");
  return headers();
}

async function fileFrom(formData: FormData): Promise<{ name: string; type: string; size: number; data: Buffer }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new AppError("NO_FILE", "Select a file to upload.");
  }
  const buf = Buffer.from(await file.arrayBuffer());
  return { name: file.name, type: file.type || "application/octet-stream", size: file.size, data: buf };
}

export async function uploadDocumentAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = String(formData.get("back") ?? `/portal/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireUser();
    const file = isStaffUploader(user) && formData.has("uploadId") ? staffUploadFromForm(formData) : await fileFrom(formData);
    const checklistItemId = formData.get("checklistItemId");
    const documentTypeId = formData.get("documentTypeId");
    const applicantId = formData.get("applicantId");
    await uploadDocument({
      applicationId,
      actor: user,
      file,
      checklistItemId: checklistItemId ? idSchema.parse(checklistItemId) : null,
      documentTypeId: documentTypeId ? idSchema.parse(documentTypeId) : null,
      applicantId: applicantId ? idSchema.parse(applicantId) : null,
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath("/portal/applications");
    revalidatePath("/admin/documents");
    return contentT(await getUiLocale())("Document uploaded.");
  });
}

export async function uploadResubmissionAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const originalDocumentId = idSchema.parse(formData.get("originalDocumentId"));
  const back = String(formData.get("back") ?? `/portal/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireUser();
    const file = await fileFrom(formData);
    await uploadResubmission({
      applicationId,
      originalDocumentId,
      actor: user,
      file,
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath("/admin/documents");
    return "Document resubmitted for review.";
  });
}

export async function reviewDocumentAction(formData: FormData): Promise<void> {
  const documentId = idSchema.parse(formData.get("documentId"));
  const applicationId = formData.get("applicationId");
  const back = String(applicationId && applicationId !== "" ? `/admin/applications/${applicationId}` : "/admin/documents");
  await runAction(back, async () => {
    const user = await requireUser();
    if (!DOCUMENT_REVIEW_ROLES.includes(user.role)) {
      throw new AppError("FORBIDDEN", "Only ESSAFARIA staff can review documents.");
    }
    const data = z
      .object({
        status: z.enum(["UNDER_REVIEW", "ACCEPTED", "REJECTED", "RESUBMISSION_REQUIRED"]),
        reviewNotes: z.string().trim().max(1000).optional(),
        rejectionReason: z.string().trim().max(1000).optional(),
      })
      .parse({
        status: formData.get("status"),
        reviewNotes: formData.get("reviewNotes") || undefined,
        rejectionReason: formData.get("rejectionReason") || undefined,
      });
    await reviewDocument({
      documentId,
      actor: user,
      status: data.status,
      reviewNotes: data.reviewNotes ?? null,
      rejectionReason: data.rejectionReason ?? null,
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath("/admin/documents");
    return "Document review saved.";
  });
}

export async function deleteDocumentAction(formData: FormData): Promise<void> {
  const documentId = idSchema.parse(formData.get("documentId"));
  const applicationId = formData.get("applicationId");
  const back = String(applicationId && applicationId !== "" ? `/portal/applications/${applicationId}` : "/portal/documents");
  await runAction(back, async () => {
    const user = await requireUser();
    requirePermission(user, "documents.upload.own");
    await deleteDocument(documentId, user, clientIp(await headersOf()));
    revalidatePath(back);
    revalidatePath("/portal/documents");
    return "Document removed.";
  });
}

export async function requestReplacementAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const checklistItemId = idSchema.parse(formData.get("checklistItemId"));
  const back = String(formData.get("back") ?? `/admin/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireUser();
    requirePermission(user, "documents.review");
    const reason = z.string().trim().min(5, "Reason required (min 5 chars).").max(1000).parse(formData.get("reason"));
    await requestDocumentReplacement({
      requireUnrequested:true,
      applicationId,
      checklistItemId,
      reason,
      actor: user,
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath(`/portal/applications/${applicationId}`);
    return "Replacement requested — agency notified.";
  });
}

export async function requestAdditionalDocumentAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const documentTypeId = idSchema.parse(formData.get("documentTypeId"));
  const back = String(formData.get("back") ?? `/admin/applications/${applicationId}`);
  await runAction(back, async () => {
    const user = await requireUser();
    requirePermission(user, "documents.review");
    const reason = z.string().trim().min(5, "Reason required (min 5 chars).").max(1000).parse(formData.get("reason"));
    await requestAdditionalDocument({
      applicationId,
      documentTypeId,
      reason,
      actor: user,
      ipAddress: clientIp(await headersOf()),
    });
    revalidatePath(back);
    revalidatePath(`/portal/applications/${applicationId}`);
    return "Additional document requested — agency notified.";
  });
}

/** Inline workspace action: same existing audited services, with a locked revision check.
 * A failed/ambiguous reply never advances the viewer. No user-selected redirect URL. */
export async function workspaceDocumentAction(formData: FormData): Promise<{ok:boolean}> {
  const result = await actionResultPath("/admin/documents", async () => {
    const user = await requireUser();
    if (user.agencyId || !DOCUMENT_REVIEW_ROLES.includes(user.role)) throw new AppError("FORBIDDEN","Only ESSAFARIA staff can review documents.");
    requirePermission(user,"documents.review");
    requirePermission(user,"applications.review");
    const data=z.object({
      applicationId:idSchema,checklistItemId:idSchema,documentId:idSchema,
      version:z.coerce.number().int().positive(),updatedAt:z.string().refine(v=>{try{return new Date(v).toISOString()===v}catch{return false}}),
      operation:z.enum(["accept","replacement"]),reason:z.string().trim().max(1000),
    }).parse(Object.fromEntries(formData));
    const workspaceExpected={applicationId:data.applicationId,checklistItemId:data.checklistItemId,documentId:data.documentId,version:data.version,updatedAt:data.updatedAt};
    const ipAddress=clientIp(await headersOf());
    if(data.operation==="accept") await reviewDocument({documentId:data.documentId,actor:user,status:"ACCEPTED",workspaceExpected,ipAddress});
    else {
      if(data.reason.length<5)throw new AppError("VALIDATION","Reason required (min 5 chars).");
      await requestDocumentReplacement({applicationId:data.applicationId,checklistItemId:data.checklistItemId,reason:data.reason,actor:user,workspaceExpected,ipAddress});
    }
    revalidatePath("/admin/applications/"+data.applicationId);
    revalidatePath("/admin/documents");
    revalidatePath("/portal/applications/"+data.applicationId);
    return "Document review saved.";
  });
  return {ok:new URL(result,"https://essafaria.invalid").searchParams.has("ok")};
}
