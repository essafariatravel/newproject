import {replacement,cancellationReason} from "./messages/reasons.mjs";
// This projection is run after commit and again after OAuth. Never render a
// notification body, document filename, bank proof or an internal note.
import {and,eq,inArray,isNotNull} from "drizzle-orm";
import {users, agencies, communications, notifications} from "@/db/schema";
import {db,pool} from "@/lib/db";
import {qualifiedTable as tab} from "@/lib/database-schema";
import {hashToken} from "@/lib/crypto";
import {agencyAudience,staffAudience} from "@/lib/notification-audience";
import {hasPermission} from "@/lib/rbac";
import {isAgencyRole,isStaffRole, MAX_UPLOAD_BYTES, type AuthUser} from "@/lib/types";
import {GROUP_MAX,GROUP_MIN,groupEnabled} from "@/lib/group-policy";
import {countryName} from "@/lib/country-names";
import {localizedDocTypeName,localizedStatusName} from "@/lib/ui-i18n";
import {mailAllowed,type EventKind,type Locale,type PortalMail} from "./gmail.mjs";
import {financeRoles,messageNoticeId} from "./portal-gmail";
import {addressTag,openLink} from "./secrets";

export type Job={
  event_id:string;kind:EventKind;source_id:string;scope_id:string|null;agency_id:string|null;
  recipient_id:string;address_tag:string;credential_version:number|null;sealed_link:string|null;
  parent_id:string|null;due_at:Date;recorded_at:Date;attempts:number;outcome:string|null;
};
// Internal bookkeeping only. Never pass row identifiers into the renderer.
export type PreparedMail=PortalMail & {includedSources?:readonly string[];guidanceInPortal?:boolean};
export type Projection=PreparedMail|null|"waiting"|"notice_covered";
type Contact={eventId:string;to:string;locale:Locale;audience:"agency"};
function language(value:string):Locale {return value==="en"||value==="ar"?value:"fr";}
function copy(locale:Locale){return (fr:string,en:string,ar:string)=>locale==="ar"?ar:locale==="en"?en:fr;}
const first=async <T extends object>(sql:string,args:unknown[]) => (await pool.query<T>(sql,args)).rows[0];
function maskedPhone(raw:string|null){
  const digits=raw?.replace(/\D/g,"");
  if(!digits||digits.length<6)return undefined;
  return (digits.startsWith("213")?"+213 ":"")+"••• •• "+digits.slice(-4,-2)+" "+digits.slice(-2);
}
async function registration(j:Job):Promise<Projection>{
  const row=await first<{reference:string;locale:string;agency:string;name:string;city:string|null;country:string;email:string;phone:string|null;at:Date}>(
    `select reference,locale,legal_name agency,concat_ws(' ',contact_first_name,contact_last_name) name,
    city,country,email,phone,created_at at from ${tab("agency_registrations")} where id=$1
    and status in ('PENDING','UNDER_REVIEW','MORE_INFORMATION_REQUIRED')`,[j.source_id]);
  if(!row||j.recipient_id!==j.source_id||addressTag(row.email)!==j.address_tag)return null;
  const {reference,agency,name,at}=row;
  return {eventId:j.event_id,to:row.email,locale:language(row.locale),type:"REGISTRATION_RECEIVED",audience:"agency",
    facts:{reference,agency,name,at,city:row.city?[row.city,row.country].filter(Boolean).join(", "):undefined,phone:maskedPhone(row.phone)}};
}

async function contact(j:Job){
  if(!j.agency_id)return null;
  const staff=j.kind==="TOPUP_REQUESTED";
  const invite=["ACTIVATION","REGISTRATION_ACTIVATION","ACTIVATION_REMINDER"].includes(j.kind);
  const restricted=["WALLET_TOPUP_DECIDED","REFUND_CREDITED"].includes(j.kind);
  const audience=staff?staffAudience(financeRoles):agencyAudience(j.agency_id,{admin:restricted,welcome:invite||j.kind==="PASSWORD_RESET"});
  const [row]=await db.select({id:users.id,role:users.role,name:users.name,email:users.email,agencyId:users.agencyId,
    version:users.credentialVersion,pending:users.activationPending,agency:agencies.legalName})
    .from(users).innerJoin(agencies,and(eq(agencies.id,j.agency_id),eq(agencies.status,"ACTIVE")))
    .where(and(eq(users.id,j.recipient_id),audience));
  if(!row||row.pending!==invite||addressTag(row.email)!==j.address_tag||
      (staff?!isStaffRole(row.role):!isAgencyRole(row.role)))return null;
  if(!isStaffRole(row.role)&&!isAgencyRole(row.role))return null;
  const user:AuthUser={...row,role:row.role,agencyName:staff?null:row.agency,userStatus:"ACTIVE",agencyStatus:staff?null:"ACTIVE"};
  if(staff && (!hasPermission(user,"wallet.adjust")||!hasPermission(user,"wallet.view.all")||!hasPermission(user,"admin.access")))return null;
  if(restricted&&(!hasPermission(user,"wallet.view.own")||!hasPermission(user,"transactions.view.own")))return null;
  if(!staff&&!hasPermission(user,"notifications.agency"))return null;
  if(["DOCUMENT_REQUESTED","MISSING_DOCUMENTS"].includes(j.kind)&&!hasPermission(user,"documents.upload.own"))return null;
  if(["VISA_READY","APPLICATION_DECISION"].includes(j.kind)&&!hasPermission(user,"documents.view.all"))return null;
  if(j.kind==="MESSAGE_POSTED"&&!hasPermission(user,"communications.post.agency"))return null;
  const reg=staff?null:await first<{locale:string;admin_user_id:string;contact_first_name:string}>(`
    select locale,admin_user_id,contact_first_name from ${tab("agency_registrations")}
    where agency_id=$1 and status='APPROVED' order by (admin_user_id=$2) desc nulls last,decided_at desc limit 1`,[j.agency_id,row.id]);
  return {...row,canUpload:hasPermission(user,"documents.upload.own"),locale:language(reg?.locale??"fr"),approved:reg?.admin_user_id===row.id,
    first:reg?.admin_user_id===row.id?reg.contact_first_name:undefined};
}
type Person=NonNullable<Awaited<ReturnType<typeof contact>>>;

async function access(j:Job,p:Person,c:Contact):Promise<Projection>{
  const type=j.kind;
  if(p.version!==j.credential_version)return null;
  if(type==="ACCOUNT_READY"||type==="PASSWORD_CHANGED"){
    if(j.source_id!==p.id)return null;
    return type==="ACCOUNT_READY"?{...c,type,facts:{at:j.due_at,agency:p.agency}}:{...c,type,facts:{at:j.due_at}};
  }
  const reminder=type==="ACTIVATION_REMINDER";
  const parent=reminder?await first<{kind:string;state:string}>(`select kind,state from visa_os_mail.outbox
    where event_id=$1 and recipient_id=$2 and source_id=$3 and agency_id=$4 and address_tag=$5
    and outcome is distinct from 'delivery_rejected'
    and kind in ('ACTIVATION','REGISTRATION_ACTIVATION')`,[j.parent_id,p.id,j.source_id,j.agency_id,j.address_tag]):null;
  if(reminder){
    if(!parent||!mailAllowed(parent.kind,"agency"))return null;
    if(["ready","leased","submitting"].includes(parent.state))return "waiting";
    if(parent.state!=="accepted")return null;
  }
  const registered=(parent?.kind??type)==="REGISTRATION_ACTIVATION";
  if(registered&&(!p.approved||p.role!=="AGENCY_ADMIN"))return null;
  const purpose=registered?"AGENCY_ADMIN_ACTIVATION":type==="PASSWORD_RESET"?"PASSWORD_RESET":"ACTIVATION";
  const row=await first<{token_hash:string;expires_at:Date;day:boolean;alive:boolean}>(`
    select token_hash,expires_at,created_at<=clock_timestamp()-interval '24 hours' as day,
      expires_at>clock_timestamp()+interval '60 seconds' as alive
    from ${tab(registered?"account_activation_tokens":"account_access_tokens")}
    where id=$1 and user_id=$2 and purpose=$3 and used_at is null
    ${registered?"":"and credential_version=$4"}`,registered?[j.source_id,p.id,purpose]:[j.source_id,p.id,purpose,p.version]);
  if(!row)return null;
  if(reminder&&!row.day)return "waiting";
  const details={name:p.name,agency:p.agency,first:p.first};
  if(reminder&&!registered)return {...c,type,facts:{...details,renew:true}};
  if(!row.alive||!j.sealed_link)return null;
  const token=openLink(j.sealed_link,j.event_id);
  if(hashToken(token)!==row.token_hash)return null;
  const link={expiresAt:row.expires_at,path:(registered?"/activate/":"/reset-access/")+token};
  if(type==="PASSWORD_RESET")return {...c,type,facts:{},...link};
  if(type==="ACTIVATION_REMINDER")return {...c,type,facts:details,...link};
  if(type==="ACTIVATION"||type==="REGISTRATION_ACTIVATION")
    return {...c,type,facts:details,...link};
  return null;
}

async function finance(j:Job,p:Person,c:Contact,cancellation?:Job):Promise<Projection>{
  const type=j.kind,t=copy(p.locale);
  if(type==="REFUND_CREDITED"){
    const row=await first<{reference:string;amount:string;currency:string;at:Date;destination:string;iso2:string;ledgerReference:string}>(`
      select a.reference,w.amount::text,w.currency,w.created_at at,w.reference "ledgerReference",a.country_name destination,d.iso2
      from ${tab("wallet_transactions")} w
      join ${tab("application_price_adjustments")} x on x.wallet_transaction_id=w.id and x.application_id=w.application_id
      join ${tab("applications")} a on a.id=x.application_id and a.agency_id=w.agency_id
      join ${tab("countries")} d on d.id=a.country_id
      where w.id=$1 and w.agency_id=$2 and w.type='COMMERCIAL_DISCOUNT' and x.type='REFUND'
        and w.amount>0 and w.amount=x.amount and x.currency=w.currency and w.currency=a.currency
        and w.balance_after-w.balance_before=w.amount and x.effective_before-x.effective_after=w.amount
        and ($3::uuid is null or (a.id=$4 and exists(
          select 1 from ${tab("application_cancellation_requests")} k where k.id=$3 and k.application_id=a.id
          and k.status='APPROVED' and k.decided_at is not null and k.wallet_transaction_id=w.id
          and k.price_adjustment_id=x.id and k.refund_amount=w.amount)))`,
        [j.source_id,j.agency_id,cancellation?.source_id??null,cancellation?.scope_id??null]);
    if(!row)return null;
    const {reference,currency,amount,at,ledgerReference}=row;
    return {...c,type,facts:{reference,currency,amount,at,ledgerReference,destination:countryName({name:row.destination,iso2:row.iso2},c.locale)}};
  }
  const r=await first<{reference:string;amount:string;currency:string;created_at:Date;processed_at:Date|null;
    status:string;wallet_transaction_id:string|null;credited:string|null;at:Date;proof:boolean;partial:boolean}>(`
    select r.reference,r.amount::text,r.currency,r.created_at,r.processed_at,r.status,r.wallet_transaction_id,
      r.proof_storage_key is not null proof,w.amount::text credited,w.created_at at,w.amount<r.amount partial
    from ${tab("wallet_topup_requests")} r left join ${tab("wallet_transactions")} w
      on w.id=r.wallet_transaction_id and w.type='CREDIT' and w.agency_id=r.agency_id and w.currency=r.currency
      and w.amount>0 and w.amount<=r.amount and w.balance_after-w.balance_before=w.amount and w.application_id is null
    where r.id=$1 and r.agency_id=$2 and r.amount>0`,[j.source_id,j.agency_id]);
  if(!r)return null;
  const {reference,currency,amount}=r;
  if(type==="TOPUP_REQUESTED"&&r.status==="PENDING"&&r.proof&&!r.wallet_transaction_id&&!r.processed_at){
    return {...c,audience:"staff",type,facts:{reference,currency,amount,topupId:j.source_id,
      agency:p.agency,at:r.created_at,mode:t("Virement bancaire","Bank transfer","تحويل بنكي")}};
  }
  if(type!=="WALLET_TOPUP_DECIDED"||!r.processed_at)return null;
  // A partial credit is legitimate. Use the reconciled ledger amount. The
  // processing note is unrestricted staff text, so never export it.
  if(r.status==="PROCESSED"&&r.credited)return {...c,type,facts:{reference,currency,amount:r.credited,requested:r.partial?amount:undefined,at:r.at,outcome:"CREDITED"}};
  if(r.status==="REJECTED"&&!r.wallet_transaction_id)return {...c,type,facts:{reference,currency,amount,at:r.processed_at,outcome:"REJECTED"}};
  return null;
}

type CaseRow={applicationId:string;reference:string;destination:string;visa:string;formula:string|null;submitted_at:Date;
  iso2:string;code:string;is_terminal:boolean;decision_at:Date|null;name:string;name_fr:string|null;name_ar:string|null;request_id:string|null;pending_cancellation:boolean};
type Traveller={id:string;initials:string};
type CaseSummary=Pick<CaseRow,"applicationId"|"reference"|"destination"|"visa">;

async function documents(j:Job,jobs:Job[],c:Contact,summary:CaseSummary,travellers:Traveller[]):Promise<Projection>{
  const type=j.kind,remind=type==="MISSING_DOCUMENTS";
  if(!remind&&type!=="DOCUMENT_REQUESTED")return null;
  const rows=await pool.query<{id:string;name:string;name_fr:string|null;name_ar:string|null;code:string;
    reason:string;applicant_id:string|null;type:string;document_id:string|null;eligible:boolean}>(`
    select r.id,r.type,r.reason,i.document_type_code code,i.document_type_name name,d.name_fr,d.name_ar,
      x.applicant_id,x.id document_id,r.created_at<=clock_timestamp()-interval '24 hours' eligible
    from ${tab("document_requests")} r
    join ${tab("checklist_items")} i on i.id=r.checklist_item_id and i.application_id=r.application_id
      and i.document_type_id=r.document_type_id and i.active and (not $4::boolean or i.required)
    join ${tab("document_types")} d on d.id=r.document_type_id and d.active and d.agency_uploadable
    -- Match the revision shown to staff. A direct replacement request is an
    -- explicit decision even when the upload itself has not been rejected.
    left join lateral (select id,status,applicant_id,created_at,reviewed_at,checklist_item_id from ${tab("documents")}
      where application_id=r.application_id and document_type_id=r.document_type_id
        and (r.type='ADDITIONAL' or checklist_item_id=r.checklist_item_id)
      order by version desc,created_at desc,id desc limit 1) x on true
    where r.id=any($1::uuid[]) and r.application_id=$2 and r.status='OPEN' and r.fulfilled_document_id is null
      and ((r.type='REPLACEMENT' and x.checklist_item_id=i.id and x.created_at<=r.created_at
        and x.status in ('UPLOADED','UNDER_REVIEW','REJECTED','RESUBMISSION_REQUIRED','ACCEPTED')
        and (x.status not in ('ACCEPTED','UNDER_REVIEW') or
          (not $4 and (x.reviewed_at<r.created_at or (x.status='UNDER_REVIEW' and x.reviewed_at is null)))))
        or ($4 and r.type='ADDITIONAL' and x.id is null))
      and (not $4 or exists(select 1 from ${tab("notifications")} n where n.user_id=$3
        and n.type='DOCUMENT_REQUESTED' and n.application_id=r.application_id and n.document_request_id=r.id and n.agency_id=$5))
    order by i.sort_order,i.id`,[jobs.map(x=>x.source_id),summary.applicationId,j.recipient_id,remind,j.agency_id]);
  let requestId:string|undefined;
  const items:{traveller:string;document:string}[]=[];
  const includedSources:string[]=[];
  const t=copy(c.locale);
  for(const r of rows.rows){
    const person=r.applicant_id?travellers.find(v=>v.id===r.applicant_id):travellers.length===1?travellers[0]:null;
    if(!person?.initials)continue;
    const ambiguous=travellers.some(v=>v.id!==person.id&&v.initials===person.initials);
    const traveller=ambiguous?t("À identifier dans le dossier","Check the traveller in the case","تحقق من المسافر في الطلب"):person.initials;
    const configured=c.locale==="ar"?r.name_ar:c.locale==="fr"?r.name_fr:null;
    const document=configured?.trim()||localizedDocTypeName(r.code,r.name,c.locale);
    if(!document.trim())continue;
    if(remind){
      if(!r.eligible)return "waiting";
      requestId??=r.id;
      items.push({traveller,document});
      includedSources.push(r.id);
    }else if(type==="DOCUMENT_REQUESTED"&&r.type==="REPLACEMENT"&&r.document_id){
      if(!r.reason?.trim()||!r.document_id)continue;
      // A named, current file with an explicit OPEN replacement is actionable.
      // Unclassified instructions stay behind sign-in, never in the preview.
      const identified=replacement(r.reason,document,t);
      const reason=identified??{
        reason:t("Voir la consigne de l’équipe dans le dossier.","Review the team’s instructions in the application.","راجع تعليمات الفريق في الطلب."),
        expected:document+t(" · nouvelle version à déposer"," · upload a new version"," · ارفع نسخة جديدة")
      };
      const rules="PDF, JPEG, PNG, WEBP, DOC, DOCX · "+(MAX_UPLOAD_BYTES/1048576)+t(" Mo max."," MB max."," ميغابايت كحد أقصى");
      return {...c,type,guidanceInPortal:!identified,facts:{...summary,requestId:r.id,traveller,document,...reason,rules}};
    }
  }
  return type==="MISSING_DOCUMENTS"&&items.length&&requestId?{...c,type,includedSources,facts:{...summary,requestId,items}}:null;
}

type GroupMember={id:string;position:number;total:number;approved:boolean};
// A real group is a set of individually scoped applications. Do not derive a
// group from coincident names, destinations, documents or submission times.
async function members(j:Job,applicationId:string) {
  if(!j.agency_id||!groupEnabled())return;
  try{
    const {rows}=await pool.query<GroupMember>(`
      select a.id,m.position,g.member_count total,
        s.code='APPROVED' and s.is_terminal and a.decision_at is not null approved
      from ${tab("visa_request_group_members")} mine
      join ${tab("visa_request_groups")} g on g.id=mine.group_id and g.agency_id=mine.agency_id
      join ${tab("visa_request_group_members")} m on m.group_id=g.id and m.agency_id=g.agency_id
      join ${tab("applications")} a on a.id=m.application_id and a.agency_id=g.agency_id
      join ${tab("statuses")} s on s.id=a.status_id
      where mine.agency_id=$1 and mine.application_id=$2 and a.submitted_at is not null and not s.is_draft
        and (select count(*) from ${tab("applicants")} p where p.application_id=a.id)=1
      order by m.position limit $3`,[j.agency_id,applicationId,GROUP_MAX+1]);
    if(rows.length<GROUP_MIN||rows.length>GROUP_MAX||!rows.some(r=>r.id===applicationId)
      ||new Set(rows.map(r=>r.id)).size!==rows.length
      ||rows.some((r,i)=>r.total!==rows.length||r.position!==i+1))return;
    return rows;
  }catch{return;} // An optional roster cannot prevent the individual's receipt.
}

async function availability(j:Job,applicationId:string) {
  const roster=await members(j,applicationId);
  if(!roster?.some(m=>m.id===applicationId&&m.approved))return;
  try{
    const {getDecisionDocuments}=await import("@/lib/applications");
    let ready=1; // Own approval and file just verified by the caller.
    for(const row of roster){
      if(row.id===applicationId||!row.approved)continue;
      const files=await getDecisionDocuments(row.id);
      if(!files.some(file=>file.typeCode==="DECISION_VISA_APPROVAL"))return;
      ready++;
    }
    return {ready,total:roster.length};
  }catch{return;}
}

async function dossier(j:Job,jobs:Job[],c:Contact,canUpload=false):Promise<Projection>{
  if(!j.scope_id)return null;
  const a=await first<CaseRow>(`select a.id "applicationId",a.reference,a.country_name destination,
    country.iso2,a.visa_type_name visa,a.category_name formula,a.submitted_at,a.decision_at,s.code,s.is_terminal,s.name,s.name_fr,s.name_ar,
    (select r.id from ${tab("document_requests")} r
      join ${tab("checklist_items")} i on i.id=r.checklist_item_id and i.application_id=a.id and i.active
        and i.document_type_id=r.document_type_id
      join ${tab("document_types")} d on d.id=r.document_type_id and d.active and d.agency_uploadable and d.code not like 'DECISION%'
      where r.application_id=a.id and r.status='OPEN' and r.fulfilled_document_id is null
      order by i.required desc,r.created_at,r.id limit 1) request_id,
    exists(select 1 from ${tab("application_cancellation_requests")} x where x.application_id=a.id and x.status='PENDING') pending_cancellation
    from ${tab("applications")} a join ${tab("statuses")} s on s.id=a.status_id
    join ${tab("countries")} country on country.id=a.country_id
    where a.id=$1 and a.agency_id=$2 and a.submitted_at is not null and not s.is_draft`,[j.scope_id,j.agency_id]);
  if(!a)return null;
  const {applicationId,reference,visa}=a;
  const destination=countryName({name:a.destination,iso2:a.iso2},c.locale);
  const summary={applicationId,reference,destination,visa};
  const type=j.kind,t=copy(c.locale);
  if(type==="MESSAGE_POSTED"){
    // Only a matching read receipt for this recipient may suppress an alert.
    // A failed in-app notification must not swallow the only remaining alert.
    const posts=await db.select({id:communications.id,at:communications.createdAt}).from(communications)
      .innerJoin(users,eq(users.id,communications.authorId))
      .where(and(staffAudience(),inArray(communications.id,jobs.map(item=>item.source_id)),
        eq(communications.applicationId,applicationId),eq(communications.visibility,"AGENCY")));
    if(!posts.length)return null;
    const notice=(post:{id:string})=>messageNoticeId(post.id,j.recipient_id);
    const seen=new Set((await db.select({id:notifications.id}).from(notifications)
      .where(and(inArray(notifications.id,posts.map(notice)),eq(notifications.type,"MESSAGE_POSTED"),
        eq(notifications.applicationId,applicationId),eq(notifications.agencyId,j.agency_id!),
        eq(notifications.userId,j.recipient_id),isNotNull(notifications.readAt)))).map(n=>n.id));
    // Compare inside PostgreSQL. Neither the message nor the reason leaves
    // this query. Proximity alone, a similar phrase or another author cannot
    // silence the conversation. Never suppress an independent instruction.
    const repeated=await pool.query<{id:string}>(`
      select m.id from ${tab("communications")} m
      join ${tab("document_requests")} r on r.application_id=m.application_id
        and r.requested_by=m.author_id and r.type='REPLACEMENT' and r.status='OPEN'
        and r.fulfilled_document_id is null and r.created_at between m.created_at-interval '5 minutes' and m.created_at+interval '2 minutes'
        -- A textarea may submit CRLF and the composer LF for the same two
        -- lines. Preserve every other character, including line boundaries.
        and replace(trim(r.reason),chr(13)||chr(10),chr(10))
          = replace(trim(m.body),chr(13)||chr(10),chr(10))
      left join visa_os_mail.outbox o on o.source_id=r.id and o.scope_id=m.application_id
        and o.kind='DOCUMENT_REQUESTED' and o.state='accepted' and o.outcome in ('accepted','accepted_guidance')
        and o.agency_id=$3 and o.recipient_id=$4 and o.address_tag=$5
      where m.application_id=$1 and m.id=any($2::uuid[]) and m.visibility='AGENCY'
      group by m.id having count(*)=1 and count(o.source_id)=1`,[applicationId,posts.map(p=>p.id),j.agency_id,j.recipient_id,j.address_tag]);
    const covered=new Set(repeated.rows.map(row=>row.id));
    const unread=posts.filter(post=>!seen.has(notice(post))&&!covered.has(post.id)).sort((a,b)=>b.at.getTime()-a.at.getTime());
    if(!unread.length&&posts.every(p=>covered.has(p.id)))return "notice_covered";
    return unread[0]?{...c,type,includedSources:unread.map(post=>post.id),facts:{...summary,at:unread[0].at,count:unread.length}}:null;
  }
  if(type==="CANCELLATION_APPROVED"||type==="CANCELLATION_REFUSED"){
    const row=await first<{status:string;at:Date;reason:string}>(`select status,decided_at at,decision_reason reason from
      ${tab("application_cancellation_requests")} where id=$1 and application_id=$2 and decided_at is not null`,[j.source_id,applicationId]);
    if(!row)return null;
    if(type==="CANCELLATION_APPROVED"&&row.status==="APPROVED"&&a.code==="CANCELLED"&&a.is_terminal)
      return {...c,type,facts:{...summary,at:row.at,scope:t("Dossier complet","Entire application","الطلب بالكامل")}};
    if(type==="CANCELLATION_REFUSED"&&row.status==="REFUSED"&&row.reason&&a.code!=="CANCELLED")
      return {...c,type,facts:{...summary,at:row.at,reason:cancellationReason(row.reason,t),
        status:localizedStatusName(a.code,a.name,c.locale,a.name_fr,a.name_ar)}};
    return null;
  }
  // Initials are computed in PostgreSQL. No identity document, name, phone
  // number or travel data is loaded into the renderer.
  const travellers=(await pool.query<Traveller>(`select id,concat_ws(' ',
    upper(left(nullif(trim(first_name),''),1))||'.',upper(left(coalesce(nullif(trim(last_name),''),
      case when trim(first_name) ~ '[[:space:]]' then substring(trim(first_name) from '[^[:space:]]+$') end),1))||'.') initials
    from ${tab("applicants")} where application_id=$1 order by id`,[applicationId])).rows;
  if(!travellers.length)return null;
  if(type==="DOCUMENT_REQUESTED"||type==="MISSING_DOCUMENTS")
    return a.is_terminal||a.decision_at?null:a.pending_cancellation?"waiting":documents(j,jobs,c,summary,travellers);
  if(j.source_id!==applicationId)return null;
  if(type==="APPLICATION_SUBMITTED"||type==="FIRST_SUBMISSION"){
    if(a.is_terminal||a.decision_at)return null;
    if(type==="FIRST_SUBMISSION"&&!await first(`select 1 from visa_os_mail.first_submissions
      where agency_id=$1 and application_id=$2`,[j.agency_id,applicationId]))return null;
    const member=travellers.length===1?(await members(j,applicationId))?.find(v=>v.id===applicationId):undefined;
    const group=member?{position:member.position,total:member.total}:undefined;
    return {...c,type,facts:{...summary,at:a.submitted_at,group,formula:a.formula||undefined,travellers:travellers.length,
      ...(canUpload&&a.request_id&&!a.pending_cancellation
        ?{next:"documents" as const,requestId:a.request_id}
        :{next:a.code==="SUBMITTED"&&!a.pending_cancellation?"review" as const:"processing" as const})}};
  }
  if((type!=="APPLICATION_DECISION"&&type!=="VISA_READY")||!a.is_terminal||!a.decision_at||
      (a.code!=="APPROVED"&&a.code!=="REJECTED"))return null;
  const traveller=travellers.length===1?travellers[0]?.initials:undefined;
  const decision={...summary,at:a.decision_at};
  // The official document is scoped to an application, never to a group.
  // With multiple applicants its individual owner cannot be proven.
  if(a.code==="APPROVED"&&traveller){
    const {getDecisionDocuments}=await import("@/lib/applications");
    const files=await getDecisionDocuments(applicationId);
    if(files.some(f=>f.typeCode==="DECISION_VISA_APPROVAL"))
      return {...c,type:"VISA_READY",facts:{...decision,traveller,group:await availability(j,applicationId)}};
    if(type==="VISA_READY")return "waiting";
  }
  if(type==="VISA_READY")return null;
  return {...c,type,facts:{...decision,outcome:a.code,traveller}};
}

export async function projectMail(jobs:Job[]):Promise<Projection>{
  const j=jobs[0];
  if(!j||!mailAllowed(j.kind,j.kind==="TOPUP_REQUESTED"?"staff":"agency"))return null;
  const child=jobs[1];
  const combined=jobs.length===2&&j.kind==="CANCELLATION_APPROVED"&&child?.kind==="REFUND_CREDITED"&&child.parent_id===j.event_id;
  if(!combined&&jobs.length>1&&j.kind!=="MESSAGE_POSTED"&&j.kind!=="MISSING_DOCUMENTS")return null;
  if(jobs.some(other=>(other.kind!==j.kind&&!combined)||other.scope_id!==j.scope_id||other.agency_id!==j.agency_id||
    other.recipient_id!==j.recipient_id||other.address_tag!==j.address_tag))return null;
  if(j.kind==="REGISTRATION_RECEIVED")return registration(j);
  if((j.kind==="ACTIVATION_REMINDER"||j.kind==="MISSING_DOCUMENTS")&&await first(`select 1 from visa_os_mail.outbox
    where recipient_id=$1 and address_tag=$2 and agency_id=$3
      and ((outcome='delivery_rejected' and state='accepted') or
        (kind='ACTIVATION_REMINDER' and outcome='delivery_domain_unavailable' and state='cancelled')) limit 1`,
    [j.recipient_id,j.address_tag,j.agency_id]))return null;
  const p=await contact(j);
  if(!p)return null;
  const c:Contact={eventId:j.event_id,to:p.email,audience:"agency",locale:p.locale};
  if(combined&&child){
    const approval=await dossier(j,[j],c);
    if(!approval||typeof approval==="string"||approval.type!=="CANCELLATION_APPROVED")return null;
    if(!mailAllowed(child.kind,"agency"))return approval;
    const authorized=await contact(child);
    if(!authorized)return approval;
    const credit=await finance(child,authorized,c,j);
    if(!credit||typeof credit==="string"||credit.type!=="REFUND_CREDITED"||credit.facts.reference!==approval.facts.reference)return approval;
    const {at,currency,amount,ledgerReference}=credit.facts;
    return {...approval,facts:{...approval.facts,refund:{at,currency,amount,ledgerReference}}};
  }
  switch(j.kind){
    case "ACTIVATION":case "REGISTRATION_ACTIVATION":case "PASSWORD_RESET":case "ACTIVATION_REMINDER":
    case "ACCOUNT_READY":case "PASSWORD_CHANGED":return access(j,p,c);
    case "TOPUP_REQUESTED":case "WALLET_TOPUP_DECIDED":case "REFUND_CREDITED":return finance(j,p,c);
    default:return dossier(j,jobs,c,p.canUpload);
  }
}
