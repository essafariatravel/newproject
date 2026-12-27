import { requestReceipt } from "../../applications/new/request-receipt";
import { caseIdentity, findByPassport } from "../dossiers";
import { marketingPreferenceFor,saveMarketingPreference } from "@/lib/marketing-preferences-data";
import { marketingCopy } from "@/lib/marketing-preferences-copy";
import { transactionalEmailReadiness } from "@/lib/transactional-email";
import { z } from "zod";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { destroySession, requireAgencyUser, touchCurrentSession } from "@/lib/auth";
import { agencyFailure } from "@/lib/agency-failure";
import { AppError, MAX_UPLOAD_BYTES } from "@/lib/types";
import { acceptsSameOriginForm, privateNoStore } from "@/lib/versioned-form";
import { readRequestBodyLimited } from "@/lib/http-body";
import { personalProfileSecurity, revokeOtherAgencySessions } from "@/lib/agency-profile-security";
import { updateAgencyContact } from "@/lib/agency-contact-update";
import { clearAgencyLogo,setAgencyLogo,validateLogoUpload } from "@/lib/branding";
import { postCaseMessage } from "@/lib/case-messages";
import { requestApplicationCancellation } from "@/lib/application-cancellations";
import { createTopupRequest, topupReceipt } from "@/lib/topup";
import { travellerProfile } from "@/lib/traveller-hub";
import { vaultList,vaultTypes } from "@/lib/traveller-vault";
import { vaultEnabled } from "@/lib/traveller-hub-policy";
import { sendRequestedFile } from "../../applications/register-actions";
import { db } from "@/lib/db";
import { auditLogs, notifications } from "@/db/schema";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { updateShortcuts } from "../../panorama-actions";
import { AGENCY_PREF_COOKIE,cleanPrefs } from "@/lib/agency-preference-values";
import { activeVisaOptions } from "@/lib/queries";
import { UI_LOCALE_COOKIE, UI_LOCALES } from "@/lib/ui-locale-values";
import { experienceEnabled } from "../routing";
import { sessionScope } from "@/lib/agency-workspace-scope";
import { catalogueForWorkspace } from "../catalogue";
import { caseHistoryFor,readWorkspaceParts,workspaceParts,noticesFor,readWorkspace,soundCookie,canReadLedger,orderCookie } from "../workspace";
import { assertMember,type Member } from "../dossiers";

export const dynamic="force-dynamic";
export const runtime="nodejs";
const uuid=z.string().uuid();
const text=(form:FormData,key:string)=>String(form.get(key)??"");
const reply=(body:object,status=200)=>Response.json(body,{status,headers:privateNoStore});

async function fileOf(form:FormData) {
  const file=form.get("file");
  if(!(file instanceof File)||!file.size||file.size>MAX_UPLOAD_BYTES)throw new AppError("INVALID_FILE","Invalid file");
  return {name:file.name,size:file.size,type:file.type,data:Buffer.from(await file.arrayBuffer())};
}

async function preferences(user:Member,form:FormData) {
  const store=await cookies();
  const settings={httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax" as const,path:"/portal",maxAge:31536000};
  const preferred=cleanPrefs({...Object.fromEntries(form),favorites:form.getAll("favorites")});
  const ids=new Set((await activeVisaOptions()).map(v=>v.countryId));
  if(preferred.favorites.some(id=>!ids.has(id)))throw new AppError("VALIDATION","Unknown destination");
  store.set(AGENCY_PREF_COOKIE,JSON.stringify({...preferred,scope:user.id}),settings);
  store.set(orderCookie,user.id+"."+z.enum(["priority","recent","name"]).parse(form.get("sort")),settings);
  store.set(soundCookie,text(form,"sound")==="true"?user.id:"",settings);
}

async function operate(member:Member,form:FormData){
  const id=()=>uuid.parse(form.get("id"));
  const admin=()=>{if(member.role!=="AGENCY_ADMIN")throw new AppError("FORBIDDEN","Unavailable")};
  switch(text(form,"action")){
    case "channels":{
      const value=await marketingPreferenceFor(member);
      const lang=z.enum(UI_LOCALES).parse(form.get("lang"));
      const copy=marketingCopy[lang];
      const keys=["title","intro","email","frequency","none","daily","weekly","monthly","destinations","all",
        "consent","save","blocked","unknown","declined","consented","suppressed","saved"] as const;
      return {
        service:transactionalEmailReadiness().ready,
        copy:Object.fromEntries(keys.map(key=>[key,copy[key]])),
        canEdit:value.canEdit&&value.status!=="suppressed",status:value.status,
        frequency:value.frequency, pending:value.pending, destinations:value.destinations,
        options:value.options.filter(v=>v.iso).map(v=>({code:v.iso,
          label:(lang==="ar"?v.ar:lang==="fr"?v.fr:v.name)||v.name})),
      };
    }
    case "bulletin":{
      // Reuse the explicit consent and suppression rules of the agency profile.
      // This operation is unavailable on all hosted Previews.
      admin();
      await saveMarketingPreference(member,form);
      revalidatePath("/portal/profile/marketing");
      break;
    }
    case "requestReceipt":return {applicationId:await requestReceipt(uuid.parse(form.get("attempt")))};
    case "catalogue":return catalogueForWorkspace();
    case "history":return caseHistoryFor(member,id());
    case "parts":return readWorkspaceParts(member,z.array(z.enum(workspaceParts)).min(1).max(workspaceParts.length).parse(form.getAll("parts")));
    case "refresh":{
      // Open tabs from the previous version still expect a complete response.
      return readWorkspace(member,undefined,true);
    }
    case "activity":
      if(!await touchCurrentSession())throw new AppError("UNAUTHENTICATED","Inactive session");
      return {active:true};
    case "notifications":return {notices:await noticesFor(member)};
    case "seen":{
      // Only the visible rows selected by this user are affected, including undo.
      const requested=new Set(z.array(uuid).min(1).max(100).parse(form.getAll("ids")));
      const visible=(await noticesFor(member)).filter(n=>requested.has(n.id));
      if(visible.length!==requested.size)throw new AppError("NOT_FOUND","Unavailable");
      const read=z.enum(["true","false"]).parse(form.get("read"));
      await db.update(notifications).set({readAt:read==="true"?new Date():null}).where(and(
        eq(notifications.userId,member.id),or(isNull(notifications.agencyId),eq(notifications.agencyId,member.agencyId)),
        inArray(notifications.id,Array.from(requested))
      ));
      break;
    }
    case "send":{
      const body=new FormData();
      body.set("body",text(form,"body"));
      if(form.has("attempt"))body.set("attempt",uuid.parse(form.get("attempt")));
      const messageId=await postCaseMessage(member,id(),body);
      revalidatePath("/portal/communications");
      return {messageId};
    }
    case "replace":{
      const result=await sendRequestedFile(form);
      if(result!=="received")throw new AppError("UPLOAD_"+result.toUpperCase(),"Unavailable");
      break;
    }
    case "cancel":{
      await requestApplicationCancellation({actor:member,applicationId:id(),reason:text(form,"reason")});
      revalidatePath("/portal/applications");
      break;
    }
    case "topupReceipt":{
      admin();
      if(!canReadLedger(member))throw new AppError("FORBIDDEN","Unavailable");
      return {reference:await topupReceipt(member,uuid.parse(form.get("attempt")))};
    }
    case "topup":{
      admin();
      if(!canReadLedger(member))throw new AppError("FORBIDDEN","Unavailable");
      const amount=z.string().regex(/^\d{1,9}(?:\.\d{1,2})?$/).parse(form.get("amount"));
      const result=await createTopupRequest({
        actor:member,agencyId:member.agencyId,amount:Number(amount),note:text(form,"note").trim(),
        proof:await fileOf(form),idempotencyKey:uuid.parse(form.get("attempt")),
      });
      revalidatePath("/portal/wallet");
      revalidatePath("/admin/billing");
      return {reference:result.reference};
    }
    case "passportSearch":return findByPassport(member,text(form,"term"));
    case "caseIdentity":return caseIdentity(member,id());
    case "person": case "personSummary":{
      const profile=await travellerProfile(member,id());
      if(!profile||profile.anchor.merged_into)throw new AppError("NOT_FOUND","Unavailable");
      const p=profile.anchor;
      const [vault,types]=vaultEnabled()?await Promise.all([vaultList(member,p.id),vaultTypes(member)]):[[],[]];
      return {id:p.id,dob:p.dob,passport:text(form,"action")==="person"?p.passport:undefined,version:p.version,vault,types};
    }
    case "favorites":{
      const ids=z.array(uuid).max(4).parse(form.getAll("favorites"));
      if(!await updateShortcuts(ids))throw new AppError("VALIDATION","Invalid selection");
      break;
    }
    case "preferences":await preferences(member,form);break;
    case "language":{
      const lang=z.enum(UI_LOCALES).parse(form.get("lang"));
      (await cookies()).set(UI_LOCALE_COOKIE,lang,{path:"/",sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:31536000});
      break;
    }
    case "contact":admin();await updateAgencyContact(member,form);break;
    case "logo":{
      admin();
      const file=await fileOf(form);
      validateLogoUpload(file.name,file.type,file.size);
      await setAgencyLogo(member.agencyId,{mimeType:file.type,data:file.data},member);
      break;
    }
    case "removeLogo":admin();await clearAgencyLogo(member.agencyId,member);break;
    case "security":{
      // The most recent password change can predate the twelve visible events.
      const [{devices,events},[lastChange]]=await Promise.all([
        personalProfileSecurity(member),
        db.select({at:auditLogs.createdAt}).from(auditLogs).where(and(
          eq(auditLogs.agencyId,member.agencyId),eq(auditLogs.actorId,member.id),
          eq(auditLogs.entity,"user"),eq(auditLogs.entityId,member.id),eq(auditLogs.action,"PASSWORD_CHANGED")
        )).orderBy(desc(auditLogs.createdAt)).limit(1)
      ]);
      return {passwordChangedAt:lastChange?.at??null,devices:devices.map(d=>{
        const ua=d.userAgent??"";
        const browser=/Edg\//.test(ua)?"Edge":/Firefox\//.test(ua)?"Firefox":/Chrome\//.test(ua)?"Chrome":/Safari\//.test(ua)?"Safari":"Navigateur";
        const os=/Android/.test(ua)?"Android":/iPhone|iPad/.test(ua)?"iOS":/Windows/.test(ua)?"Windows":/Macintosh/.test(ua)?"macOS":/Linux/.test(ua)?"Linux":"";
        return {id:d.id===member.sessionId?null:d.id,label:[browser,os].filter(Boolean).join(" · "),at:d.lastActivityAt};
      }),events:events.map(e=>({action:e.action,at:e.createdAt}))};
    }
    case "revoke":await revokeOtherAgencySessions(member,text(form,"id"));break;
    case "logout":await destroySession();break;
    default:throw new AppError("VALIDATION","Unavailable");
  }
  return {ok:true};
}

// Session membership and same-origin checks happen before parsing files. A tab
// from an earlier login must never send its draft under a replacement session.
export async function POST(request:Request){
  if(!experienceEnabled()||!acceptsSameOriginForm(request))return reply({code:"UNAVAILABLE"},404);
  try{
    const member=await requireAgencyUser();
    assertMember(member);
    if(request.headers.get("x-panorama-scope")!==sessionScope(member))return reply({code:"SESSION_CHANGED"},409);
    if(!request.headers.get("content-type")?.startsWith("multipart/form-data;"))return reply({code:"VALIDATION"},415);
    const bytes=await readRequestBodyLimited(request,MAX_UPLOAD_BYTES+65536);
    const form=await new Request(request.url,{method:"POST",headers:request.headers,body:new Uint8Array(bytes)}).formData().catch(()=>{throw new AppError("VALIDATION","Malformed form")});
    return reply(await operate(member,form));
  }catch(e){
    const {code,status}=agencyFailure(e);
    return reply({code},status);
  }
}
