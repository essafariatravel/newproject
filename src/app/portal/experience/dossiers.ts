import "server-only";
import { messageNoticeId } from "@/lib/visa-os-gmail/portal-gmail";
import { algeriaToday } from "@/lib/travel-deadline";
import { agencyDelayExceeded } from "@/lib/agency-delay";
import { confirmedFilingAtSql } from "@/lib/filing-confirmation";
import { workspaceQuery } from "./query";
import { qualifiedTable as table } from "@/lib/database-schema";
import { hasPermission, requirePermission } from "@/lib/rbac";
import { AppError, isAgencyRole, type AuthUser } from "@/lib/types";
import { countryName } from "@/lib/country-names";
import { hubEnabled, vaultEnabled } from "@/lib/traveller-hub-policy";
import { officialDocumentIntegritySql } from "@/lib/decision-integrity";
import { configuredStorageProvider } from "@/lib/storage-config";
import { getDecisionDocuments } from "@/lib/applications";
import { canAccessGroups } from "@/lib/group-access";
import { panoramaLabel } from "./labels";
import { agencyDocumentName } from "../agency-document-name";

export type Member = AuthUser & { agencyId:string };
export function assertMember(member:Member) {
  if (!isAgencyRole(member.role) || !member.agencyId || member.agencyStatus !== "ACTIVE" ||
    member.userStatus !== "ACTIVE" || member.mfaPending || member.mustChangePassword) {
    throw new AppError("FORBIDDEN","Unavailable");
  }
  requirePermission(member, "applicants.view.all");
}

type Step={code:string;at:string;confirmedAt?:string|null};
type Attachment={id:string;filename:string;mime:string;size:number;at:string;version:number;state:string;
  code:string;name:string;fr:string|null;item:string|null;decision:boolean;validity?:{profileId:string;from:string;until:string;version:number}};
type Need={id:string;item:string;reason:string;code:string;name:string;fr:string|null;available:boolean};
type CaseRecord={
  id:string; ref:string; countryName:string; iso:string|null; visaId:string; program:string;
  name:string;code:string;terminal:boolean;submitted:string|null;created:string;activity:string;price:string;netPaid:string|null;
  minDays:number|null;maxDays:number|null;personId:string|null;nationality:string|null;groupId:string|null;vfs:string|null;
  otherProfiles:string[];groupPosition:number|null;
  cancellations:{reason:string;status:string;at:string;decision:string|null;date:string|null;refund:string|null}[];
  changedAt:string|null; directFilingAt:string|null; requestedAt:string|null; fulfilledAt:string|null;
  steps:Step[];files:Attachment[];needs:Need[];
  conversation:{id:string;agency:boolean;body:string;at:string}[];
};

export function statusForCase(code:string,available:boolean,open:boolean) {
  switch(code){
    case "CANCELLED": return "cancelled";
    case "REJECTED": case "REFUSED": return "refused";
    case "APPROVED": case "COMPLETED": return available?"ready":"approved";
    case "DRAFT": return "draft";
  }
  if(open)return "replace";
  switch(code) {
    case "SUBMITTED": return "sent";
    case "DOCUMENTS_REQUESTED": case "DOCUMENTS_REQUIRED": case "DOCUMENTS_CHECKING": case "UNDER_REVIEW": return "review";
    case "EMBASSY_SUBMISSION": case "EMBASSY_SENT": return "embassy";
    // A legacy waiting state, an operator note or a reference alone is not proof of filing.
    case "AWAITING_DECISION": return "review";
    default: return "processing";
  }
}

// One scoped projection, including all versions of an attachment. No object keys,
// internal comments, operator identity, full passports, file bytes or review notes.
// A storage-backed decision must pass exactly the same checks as its download.
// Summaries feed the global search and document list. The timeline and
// message bodies are only needed when opening their respective panels.
export async function dossiersFor(member:Member,view:"all"|"index"|"history"="all",onlyId?:string) {
  assertMember(member);
  requirePermission(member,"documents.view.all");
  const financial=hasPermission(member,"wallet.view.own")&&hasPermission(member,"transactions.view.own");
  const hub=hubEnabled(),groups=canAccessGroups(member);
  const provider=configuredStorageProvider();
  const localFiles=provider==="db";
  // The staff-only VFS module has its own release cycle. Never require its
  // optional table in order to open the rest of the agency portal.
  const vfs=process.env.VFS_CHINA_STAFF_BINDING_ENABLED==="true" &&
    (await workspaceQuery<{available:boolean}>("select to_regclass($1) is not null available",
      [table("vfs_china_bindings")])).rows[0]?.available;
  const {rows}=await workspaceQuery<CaseRecord>(`
    select a.id, a.reference ref, a.country_name "countryName", c.iso2 iso,
      a.processing_min_days "minDays",a.processing_max_days "maxDays",a.visa_type_id "visaId", a.visa_type_name program, s.code, s.is_terminal terminal,
      coalesce(nullif(trim(t.full_name),''), nullif(concat_ws(' ',t.first_name,t.last_name),''),a.reference) name,
      t.nationality, a.submitted_at submitted, a.created_at created,
      coalesce(a.decision_at,(select max(h.created_at) from ${table("application_status_history")} h
        where h.application_id=a.id and h.to_status_id=a.status_id)) "changedAt",
      case when s.code='IN_PROCESS' then ${confirmedFilingAtSql("a")} end "directFilingAt",
      (select max(r.created_at) from ${table("document_requests")} r where r.application_id=a.id and r.status='OPEN') "requestedAt",
      (select max(r.fulfilled_at) from ${table("document_requests")} r where r.application_id=a.id and r.status='FULFILLED') "fulfilledAt",
      greatest(a.updated_at,a.created_at,
        (select max(m.created_at) from ${table("communications")} m where m.application_id=a.id and m.visibility='AGENCY'),
        (select max(r.updated_at) from ${table("document_requests")} r where r.application_id=a.id)) activity,
      coalesce(a.effective_price,a.submitted_price,a.fee)::text price,
      ${financial?`(select sum(w.balance_before-w.balance_after)::text
        from ${table("wallet_transactions")} w where w.application_id=a.id
        and w.agency_id=a.agency_id and w.currency='DZD')`:"null"} "netPaid",
      ${hub?`(select l.profile_id from ${table("traveller_profile_links")} l where l.agency_id=a.agency_id and l.applicant_id=t.id)`:"null"} "personId",
      ${hub?`array(select l.profile_id from ${table("traveller_profile_links")} l
        join ${table("applicants")} other on other.id=l.applicant_id
        where l.agency_id=a.agency_id and other.application_id=a.id and other.id<>t.id)`:"array[]::uuid[]"} "otherProfiles",
      ${groups?"grp.group_id":"null"} "groupId",${groups?"grp.position":"null"} "groupPosition",
      ${vfs?`(select x.vfs_reference from ${table("vfs_china_bindings")} x where x.application_id=a.id and c.iso2='CN' limit 1)`:"null"} vfs,
      coalesce((select json_agg(json_build_object('reason',r.request_reason,'status',r.status,'at',r.requested_at,
        'decision',r.decision_reason,'date',r.decided_at,'refund',r.refund_amount::text) order by r.requested_at desc,r.id desc)
        from ${table("application_cancellation_requests")} r where r.application_id=a.id),'[]') cancellations,
      ${view==="index"?"'[]'::json":`coalesce((select json_agg(json_build_object('code',st.code,'at',h.created_at,
        'confirmedAt',case when st.code='IN_PROCESS' then ${confirmedFilingAtSql("a","h")} end) order by h.created_at,h.id)
        from ${table("application_status_history")} h join ${table("statuses")} st on st.id=h.to_status_id
        where h.application_id=a.id),'[]')`} steps,
      coalesce((select json_agg(json_build_object('id',d.id,'filename',d.original_filename,'size',d.size_bytes,
        'mime',d.mime_type,'at',d.created_at,'version',d.version,'state',d.status,'code',dt.code,'name',dt.name,
        'fr',dt.name_fr,'item',d.checklist_item_id,'decision',dt.code like 'DECISION%',
        'validity',${vaultEnabled()?`(select json_build_object('profileId',v.profile_id,'from',v.valid_from::text,'until',v.valid_until::text,'version',v.version)
          from ${table("traveller_visa_dates")} v where v.agency_id=a.agency_id and v.document_id=d.id limit 1)`:"null"}) order by d.version desc,d.created_at desc,d.id desc)
        from ${table("documents")} d join ${table("document_types")} dt on dt.id=d.document_type_id
        where d.application_id=a.id and (dt.code not like 'DECISION%' or (
          a.decision_at is not null and ((s.code='APPROVED' and dt.code='DECISION_VISA_APPROVAL') or
          (s.code='REJECTED' and dt.code='DECISION_REFUSAL_LETTER'))
          ${localFiles?`and exists(select 1 from ${table("document_blobs")} b where b.key=d.storage_key and ${officialDocumentIntegritySql("d","b")})`:""}
        ))),'[]') files,
      coalesce((select json_agg(json_build_object('id',r.id,'item',r.checklist_item_id,'code',dt.code,
        'reason',r.reason,'name',dt.name,'fr',dt.name_fr,'available',dt.active and dt.agency_uploadable and dt.code not like 'DECISION%')
        order by r.created_at,r.id) from ${table("document_requests")} r join ${table("document_types")} dt on dt.id=r.document_type_id
        where r.application_id=a.id and r.status='OPEN' and not s.is_terminal
        and s.code not in ('APPROVED','REJECTED','COMPLETED','REFUSED','CANCELLED','DRAFT')),'[]') needs,
      ${view==="all"?`coalesce((select json_agg(json_build_object('id',m.id,'agency',u.agency_id is not null,'body',m.body,'at',m.created_at)
        order by m.created_at,m.id) from ${table("communications")} m join ${table("users")} u on u.id=m.author_id
        where m.application_id=a.id and m.visibility='AGENCY' and (u.agency_id is null or u.agency_id=a.agency_id)),'[]')`:"'[]'::json"} conversation
    from ${table("applications")} a join ${table("statuses")} s on s.id=a.status_id
    left join ${table("countries")} c on c.id=a.country_id
    ${groups?`left join ${table("visa_request_group_members")} grp on grp.application_id=a.id and grp.agency_id=a.agency_id`:""}
    left join lateral (select id,full_name,first_name,last_name,nationality from ${table("applicants")}
      where application_id=a.id order by created_at,id limit 1) t on true
    where a.agency_id=$1 ${onlyId?"and a.id=$2":""}
    order by activity desc,a.id desc`,onlyId?[member.agencyId,onlyId]:[member.agencyId]);
  // Keep storage verification bounded for agencies with several decisions.
  const toVerify=localFiles?[]:rows.filter(record=>record.files.some(d=>d.decision));
  async function checkNext(){
    for(;;){
      const record=toVerify.pop();
      if(!record)return;
      const documents=await getDecisionDocuments(record.id);
      const verified=new Set(documents.map(d=>d.id));
      record.files=record.files.filter(d=>!d.decision||verified.has(d.id));
    }
  }
  await Promise.all(Array.from({length:Math.min(toVerify.length,3)},checkNext));
  const result=[];
  const label=(d:Attachment|Need)=>panoramaLabel(agencyDocumentName(d.code,d.name,"fr",d.fr));
  const today=algeriaToday();
  for(const item of rows) {
    const {countryName:name,iso,files,needs,price,code,terminal,changedAt,directFilingAt,requestedAt,fulfilledAt, ...record}=item;
    const checked=files;
    const available=checked.some(d=>d.decision);
    const status=statusForCase(code,available,needs.length>0);
    const cancelPending=record.cancellations[0]?.status==="PENDING";
    // Keep wire keys compatible with open tabs. The new client combines the
    // two preparation states and projects a direct filing only with evidence.
    const confirmedAt=code==="IN_PROCESS"?directFilingAt:null;
    const resumed=status==="review" && fulfilledAt && (!changedAt||new Date(fulfilledAt)>new Date(changedAt)) ? fulfilledAt:null;
    const statusAt=cancelPending?record.cancellations[0]?.at:
      status==="replace"?requestedAt:confirmedAt??resumed??changedAt??
      (status==="sent"?record.submitted:status==="draft"?record.created:null);
    const overdue=agencyDelayExceeded({submitted:record.submitted,minDays:record.minDays,maxDays:record.maxDays,status,terminal,cancelPending},today);
    const steps=record.steps.map(s=>({at:s.at,status:statusForCase(s.code,available,s.code==="DOCUMENTS_REQUESTED"||s.code==="DOCUMENTS_REQUIRED"),confirmedAt:s.confirmedAt??null}));
    result.push({...record,steps,iso,price:Number(price),status,code,statusAt,confirmedAt,overdue,replaced:!!resumed,
      conversation:record.conversation.map(m=>m.agency?m:{...m,noticeId:messageNoticeId(m.id,member.id)}),
      country:iso==="VN"?"Vietnam":countryName({name,iso2:iso},"fr"),
      cancelPending,
      canCancel:!!record.submitted&&!terminal&&!["cancelled","refused","approved","ready","draft"].includes(status),
      needs:needs.map((r,at)=>({id:r.id,item:r.item,title:label(r),reason:r.reason,at,available:r.available && hasPermission(member,"documents.upload.own")})),
      files:checked.map(d=>({id:d.id,filename:d.filename,mime:d.mime,size:d.size,title:label(d),
        state:d.state,version:d.version,at:d.at,item:d.item,decision:d.decision,
        validity:d.decision&&d.validity?.profileId===record.personId?d.validity:undefined})),
    });
  }
  return result;
}

// Read the submitted snapshot only on explicit request. The listing never
// serializes a passport number, even when the traveller profile changes.
export async function caseIdentity(member:Member,id:string){
  assertMember(member);
  const result=await workspaceQuery<{name:string|null;nationality:string|null;passport:string|null;expiry:string|null;dob:string|null;notes:string|null}>(`
    select coalesce(nullif(t.full_name,''),concat_ws(' ',t.first_name,t.last_name)) name,t.nationality,
      t.passport_number passport,t.passport_expiry_date::text expiry,t.date_of_birth::text dob,a.agency_notes notes
    from ${table("applications")} a
    left join ${table("applicants")} t on t.application_id=a.id
    where a.id=$1 and a.agency_id=$2 order by t.created_at,t.id`,[id,member.agencyId]);
  const info=result.rows[0];
  if(!info)throw new AppError("NOT_FOUND","Unavailable");
  return {...info,others:result.rows.slice(1).map(({name,nationality,passport,dob,expiry})=>({name,nationality,passport,dob,expiry}))};
}

type Person={id:string;name:string;nationality:string;passport:string|null;expiry:string|null;version:number;archived:boolean};
export async function peopleFor(member:Member){
  assertMember(member);
  if(!hubEnabled())return [];
  const vault=vaultEnabled();
  const {rows}=await workspaceQuery<Person>(`select p.id,p.full_name name,p.nationality,p.version,p.passport_expiry::text expiry,
    right(p.passport_number,4) passport, ${vault?"p.archived_at is not null":"false"} archived
    from ${table("traveller_profiles")} p where p.agency_id=$1 ${vault?"and p.merged_into is null":""}
    order by p.updated_at desc,p.id desc`,[member.agencyId]);
  return rows.map(p=>({...p,passport:p.passport?"•••• "+p.passport:"",expiry:p.expiry??""}));
}

// Search through the full passport without sending numbers in query strings
// or in the initial page. Only identifiers already visible in this agency
// may be returned. Existing dossiers retain their own submitted identity.
export async function findByPassport(member: Member, value: string) {
  assertMember(member);
  const key=value.trim().toUpperCase().replace(/\s+/g,"");
  if (!hubEnabled() || !/^[A-Z0-9]{5,20}$/.test(key) || !/\d/.test(key)) {
    return { matches: [] };
  }
  const result=await workspaceQuery<{id:string}>(`
    select a.id from ${table("applications")} a
      join ${table("applicants")} t on t.application_id=a.id
      where a.agency_id=$1 and strpos(upper(t.passport_number),$2)>0
    union
    select p.id from ${table("traveller_profiles")} p
      where p.agency_id=$1 and strpos(upper(p.passport_number),$2)>0
    ${vaultEnabled()?"and p.merged_into is null":""}
  `,[member.agencyId,key]);
  return {matches:result.rows.map(row=>row.id)};
}
