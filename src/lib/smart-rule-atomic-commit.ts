import {validChargeFee} from "@/lib/smart-rule-file-subject";
import "server-only";
import {randomUUID,randomBytes} from "node:crypto";
import type {PoolClient} from "pg";
import {qualifiedTable as qt} from "@/lib/database-schema";
import {AppError,type AuthUser} from "@/lib/types";
import {buildStorageKey} from "@/lib/storage";
import {canAccessGroups} from "@/lib/group-access";
import {linkTravellerInSubmission} from "@/lib/traveller-profile-write";
import {hubEnabled} from "@/lib/traveller-hub-policy";
import {sha256Hex} from "@/lib/file-integrity";
import {type verifyDraftSubmission} from "@/lib/smart-rule-submission-verification";
import {validateSubmissionRoster} from "@/lib/smart-rule-submission-policy";
import type {RuleDraft} from "@/lib/application-rule-draft";
import type {DraftFacts} from "@/lib/smart-rule-draft-policy";
type Verified=ReturnType<typeof verifyDraftSubmission>;
type Config={visaTypeId:string;countryId:string;countryName:string;categoryName:string;visaName:string;fee:string;minDays:number;maxDays:number;code:string};
export type SmartReceipt={applicationId:string;reference:string}[];
/** Called only under the owning draft's database lock, after verified files and
 * current catalogue. All storage writes use the already configured DB provider
 * and the SAME transaction; no external object-store writes or early debit. */
export async function commitVerifiedSmartDraft(c:PoolClient,actor:AuthUser,draft:RuleDraft,cfg:Config,verified:Verified):Promise<SmartReceipt>{
 const agency=actor.agencyId;if(!agency||agency!==draft.agencyId||!draft.members.length||draft.members.length!==verified.members.length||cfg.code!==draft.productCode||!validChargeFee(cfg.fee))throw new AppError("FORBIDDEN","Invalid draft.");
 if(draft.members.length>1&&!canAccessGroups(actor))throw new AppError("FORBIDDEN","Group unavailable.");
 const roster=validateSubmissionRoster(draft.members.map(m=>({id:m.id,facts:m.facts as DraftFacts})));
 if(!roster||verified.members.some((m,i)=>m.id!==roster[i]?.id))throw new AppError("VALIDATION","Complete traveller identity.");
 const active=(await c.query<{id:string}>(`select id from ${qt("agencies")} where id=$1 and status='ACTIVE' and currency='DZD' for update`,[agency])).rows[0];
 if(!active)throw new AppError("FORBIDDEN","Agency unavailable.");
 const [priority,status]=await Promise.all([
 c.query<{id:string}>(`select id from ${qt("priorities")} where code='STANDARD' and active for share`),
 c.query<{id:string}>(`select id from ${qt("statuses")} where code='SUBMITTED' and active and not is_terminal and not is_draft for share`)
 ]);
 if(!priority.rows[0]||!status.rows[0])throw new AppError("CONFIG_ERROR","Workflow unavailable.");
 const funds=(await c.query<{ok:boolean}>(`select balance >= $2::numeric*$3::int as ok from ${qt("agencies")} where id=$1`,[agency,cfg.fee,roster.length])).rows[0];
 if(!funds?.ok)throw new AppError("INSUFFICIENT_FUNDS","Insufficient wallet balance.");
 const groupId=roster.length>1?draft.id:null;
 if(groupId)await c.query(`insert into ${qt("visa_request_groups")}(id,agency_id,created_by,manifest,member_count) values($1,$2,$3,$4,$5)`,[groupId,agency,actor.id,sha256Hex(Buffer.from(JSON.stringify([draft.id,draft.revision]))),roster.length]);
 const receipts:SmartReceipt=[];
 for(const [i,person] of roster.entries()){
  const member=verified.members[i]!,snapshot=verified.snapshot.members[i]!,appId=randomUUID();
  let reference="",inserted=false;
  for(let j=0;j<5;j++){
   reference="EVT-"+String(new Date().getUTCFullYear()).slice(-2)+"-"+randomBytes(5).toString("hex").toUpperCase().slice(0,8);
   const r=await c.query(`insert into ${qt("applications")}(id,reference,agency_id,country_id,visa_type_id,status_id,priority_id,visa_type_name,visa_type_code,category_name,country_name,fee,currency,processing_min_days,processing_max_days,created_by,idempotency_key,submitted_at,submitted_price,submitted_currency,effective_price)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::numeric,'DZD',$13,$14,$15,$16,now(),$12::numeric,'DZD',$12::numeric) on conflict(reference) do nothing returning id`,
    [appId,reference,agency,cfg.countryId,cfg.visaTypeId,status.rows[0].id,priority.rows[0].id,cfg.visaName,cfg.code,cfg.categoryName,cfg.countryName,cfg.fee,cfg.minDays,cfg.maxDays,actor.id,person.id]);
   if(r.rowCount===1){inserted=true;break}
  }
  if(!inserted)throw new AppError("INTERNAL","Reference unavailable.");
  const itemIds=new Map<string,string>();
  for(const [position,r] of member.requirements.entries()){
   const note=[r.owner!=="traveller"?"Owner: "+r.owner:null,r.legalization?"Legalization: "+r.legalization:null,r.waiverId?"Staff waiver: "+r.waiverId:null].filter(Boolean).join(" · ")||null;
   const x=await c.query<{id:string}>(`insert into ${qt("checklist_items")}(application_id,document_type_id,document_type_name,document_type_code,required,sort_order,notes) values($1,$2,$3,$4,$5,$6,$7) returning id`,[appId,r.documentTypeId,r.name,r.code,r.required&&!r.waiverId,position,note]);
   itemIds.set(r.documentTypeId,x.rows[0]!.id);
  }
  const applicant=(await c.query<{id:string}>(`insert into ${qt("applicants")}(application_id,first_name,last_name,full_name,date_of_birth,nationality,passport_number,passport_expiry_date) values($1,$2,'',$2,$3::date,$4,$5,$6::date) returning id`,[appId,person.fullName,person.dateOfBirth,person.nationality,person.passportNumber,person.passportExpiry])).rows[0]!;
  if(hubEnabled()){
   const profiles=await c.query<{id:string;dob:string|null}>(`select id,date_of_birth::text dob from ${qt("traveller_profiles")} where agency_id=$1 and nationality=$2 and upper(trim(passport_number))=$3`,[agency,person.nationality,person.passportNumber]);
   if(profiles.rows.length>1||profiles.rows.some(p=>p.dob&&p.dob!==person.dateOfBirth))throw new AppError("TRAVELLER_CHANGED","Traveller identity needs review.");
   await linkTravellerInSubmission(c,actor,applicant.id,{name:person.fullName,nationality:person.nationality,passport:person.passportNumber,expiry:person.passportExpiry,dob:person.dateOfBirth},profiles.rows[0]?.id);
  }
  for(const d of member.documents){
   const docId=randomUUID(),key=buildStorageKey(appId,docId),item=itemIds.get(d.documentTypeId);
   if(!item)throw new AppError("INTERNAL","Document mapping unavailable.");
   await c.query(`insert into ${qt("document_blobs")}(key,mime_type,size_bytes,data) values($1,$2,$3,$4)`,[key,d.file.type,d.file.data.length,d.file.data]);
   await c.query(`insert into ${qt("documents")}(id,application_id,checklist_item_id,document_type_id,original_filename,mime_type,size_bytes,sha256,storage_key,status,uploaded_by,applicant_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,'UPLOADED',$10,$11)`,[docId,appId,item,d.documentTypeId,d.file.name,d.file.type,d.file.data.length,d.sha256,key,actor.id,applicant.id]);
  }
  // Existing immutable visa_rule_snapshot stays untouched. This companion is
  // inserted once, with the resolved individual requirements, in the same tx.
  await c.query(`insert into ${qt("smart_application_rule_snapshots")}(application_id,agency_id,policy_version,created_on,is_minor,age_at_creation,requirements,guardian_relation) values($1,$2,$3,$4::date,$5,$6,$7::jsonb,$8)`,[appId,agency,snapshot.policyVersion,draft.createdOn,snapshot.minor,snapshot.age,JSON.stringify(member.requirements),snapshot.minor?(draft.members[i]?.facts.guardian??null):null]);
  const bal=(await c.query<{balance_after:string;balance_before:string}>(`update ${qt("agencies")} set balance=balance-$2::numeric,updated_at=now() where id=$1 and balance >= $2::numeric returning balance::text as balance_after,(balance+$2::numeric)::text as balance_before`,[agency,cfg.fee])).rows[0];
  if(!bal)throw new AppError("INSUFFICIENT_FUNDS","Insufficient wallet balance.");
  await c.query(`insert into ${qt("wallet_transactions")}(agency_id,application_id,type,amount,currency,balance_before,balance_after,reason,actor_id) values($1,$2,'APPLICATION_CHARGE',$3,'DZD',$4,$5,$6,$7)`,[agency,appId,cfg.fee,bal.balance_before,bal.balance_after,"Visa application "+reference,actor.id]);
  await c.query(`insert into ${qt("application_status_history")}(application_id,from_status_id,to_status_id,changed_by,reason) values($1,null,$2,$3,'Request submitted')`,[appId,status.rows[0].id,actor.id]);
  await c.query(`insert into ${qt("audit_logs")}(actor_id,actor_email,actor_role,agency_id,action,entity,entity_id,metadata) values($1,$2,$3,$4,'APPLICATION_SUBMITTED','application',$5,$6)`,[actor.id,actor.email,actor.role,agency,appId,JSON.stringify({reference,visaTypeCode:cfg.code,fee:cfg.fee,currency:"DZD",source:"smart-rules",policyVersion:snapshot.policyVersion,groupId})]);
  if(groupId)await c.query(`insert into ${qt("visa_request_group_members")}(agency_id,group_id,application_id,position) values($1,$2,$3,$4)`,[agency,groupId,appId,i+1]);
  receipts.push({applicationId:appId,reference});
 }
 return receipts;
}
