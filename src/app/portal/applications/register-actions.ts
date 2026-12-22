"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAgencyUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { documents,documentRequests } from "@/db/schema";
import { AppError, MAX_UPLOAD_BYTES } from "@/lib/types";
import { getUiLocale } from "@/lib/ui-i18n";
import { assertApplicationAccess,uploadDocument } from "@/lib/documents";
import { sha256Hex } from "@/lib/file-integrity";
import { registerData,type Criteria } from "./register-data";

const field=z.string().max(160).optional();
const criteria=z.object({q:field,from:field,to:field,sort:field,queue:field,per:field,page:field,country:field,focus:field,documents:field,missing:field,status:field,work:field});
export async function filterRegister(input:Criteria){
  const actor=await requireAgencyUser();
  return registerData(actor,await getUiLocale(),criteria.parse(input));
}

// A retry is bound to the same agency, user, request and file. A closed or
// superseded request never authorizes another upload of the same document type.
export async function sendRequestedFile(form:FormData){
  const actor=await requireAgencyUser();
  requirePermission(actor,"documents.upload.own");
  const applicationId=z.string().uuid().parse(form.get("applicationId"));
  const requestId=z.string().uuid().parse(form.get("requestId"));
  const file=form.get("file");
  if(!(file instanceof File)||file.size===0||file.size>MAX_UPLOAD_BYTES)return "invalid";
  const access=await assertApplicationAccess(applicationId,actor);
  const [record]=await db.select({request:documentRequests,hash:documents.sha256})
    .from(documentRequests).leftJoin(documents,and(eq(documents.id,documentRequests.fulfilledDocumentId),eq(documents.applicationId,applicationId)))
    .where(and(eq(documentRequests.id,requestId),eq(documentRequests.applicationId,applicationId))).limit(1);
  if(!record)return "closed";
  const data=Buffer.from(await file.arrayBuffer()),r=record.request;
  if(r.status==="FULFILLED"&&r.fulfilledBy===actor.id&&record.hash===sha256Hex(data))return "received";
  if(r.status!=="OPEN"||access.isDraft||access.isTerminal)return "closed";
  try{
    await uploadDocument({actor,applicationId,checklistItemId:r.checklistItemId,documentTypeId:r.documentTypeId,expectedRequestId:r.id,
      ipAddress:(await headers()).get("x-forwarded-for")?.split(",")[0]?.trim()??null,
      file:{name:file.name,type:file.type,size:file.size,data}});
    return "received";
  }catch(error){
    if(error instanceof AppError){
      if(["UPLOAD_NOT_ALLOWED","NOT_FOUND","FORBIDDEN","DECISION_REQUIRED"].includes(error.code))return "closed";
      if(/FILE|FORMAT|TYPE|INVALID|VALIDATION|MIME|UNSAFE/.test(error.code))return "invalid";
    }
    return "interrupted";
  }
}
