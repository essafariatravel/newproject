"use server";

import { and, desc, eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAgencyUser } from "@/lib/auth";
import { hasPermission, requirePermission } from "@/lib/rbac";
import { documents,documentRequests,walletTransactions } from "@/db/schema";
import { AppError, MAX_UPLOAD_BYTES } from "@/lib/types";
import { getUiLocale,localizedDocStatus,localizedStatusName } from "@/lib/ui-i18n";
import { assertApplicationAccess,uploadDocument,listDocumentsForApplication } from "@/lib/documents";
import { sha256Hex } from "@/lib/file-integrity";
import { registerData,type Criteria } from "./register-data";

import { getDecisionDocuments,getStatusHistory } from "@/lib/applications";
import { getEmbassyApplicability,getApplicationDetail,listCommunications } from "@/lib/queries";
import { readAgencyVfsChinaReference } from "@/lib/vfs-china-bindings";
import { bytes,formatAmount } from "@/lib/format";
import { previewExceedsLimit } from "@/lib/document-preview-limits";
import { agencyDocumentName } from "../agency-document-name";
import { buildProgress } from "@/lib/progress";
import { caseDateTime } from "./case-workspace";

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

// Lazy reads keep the register small. Every opening checks fresh membership,
// ownership and the permission of the corresponding full page.
export async function readRegisterSection(applicationId:string,section:string){
  const actor=await requireAgencyUser();
  const id=z.string().uuid().parse(applicationId);
  const name=z.enum(["activity","documents","finance","messages"]).parse(section);
  const detail=await getApplicationDetail(id,actor);
  if(!actor.agencyId||!detail||detail.app.agencyId!==actor.agencyId)throw new Error("Unavailable");
  const locale=await getUiLocale();
  async function attachments(){
    requirePermission(actor,"documents.view.all");
    const docs=await listDocumentsForApplication(id);
    // Official decisions have a separate availability check and viewer.
    const files=docs.filter(r=>r.doc.applicationId===id&&!r.documentTypeCode.startsWith("DECISION_"))
      .map(({doc,documentTypeCode,documentTypeName})=>({
        id:doc.id,name:doc.originalFilename,mime:doc.mimeType,label:agencyDocumentName(documentTypeCode,documentTypeName,locale),
        version:doc.version,scope:id,family:doc.checklistItemId??undefined,large:previewExceedsLimit(doc.sizeBytes),
        status:localizedDocStatus(doc.status,locale,doc.status),state:doc.status,
        date:caseDateTime(doc.createdAt,locale),size:bytes(doc.sizeBytes)
      }));
    return {kind:"documents",files} as const;
  }
  if(name==="activity"){
    const app=detail.app;
    const decision=["APPROVED","REJECTED","COMPLETED","REFUSED"].includes(detail.statusCode);
    const terminal=detail.isTerminal||decision||detail.statusCode==="CANCELLED";
    const [history,vfs,rule,files,attached]=await Promise.all([
      getStatusHistory(id),
      detail.countryIso2 === "CN" ? readAgencyVfsChinaReference(id, actor).catch(() => null) : null,
      getEmbassyApplicability(app.visaTypeId,app.visaRuleSnapshot),
      decision&&hasPermission(actor,"documents.view.all")?getDecisionDocuments(id):[],
      hasPermission(actor,"documents.view.all")?attachments().catch(()=>null):null
    ]);
    const steps=rule===null?[]:buildProgress({
      statusCode:detail.statusCode,embassyApplicability:rule,
      history:history.map(h=>({toStatusCode:h.toStatus.code,createdAt:h.history.createdAt}))
    }).filter(step=>!terminal||step.key==="submitted"||step.at!==null||(decision&&step.key==="decision"))
      .map(step=>({key:step.key,state:decision&&step.key==="decision"?"done":step.state}));
    const ready=detail.statusCode==="APPROVED"&&files.some(f=>f.typeCode==="DECISION_VISA_APPROVAL");
    const events=history.map(({history:h,toStatus:s})=>({
      id:h.id,title:localizedStatusName(s.code,s.name,locale),at:caseDateTime(h.createdAt,locale),
      time:new Date(h.createdAt).getTime()
    })).sort((a,b)=>b.time-a.time);
    return {kind:"activity",vfs,events,steps,ready,status:detail.statusCode,attached} as const;
  }
  if(name==="documents")return attachments();
  if(name==="finance"){
    requirePermission(actor,"wallet.view.own");
    requirePermission(actor,"transactions.view.own");
    const w=walletTransactions;
    const rows=await db.select({id:w.id,reference:w.reference,at:w.createdAt,before:w.balanceBefore,after:w.balanceAfter,
       change:sql<string>`(${w.balanceAfter}-${w.balanceBefore})::text`,
       net:sql<string>`(sum(${w.balanceBefore}-${w.balanceAfter}) over ())::text`})
      .from(w).where(and(eq(w.agencyId,actor.agencyId),eq(w.applicationId,id))).orderBy(desc(w.createdAt),desc(w.id));
    const money=(value:string|number)=>formatAmount(value,"DZD",locale);
    const entries=rows.map(r=>({id:r.id,reference:r.reference,at:caseDateTime(r.at,locale),
      before:money(r.before),after:money(r.after),amount:money(r.change),credit:Number(r.change)>0}));
    return {kind:"finance",entries,net:rows[0]?money(rows[0].net):null} as const;
  }
  const messages=(await listCommunications(id,actor))
    .filter(r=>r.message.visibility==="AGENCY"&&r.message.applicationId===id)
    .slice(-5).map(({message,authorRole})=>({id:message.id,at:caseDateTime(message.createdAt,locale),
        body:message.body,staff:authorRole==="ESSAFARIA_TEAM"}));
  return {kind:"messages",messages,userId:actor.id,canPost:hasPermission(actor,"communications.post.agency")} as const;
}
