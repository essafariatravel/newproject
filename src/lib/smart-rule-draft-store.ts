import {missingMinorComplements,minorReminderCopy} from "@/lib/smart-rule-reminder-policy";
import {sessionPolicy} from "@/lib/identity-policy";
import {draftSubjectFingerprint,hasDraftSubject,canReconfirmDraftSubject,validChargeFee} from "@/lib/smart-rule-file-subject";
import {canAccessGroups} from "@/lib/group-access";
import {waiverAllowed,type RuleWaiver} from "@/lib/smart-rule-waiver-policy";
import {familySlotReusable} from "@/lib/smart-rule-family-policy";
import {recordAuditPg} from "@/lib/audit";
import {commitVerifiedSmartDraft,type SmartReceipt} from "@/lib/smart-rule-atomic-commit";
import {smartAgencyAllowed,smartSubmissionEnabled} from "@/lib/smart-rule-draft-policy";
import {validateSubmissionRoster} from "@/lib/smart-rule-submission-policy";
import {verifyDraftSubmission,type RegistryEntry,type StoredDraftFile} from "@/lib/smart-rule-submission-verification";
import {randomUUID} from "node:crypto";
import type {PoolClient} from "pg";
import {pool} from "@/lib/db";
import {qualifiedTable as qt} from "@/lib/database-schema";
import {currentOperationActorPg} from "@/lib/operation-identity";
import {AppError,isAgencyRole,MAX_UPLOAD_BYTES,type AuthUser} from "@/lib/types";
import {hasPermission} from "@/lib/rbac";
import {bookingCatalogueFingerprint} from "@/lib/booking-catalogue-fingerprint";
import {validateDocumentFormat} from "@/lib/upload-validation";
import {fileNameProblem} from "@/lib/filename";
import {sha256Hex} from "@/lib/file-integrity";
import {CHINA_FIRST_VISA_CODE,CHINA_MINOR_POLICY} from "@/lib/china-minor-policy";
import {planRuleDraft,type RuleDraft,type DocumentSelection} from "@/lib/application-rule-draft";
import {SMART_DRAFT_LIMITS,smartDraftsEnabled,validateDraftFacts,draftBudget,draftMimeAllowed,sameDraftFacts,pinnedPolicyAvailable,mayReconfirmSelection,type DraftFacts} from "@/lib/smart-rule-draft-policy";
type DraftRow={id:string;agency_id:string;visa_type_id:string;policy_version:string;catalogue_fingerprint:string;created_on:string;revision:number;expires_at:Date};
type MemberRow={id:string;revision:number;facts:DraftFacts};
type FileRow={subject_fingerprint:string;member_id:string;code:string;slot:number;member_revision:number;owner:DocumentSelection["owner"];guardian:DocumentSelection["guardian"]|null;filename:string;mime:string;bytes:number;sha256:string};
const forbidden=()=>new AppError("FORBIDDEN","Draft unavailable.");
const conflict=()=>new AppError("RULE_DRAFT_CONFLICT","Draft changed. Reload before editing.");
function assertPermission(actor:AuthUser){
 if(!actor.agencyId||!isAgencyRole(actor.role)||actor.mustChangePassword||actor.mfaPending||!actor.sessionId||!Number.isSafeInteger(actor.credentialVersion)||!hasPermission(actor,"applications.create")||!hasPermission(actor,"documents.upload.own"))throw forbidden();
}
async function transaction<T>(actor:AuthUser,fn:(c:PoolClient,a:AuthUser)=>Promise<T>):Promise<T>{
 if(!smartAgencyAllowed(actor))throw forbidden();assertPermission(actor);
 const c=await pool.connect();
 try{
  await c.query("begin");
  const a=await currentOperationActorPg(c,actor,"read");assertPermission(a);if(!smartAgencyAllowed(a))throw forbidden();
  const session=await c.query(`select 1 from ${qt("sessions")} where id=$1 and user_id=$2 and credential_version=$3 and expires_at>now() and last_activity_at>now()-$4::int*interval '1 millisecond' for share`,[a.sessionId,a.id,a.credentialVersion,sessionPolicy(a.agencyId).idleMs]);
  if(!session.rowCount)throw new AppError("UNAUTHENTICATED","Please sign in again.");
  const tables=await c.query<{ready:boolean}>("select to_regclass($1) is not null and to_regclass($2) is not null and to_regclass($3) is not null and to_regclass($4) is not null as ready",[qt("smart_rule_drafts"),qt("smart_rule_members"),qt("smart_rule_files"),qt("smart_rule_waivers")]);
  if(!tables.rows[0]?.ready)throw new AppError("RULE_DRAFT_UNAVAILABLE","Draft storage is not enabled.");
  const result=await fn(c,a);await c.query("commit");return result;
 }catch(e){await c.query("rollback").catch(()=>{});throw e}finally{c.release()}
}
async function catalogue(c:PoolClient,id:string){
 const v=(await c.query<{id:string;fee:string;minDays:number;maxDays:number;countryId:string;countryName:string;categoryName:string;visaName:string;code:string}>(`select v.id,v.fee,v.code,v.name as "visaName",country.id as "countryId",country.name as "countryName",cat.name as "categoryName",v.processing_min_days as "minDays",v.processing_max_days as "maxDays" from ${qt("visa_types")} v join ${qt("countries")} country on country.id=v.country_id join ${qt("visa_categories")} cat on cat.id=v.category_id where v.id=$1 and v.code=$2 and v.active and country.active and cat.active and v.currency='DZD' for share of v,country,cat`,[id,CHINA_FIRST_VISA_CODE])).rows[0];
 if(!v||!validChargeFee(v.fee))throw new AppError("VISA_TYPE_INVALID","Programme unavailable.");
 const requirements=(await c.query<{documentTypeId:string;name:string;nameFr:string|null;nameAr:string|null;code:string;required:boolean;sortOrder:number;notes:string|null}>(`select d.id as "documentTypeId",d.name,d.name_fr as "nameFr",d.name_ar as "nameAr",d.code,r.required,r.sort_order as "sortOrder",r.notes from ${qt("visa_requirements")} r join ${qt("document_types")} d on d.id=r.document_type_id where r.visa_type_id=$1 and r.active and d.active order by r.sort_order,d.id for share of r,d`,[id])).rows;
 const inaccessible=await c.query(`select 1 from ${qt("visa_requirements")} r join ${qt("document_types")} d on d.id=r.document_type_id where r.visa_type_id=$1 and r.active and d.active and r.required and not d.agency_uploadable limit 1`,[id]);
 if(inaccessible.rowCount)throw new AppError("RULE_DRAFT_REVIEW","Required catalogue document is not agency-uploadable.");
 return {v,requirements,fingerprint:bookingCatalogueFingerprint(v,requirements)};
}
async function owned(c:PoolClient,a:AuthUser,id:string,revision?:number){
 const row=(await c.query<DraftRow>(`select id,agency_id,visa_type_id,policy_version,catalogue_fingerprint,created_on::text,revision,expires_at from ${qt("smart_rule_drafts")} where id=$1 and agency_id=$2 and created_by=$3 and expires_at>now() for update`,[id,a.agencyId,a.id])).rows[0];
 if(!row)throw forbidden();if(revision!==undefined&&revision!==row.revision)throw conflict();return row;
}
async function readPlan(c:PoolClient,row:DraftRow){
 const cat=await catalogue(c,row.visa_type_id);
 const members=(await c.query<MemberRow>(`select id,revision,facts from ${qt("smart_rule_members")} where draft_id=$1 order by position`,[row.id])).rows;
 const files=(await c.query<FileRow>(`select subject_fingerprint,member_id,code,slot,member_revision,owner,guardian,filename,mime,bytes,sha256 from ${qt("smart_rule_files")} where draft_id=$1 order by member_id,code,slot`,[row.id])).rows;
 const draft:RuleDraft={id:row.id,agencyId:row.agency_id,createdOn:row.created_on,productCode:CHINA_FIRST_VISA_CODE,revision:row.revision,members:members.map(m=>({id:m.id,revision:m.revision,facts:validateDraftFacts(m.facts,row.created_on)}))};
 const waivers=(await c.query<RuleWaiver>(`select id,member_id as "memberId",code,member_revision as "memberRevision" from ${qt("smart_rule_waivers")} where draft_id=$1 and revoked_at is null`,[row.id])).rows;
 const plan=planRuleDraft(draft,cat.requirements,files.filter(f=>{const m=draft.members.find(m=>m.id===f.member_id);return m&&canReconfirmDraftSubject(f.subject_fingerprint,m.facts as DraftFacts)}).map(f=>({memberId:f.member_id,code:f.code,owner:f.owner,guardian:f.guardian??undefined,identityRevision:f.member_revision})),waivers);
 const needsReview=row.catalogue_fingerprint!==cat.fingerprint||!pinnedPolicyAvailable(row.policy_version);
 const safeFiles=files.map(({subject_fingerprint,...f})=>({...f,subjectMatches:canReconfirmDraftSubject(subject_fingerprint,(draft.members.find(m=>m.id===f.member_id)?.facts??{}) as DraftFacts)}));
 const balance=(await c.query<{balance:string}>(`select balance::text from ${qt("agencies")} where id=$1`,[row.agency_id])).rows[0]?.balance??"0";
 return {draft,files:safeFiles,waivers,plan:{...plan,ready:plan.ready&&!needsReview},needsReview,expiresAt:row.expires_at,requirements:cat.requirements,fee:cat.v.fee,walletBalance:balance,hasMinor:plan.members.some(m=>m.resolution.minor===true),identityReady:Boolean(validateSubmissionRoster(draft.members)),submissionEnabled:smartSubmissionEnabled()};
}
export async function createSmartDraft(actor:AuthUser,visaTypeId:string,initialMembers:DraftFacts[]=[{}]){return transaction(actor,async(c,a)=>{
 await c.query("select pg_advisory_xact_lock(hashtext($1))",["smart-drafts:"+a.agencyId+":"+a.id]);
 await c.query(`delete from ${qt("smart_rule_drafts")} where agency_id=$1 and created_by=$2 and expires_at<=now()`,[a.agencyId,a.id]);
 const count=(await c.query<{n:number}>(`select count(*)::int n from ${qt("smart_rule_drafts")} where agency_id=$1 and created_by=$2`,[a.agencyId,a.id])).rows[0]?.n??0;
 if(count>=SMART_DRAFT_LIMITS.activePerOwner)throw new AppError("RULE_DRAFT_LIMIT","Too many active drafts.");
 if(!initialMembers.length||initialMembers.length>SMART_DRAFT_LIMITS.members||(initialMembers.length>1&&!canAccessGroups(a)))throw forbidden();
 const cat=await catalogue(c,visaTypeId),id=randomUUID();
 await c.query(`insert into ${qt("smart_rule_drafts")}(id,agency_id,created_by,visa_type_id,policy_version,catalogue_fingerprint) values($1,$2,$3,$4,$5,$6)`,[id,a.agencyId,a.id,visaTypeId,CHINA_MINOR_POLICY.version,cat.fingerprint]);
 const created=await owned(c,a,id);for(const [position,initial] of initialMembers.entries()){let facts;try{facts=validateDraftFacts(initial,created.created_on)}catch{throw new AppError("VALIDATION","Invalid traveller information.")}await c.query(`insert into ${qt("smart_rule_members")}(draft_id,position,facts) values($1,$2,$3::jsonb)`,[id,position,JSON.stringify(facts)]);}
 return readPlan(c,await owned(c,a,id));
})}
export async function listSmartDrafts(actor:AuthUser){return transaction(actor,async(c,a)=>{
 // Expired records belonging only to this authenticated author. The cascade
 // removes draft bytes and draft waivers; never touches submitted applications.
 await c.query(`delete from ${qt("smart_rule_drafts")} where id in (select id from ${qt("smart_rule_drafts")} where agency_id=$1 and created_by=$2 and expires_at<=now() order by expires_at limit 5 for update skip locked)`,[a.agencyId,a.id]);
 return (await c.query<{id:string;createdOn:string;revision:number;expiresAt:Date;updatedAt:Date}>(`select id,created_on::text "createdOn",revision,expires_at "expiresAt",updated_at "updatedAt" from ${qt("smart_rule_drafts")} where agency_id=$1 and created_by=$2 and expires_at>now() order by updated_at desc limit $3`,[a.agencyId,a.id,SMART_DRAFT_LIMITS.activePerOwner])).rows
})}
export async function getSmartDraft(actor:AuthUser,id:string,locale:"fr"|"en"|"ar"="fr"){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,id),p=await readPlan(c,row),count=missingMinorComplements(p.plan,p.needsReview);
 if(count>0){
  // One notification per draft per Algeria civil day, only after 24 hours.
  // Triggered by resume, not by a background scheduler. No external email/push.
  const claimed=await c.query(`update ${qt("smart_rule_drafts")} set last_reminder_on=(now() AT TIME ZONE 'Africa/Algiers')::date where id=$1 and agency_id=$2 and created_by=$3 and created_at<=now()-interval '24 hours' and (last_reminder_on is null or last_reminder_on<(now() AT TIME ZONE 'Africa/Algiers')::date) returning id`,[id,a.agencyId,a.id]);
  if(claimed.rowCount===1){
   const message=minorReminderCopy(locale,count);
   await c.query(`insert into ${qt("notifications")}(user_id,agency_id,type,title,body,link) values($1,$2,'DOCUMENTS_REQUIRED',$3,$4,'/portal/applications/smart-drafts')`,[a.id,a.agencyId,message.title,message.body]);
  }
 }
 return p;
})}
async function changed(c:PoolClient,row:DraftRow){await c.query(`update ${qt("smart_rule_drafts")} set revision=revision+1,updated_at=now() where id=$1`,[row.id]);return {...row,revision:row.revision+1}}
export async function editSmartMember(actor:AuthUser,id:string,revision:number,memberId:string,input:unknown){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,id,revision);
 const member=(await c.query<MemberRow>(`select id,revision,facts from ${qt("smart_rule_members")} where draft_id=$1 and id=$2`,[id,memberId])).rows[0];if(!member)throw forbidden();
 let facts:DraftFacts;try{facts=validateDraftFacts(input,row.created_on)}catch{throw new AppError("VALIDATION","Invalid traveller information.")}
 if(sameDraftFacts(member.facts,facts))return readPlan(c,row);
 await c.query(`update ${qt("smart_rule_members")} set facts=$3::jsonb,revision=revision+1 where draft_id=$1 and id=$2`,[id,memberId,JSON.stringify(facts)]);
 return readPlan(c,await changed(c,row));
})}
export async function addSmartMember(actor:AuthUser,id:string,revision:number){return transaction(actor,async(c,a)=>{
 if(!canAccessGroups(a))throw forbidden();
 const row=await owned(c,a,id,revision);
 const rows=(await c.query<{position:number}>(`select position from ${qt("smart_rule_members")} where draft_id=$1`,[id])).rows;
 const position=Array.from({length:SMART_DRAFT_LIMITS.members},(_,i)=>i).find(i=>!rows.some(r=>r.position===i));
 if(position===undefined)throw new AppError("RULE_DRAFT_LIMIT","Too many travellers.");
 await c.query(`insert into ${qt("smart_rule_members")}(draft_id,position) values($1,$2)`,[id,position]);
 return readPlan(c,await changed(c,row));
})}
export async function removeSmartMember(actor:AuthUser,id:string,revision:number,memberId:string){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,id,revision);
 const n=(await c.query<{n:number}>(`select count(*)::int n from ${qt("smart_rule_members")} where draft_id=$1`,[id])).rows[0]?.n??0;
 if(n<=1)throw new AppError("VALIDATION","At least one traveller is required.");
 const deleted=await c.query(`delete from ${qt("smart_rule_members")} where draft_id=$1 and id=$2`,[id,memberId]);if(!deleted.rowCount)throw forbidden();
 return readPlan(c,await changed(c,row));
})}
function assertPlanCurrent(p:Awaited<ReturnType<typeof readPlan>>){if(p.needsReview||p.plan.blockers.length)throw new AppError("RULE_DRAFT_REVIEW","Review the catalogue before continuing.")}
export async function uploadSmartFile(actor:AuthUser,input:{id:string;revision:number;memberId:string;code:string;slot:number;file:{name:string;type:string;data:Buffer}}){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,input.id,input.revision),p=await readPlan(c,row);assertPlanCurrent(p);
 const m=p.draft.members.find(x=>x.id===input.memberId),r=p.plan.members.find(x=>x.id===input.memberId)?.resolution.requirements.find(x=>x.code===input.code);
 if(!m||!r||!Number.isSafeInteger(input.slot)||input.slot<0||input.slot>=SMART_DRAFT_LIMITS.perSlot)throw forbidden();
 if(!hasDraftSubject(m.facts as DraftFacts))throw new AppError("VALIDATION","Complete traveller identity first.");
 if(r.owner==="guardian"&&!m.facts.guardian)throw new AppError("VALIDATION","Choose the guardian first.");
 const f=input.file;if(f.data.length<1||f.data.length>MAX_UPLOAD_BYTES)throw new AppError("FILE_TOO_LARGE","Maximum 2 MB per file.");
 if(fileNameProblem(f.name)||!draftMimeAllowed(r,f.type))throw new AppError("UNSUPPORTED_TYPE","Unsupported document format.");
 validateDocumentFormat(f);
 const sha=sha256Hex(f.data);
 const prior=p.files.find(x=>x.member_id===m.id&&x.code===r.code&&x.slot===input.slot);
 // Do not infer a family relationship from identical bytes. Explicit reuse is a separate feature.
 if(p.files.some(x=>x.sha256===sha&&(x.member_id!==m.id||x.code!==r.code||x.slot!==input.slot)))throw new AppError("VALIDATION","Duplicate document requires review.");
 if(!draftBudget(p.files.length+(prior?0:1),p.files.reduce((n,x)=>n+x.bytes,0)-(prior?.bytes??0)+f.data.length))throw new AppError("RULE_DRAFT_LIMIT","Draft document limit exceeded.");
 await c.query(`insert into ${qt("smart_rule_files")}(draft_id,member_id,code,slot,member_revision,owner,guardian,filename,mime,bytes,sha256,data,subject_fingerprint) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict(draft_id,member_id,code,slot) do update set member_revision=excluded.member_revision,owner=excluded.owner,guardian=excluded.guardian,filename=excluded.filename,mime=excluded.mime,bytes=excluded.bytes,sha256=excluded.sha256,data=excluded.data,subject_fingerprint=excluded.subject_fingerprint,created_at=now()`,[row.id,m.id,r.code,input.slot,m.revision,r.owner,r.owner==="guardian"?m.facts.guardian:null,f.name,f.type,f.data.length,sha,f.data,draftSubjectFingerprint(m.facts as DraftFacts)]);
 return readPlan(c,await changed(c,row));
})}
export async function reconfirmSmartFile(actor:AuthUser,id:string,revision:number,memberId:string,code:string,slot:number){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,id,revision),p=await readPlan(c,row);assertPlanCurrent(p);
 const m=p.draft.members.find(x=>x.id===memberId),r=p.plan.members.find(x=>x.id===memberId)?.resolution.requirements.find(x=>x.code===code),f=p.files.find(x=>x.member_id===memberId&&x.code===code&&x.slot===slot);
 if(!m||!r||!f||!f.subjectMatches||!mayReconfirmSelection(f,r,m.facts))throw forbidden();
 await c.query(`update ${qt("smart_rule_files")} set member_revision=$5 where draft_id=$1 and member_id=$2 and code=$3 and slot=$4`,[id,memberId,code,slot,m.revision]);
 return readPlan(c,await changed(c,row));
})}
export async function deleteSmartFile(actor:AuthUser,id:string,revision:number,memberId:string,code:string,slot:number){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,id,revision);const result=await c.query(`delete from ${qt("smart_rule_files")} where draft_id=$1 and member_id=$2 and code=$3 and slot=$4`,[id,memberId,code,slot]);if(!result.rowCount)throw forbidden();return readPlan(c,await changed(c,row));
})}
export async function deleteSmartDraft(actor:AuthUser,id:string,revision:number){return transaction(actor,async(c,a)=>{await owned(c,a,id,revision);await c.query(`delete from ${qt("smart_rule_drafts")} where id=$1 and agency_id=$2 and created_by=$3`,[id,a.agencyId,a.id]);return {deleted:true}})}

export async function acknowledgeSmartCatalogue(actor:AuthUser,id:string,revision:number){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,id,revision);
 if(!pinnedPolicyAvailable(row.policy_version))throw new AppError("RULE_DRAFT_REVIEW","The original rule policy needs migration.");
 const cat=await catalogue(c,row.visa_type_id);
 if(cat.fingerprint===row.catalogue_fingerprint)return readPlan(c,row);
 await c.query(`update ${qt("smart_rule_members")} set revision=revision+1 where draft_id=$1`,[id]);
 await c.query(`update ${qt("smart_rule_drafts")} set catalogue_fingerprint=$2 where id=$1`,[id,cat.fingerprint]);
 return readPlan(c,await changed(c,{...row,catalogue_fingerprint:cat.fingerprint}));
})}
export async function verifySmartDraft(actor:AuthUser,id:string,revision:number){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,id,revision),p=await readPlan(c,row);assertPlanCurrent(p);
 if(!p.plan.ready)throw new AppError("REQUIRED_DOCUMENT_MISSING","Complete the required documents.");
 const codes=[...new Set(p.plan.members.flatMap(m=>m.resolution.requirements.map(r=>r.code)))];
 const registry=(await c.query<RegistryEntry>(`select id,code,name,name_fr as "nameFr",name_ar as "nameAr",active,agency_uploadable as "agencyUploadable" from ${qt("document_types")} where code=any($1::text[]) for share`,[codes])).rows;
 const files=(await c.query<StoredDraftFile>(`select subject_fingerprint,member_id,code,slot,member_revision,owner,guardian,filename,mime,bytes,sha256,data from ${qt("smart_rule_files")} where draft_id=$1 order by member_id,code,slot`,[id])).rows;
 try{
  const verified=verifyDraftSubmission(p.draft,p.plan,registry,files,p.waivers);
  // No identity details, file bytes or snapshot returned by this verification endpoint.
  return {verified:true,revision:row.revision,members:verified.members.map(m=>({id:m.id,required:m.requirements.filter(r=>r.required).length,files:m.documents.length})),submissionEnabled:false};
 }catch{throw new AppError("RULE_DRAFT_REVIEW","File integrity or catalogue mapping needs review.")}
})}

export async function submitSmartDraft(actor:AuthUser,id:string,revision:number,expectedFee:string){
 if(!smartSubmissionEnabled()||!validChargeFee(expectedFee))throw forbidden();
 const outcome=await transaction(actor,async(c,a)=>{
  // Serialize identical retries even if the draft row was removed at commit.
  await c.query("select pg_advisory_xact_lock(hashtextextended($1,0))",["smart-submit:"+a.agencyId+":"+id]);
  const receipt=(await c.query<{revision:number;fee:string;receipt:SmartReceipt}>(`select revision,fee::text,receipt from ${qt("smart_rule_receipts")} where draft_id=$1 and agency_id=$2 and created_by=$3`,[id,a.agencyId,a.id])).rows[0];
  if(receipt){if(receipt.revision!==revision||Number(receipt.fee)!==Number(expectedFee))throw conflict();return {receipt:receipt.receipt,reused:true}}
  const row=await owned(c,a,id,revision),p=await readPlan(c,row);assertPlanCurrent(p);
  const cat=await catalogue(c,row.visa_type_id);
  if(!p.plan.ready||!p.identityReady||!p.hasMinor||Number(expectedFee)!==Number(cat.v.fee))throw new AppError("RULE_DRAFT_REVIEW","Review identity, documents and price.");
  const codes=[...new Set(p.plan.members.flatMap(m=>m.resolution.requirements.map(r=>r.code)))];
  const registry=(await c.query<RegistryEntry>(`select id,code,name,name_fr as "nameFr",name_ar as "nameAr",active,agency_uploadable as "agencyUploadable" from ${qt("document_types")} where code=any($1::text[]) for share`,[codes])).rows;
  const files=(await c.query<StoredDraftFile>(`select subject_fingerprint,member_id,code,slot,member_revision,owner,guardian,filename,mime,bytes,sha256,data from ${qt("smart_rule_files")} where draft_id=$1 order by member_id,code,slot`,[id])).rows;
  let verified;try{verified=verifyDraftSubmission(p.draft,p.plan,registry,files,p.waivers)}catch{throw new AppError("RULE_DRAFT_REVIEW","File integrity or catalogue mapping needs review.")}
  const receiptRows=await commitVerifiedSmartDraft(c,a,p.draft,{...cat.v,visaTypeId:cat.v.id},verified);
  await c.query(`insert into ${qt("smart_rule_receipts")}(draft_id,agency_id,created_by,revision,fee,receipt) values($1,$2,$3,$4,$5::numeric,$6::jsonb)`,[id,a.agencyId,a.id,revision,cat.v.fee,JSON.stringify(receiptRows)]);
  // Preview must never send real external mail or push, even if copied
  // accounts exist. In-app receipt notifications are transactional and idempotent.
  for(const r of receiptRows){
   await c.query(`insert into ${qt("notifications")}(user_id,agency_id,application_id,type,title,body,link) values($1,$2,$3,'APPLICATION_SUBMITTED',$4,$5,$6)`,[a.id,a.agencyId,r.applicationId,(process.env.VERCEL_ENV==="preview"?"[TEST] ":"")+"Demande "+r.reference,"Demande de visa Chine transmise.", "/portal/applications/"+r.applicationId]);
   if(process.env.VERCEL_ENV==="production")await c.query(`insert into ${qt("notifications")}(user_id,agency_id,application_id,type,title,body,link) select id,$1,$2,'APPLICATION_SUBMITTED',$3,$4,$5 from ${qt("users")} where agency_id is null and status='ACTIVE' and role in ('SUPER_ADMIN','ADMIN','VISA_AGENT')`,[a.agencyId,r.applicationId,"Nouvelle demande "+r.reference,"Visa Chine · Dossier conditionnel","/admin/applications/"+r.applicationId]);
  }
  await c.query(`delete from ${qt("smart_rule_drafts")} where id=$1 and agency_id=$2 and created_by=$3`,[id,a.agencyId,a.id]);
  return {receipt:receiptRows,reused:false};
 });
 return outcome;
}

/** Explicit, same-draft family reuse; never passport/photo, authorization,
 * criminal record or bank data. No cross-draft or inferred identity sharing. */
export async function reuseSmartFamilyFile(actor:AuthUser,input:{id:string;revision:number;sourceMemberId:string;memberId:string;code:string;sourceSlot:number;slot:number;confirmed:true}){return transaction(actor,async(c,a)=>{
 const row=await owned(c,a,input.id,input.revision),p=await readPlan(c,row);assertPlanCurrent(p);
 const source=p.draft.members.find(x=>x.id===input.sourceMemberId),target=p.draft.members.find(x=>x.id===input.memberId);
 const sp=p.plan.members.find(x=>x.id===input.sourceMemberId),tp=p.plan.members.find(x=>x.id===input.memberId);
 const sr=sp?.resolution.requirements.find(x=>x.code===input.code),tr=tp?.resolution.requirements.find(x=>x.code===input.code);
 const f=p.files.find(x=>x.member_id===input.sourceMemberId&&x.code===input.code&&x.slot===input.sourceSlot);
 if(!source||!target||source.id===target.id||!sp?.resolution.minor||!tp?.resolution.minor||sp.resolution.blockers.length||tp.resolution.blockers.length||!sr||!tr||!f||!familySlotReusable(sr,tr,input.confirmed)||f.member_revision!==source.revision||!f.subjectMatches||!hasDraftSubject(target.facts as DraftFacts)||f.owner!==sr.owner||!Number.isInteger(input.slot)||input.slot<0||input.slot>2)throw forbidden();
 if(p.files.some(x=>x.member_id===target.id&&x.code===input.code&&(x.slot===input.slot||x.sha256===f.sha256)))throw new AppError("VALIDATION","Choose an empty slot.");
 if(!draftBudget(p.files.length+1,p.files.reduce((n,x)=>n+x.bytes,0)+f.bytes))throw new AppError("RULE_DRAFT_LIMIT","Draft document limit exceeded.");
 const inserted=await c.query(`insert into ${qt("smart_rule_files")}(draft_id,member_id,code,slot,member_revision,owner,guardian,filename,mime,bytes,sha256,data,subject_fingerprint)
 select draft_id,$2,code,$3,$4,owner,null,filename,mime,bytes,sha256,data,$9 from ${qt("smart_rule_files")} where draft_id=$1 and member_id=$5 and code=$6 and slot=$7 and member_revision=$8`,[row.id,target.id,input.slot,target.revision,source.id,input.code,input.sourceSlot,source.revision,draftSubjectFingerprint(target.facts as DraftFacts)]);
 if(inserted.rowCount!==1)throw conflict();
 await recordAuditPg(c,{actor:a,agencyId:a.agencyId,action:"SMART_FAMILY_DOCUMENT_REUSED",entity:"smart_rule_draft",entityId:row.id,metadata:{sourceMemberId:source.id,targetMemberId:target.id,code:input.code,confirmedFamilyRelationAndValidity:true}});
 return readPlan(c,await changed(c,row));
})}

function staffWaiverAllowed(a:AuthUser){return !a.agencyId&&!a.mustChangePassword&&!a.mfaPending&&["SUPER_ADMIN","ADMIN","VISA_AGENT"].includes(a.role)&&hasPermission(a,"applications.submit.override")&&hasPermission(a,"applications.view.all")&&hasPermission(a,"applicants.view.all")&&hasPermission(a,"documents.review")&&Boolean(a.sessionId)&&Number.isSafeInteger(a.credentialVersion)}
async function staffDraftTransaction<T>(actor:AuthUser,id:string,fn:(c:PoolClient,a:AuthUser,row:DraftRow)=>Promise<T>):Promise<T>{
 if(!smartDraftsEnabled()||!staffWaiverAllowed(actor))throw forbidden();
 const c=await pool.connect();try{await c.query("begin");
 const a=await currentOperationActorPg(c,actor,"read");if(!staffWaiverAllowed(a))throw forbidden();
 const session=await c.query(`select 1 from ${qt("sessions")} where id=$1 and user_id=$2 and credential_version=$3 and expires_at>now() and last_activity_at>now()-$4::int*interval '1 millisecond' for share`,[a.sessionId,a.id,a.credentialVersion,sessionPolicy(a.agencyId).idleMs]);if(!session.rowCount)throw forbidden();
 const row=(await c.query<DraftRow>(`select id,agency_id,visa_type_id,policy_version,catalogue_fingerprint,created_on::text,revision,expires_at from ${qt("smart_rule_drafts")} where id=$1 and expires_at>now() for update`,[id])).rows[0];if(!row)throw forbidden();
 const result=await fn(c,a,row);await c.query("commit");return result;
 }catch(e){await c.query("rollback").catch(()=>{});throw e}finally{c.release()}
}
export async function readStaffSmartDraft(actor:AuthUser,id:string){return staffDraftTransaction(actor,id,async(c,a,row)=>{
 const p=await readPlan(c,row);
 // Do not disclose names, DOB, passport numbers, filenames, or actual document bytes.
 return {id,revision:row.revision,needsReview:p.needsReview,members:p.plan.members.map((m,i)=>({id:m.id,position:i+1,minor:m.resolution.minor,blocked:m.resolution.blockers.length>0,requirements:m.resolution.requirements.filter(r=>waiverAllowed(m.resolution,r)).map(r=>({code:r.code,missing:m.missing.includes(r.code),waived:m.waived?.includes(r.code)??false}))}))};
})}
export async function setSmartWaiver(actor:AuthUser,input:{id:string;revision:number;memberId:string;code:string;reason:string;revoke:boolean}){return staffDraftTransaction(actor,input.id,async(c,a,row)=>{
 if(row.revision!==input.revision)throw conflict();
 const reason=input.reason.trim();if(reason.length<10||reason.length>500)throw new AppError("VALIDATION","A reason of 10 to 500 characters is required.");
 const p=await readPlan(c,row);assertPlanCurrent(p);
 const m=p.draft.members.find(x=>x.id===input.memberId),r=p.plan.members.find(x=>x.id===input.memberId),req=r?.resolution.requirements.find(x=>x.code===input.code);
 if(!m||!r||!req||!waiverAllowed(r.resolution,req))throw forbidden();
 let waiverId:string;
 if(input.revoke){
 const x=(await c.query<{id:string}>(`update ${qt("smart_rule_waivers")} set revoked_at=now(),revoked_by=$5 where draft_id=$1 and member_id=$2 and code=$3 and member_revision=$4 and revoked_at is null returning id`,[row.id,m.id,req.code,m.revision,a.id])).rows[0];if(!x)throw conflict();waiverId=x.id;
 }else{
 if(!r.missing.includes(req.code))throw conflict();
 const x=(await c.query<{id:string}>(`insert into ${qt("smart_rule_waivers")}(draft_id,member_id,code,member_revision,granted_by,reason) values($1,$2,$3,$4,$5,$6) returning id`,[row.id,m.id,req.code,m.revision,a.id,reason])).rows[0];waiverId=x!.id;
 }
 await recordAuditPg(c,{actor:a,agencyId:row.agency_id,action:input.revoke?"SMART_RULE_WAIVER_REVOKED":"SMART_RULE_WAIVER_GRANTED",entity:"smart_rule_draft",entityId:row.id,metadata:{waiverId,memberId:m.id,memberRevision:m.revision,documentCode:req.code,reason}});
 await changed(c,row);return {ok:true};
})}

/** Read-only recovery; never resubmits or mutates the wallet. */
export async function listSmartReceipts(actor:AuthUser){return transaction(actor,async(c,a)=>{
 const ready=(await c.query<{ready:boolean}>("select to_regclass($1) is not null as ready",[qt("smart_rule_receipts")])).rows[0]?.ready;
 if(!ready)return [];
 return (await c.query<{draftId:string;createdAt:Date;fee:string;receipt:SmartReceipt}>(`select draft_id as "draftId",created_at as "createdAt",fee::text,receipt from ${qt("smart_rule_receipts")} where agency_id=$1 and created_by=$2 order by created_at desc limit 20`,[a.agencyId,a.id])).rows;
})}
