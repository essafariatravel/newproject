import "server-only";
import { pool } from "@/lib/db";
import { qualifiedTable as tab } from "@/lib/database-schema";
import { hasPermission } from "@/lib/rbac";
import { AppError, type AuthUser } from "@/lib/types";
import { mailEnvironment } from "./mail-runtime.mjs";
import { gmailReadiness } from "./gmail.mjs";

export function canReadMailActivity(user:AuthUser){
  return !user.agencyId && (user.role==="SUPER_ADMIN" || user.role==="ADMIN") &&
    user.userStatus==="ACTIVE" && !user.mfaPending && !user.mustChangePassword &&
    hasPermission(user,"admin.access") && hasPermission(user,"reports.view") && hasPermission(user,"audit.view");
}
export function mailProduction(){
  const env=mailEnvironment();
  return env.VERCEL_ENV==="production" && env.DATABASE_SCHEMA==="visa_os" &&
    (!env.VERCEL_TARGET_ENV||env.VERCEL_TARGET_ENV==="production") &&
    env.VERCEL_GIT_COMMIT_REF!=="codex/isolated-clean-preview-gmail-20261227" &&
    !Object.keys(env).some(key=>key.startsWith("VISA_OS_MAIL_PREVIEW_"));
}
export type CaseCategory="permanent"|"ambiguous"|"temporary"|"guidance"|"rejected"|"configuration";
export type Incident={
  category:CaseCategory; kind:string; ref:string; at:string; href:string|null;
  team:"visa"|"accounts"|"finance"|"technical"; correctable:boolean;
};
export type MailActivity={
  sample:boolean; active:boolean; reminders:boolean; now:string; tick:string|null;
  reserved:number; accepted:number; failed:number; rejections:number; uncertain:number;
  retries:number; grouped:number; covered:number; duplicates:number; backlog:number;
  scheduled:number; reminded:number; retired:number; pendingReview:number|null;
  docs:number|null; activation:number|null; issues:number; incidents:Incident[];
};
interface Row extends Omit<MailActivity,"sample"|"incidents"|"active">{
  hold:boolean; incidents: (Omit<Incident,"href"|"team">&{
    agency:string|null; recipient:string; source:string; scope:string|null
  })[];
};

// A single consistent snapshot. Never fetch addresses, sealed links, file names,
// notes, wallet amounts or message contents. One envelope may cover many events.
const snapshot=()=>`
with jobs as (
  select event_id,kind,source_id,scope_id,agency_id,recipient_id,credential_version,address_tag,
    parent_id,coalesce(bundle_id,event_id) envelope,recorded_at,due_at,available_at,
    state,outcome,finished_at,attempts
  from visa_os_mail.outbox
  where recorded_at>=statement_timestamp()-interval '30 days'
    or finished_at>=statement_timestamp()-interval '24 hours' or state in ('ready','leased','submitting')
), recent as (
  select * from jobs where finished_at>=statement_timestamp()-interval '24 hours'
), accepted as (select * from recent where state='accepted'),
duplicates as (
  select count(*)-1 n from accepted
  group by kind,source_id,recipient_id,credential_version having count(*)>1
), events as (
  select distinct source_id,kind from accepted
  where kind in ('DOCUMENT_REQUESTED','ACTIVATION','REGISTRATION_ACTIVATION')
), durations as (
  select 'docs' channel,extract(epoch from (r.fulfilled_at-r.created_at)) elapsed
    from events e join ${tab("document_requests")} r on r.id=e.source_id
    where e.kind='DOCUMENT_REQUESTED' and r.status='FULFILLED' and r.fulfilled_at>=r.created_at
  union all
  select 'access',extract(epoch from (t.used_at-t.created_at))
    from events e join ${tab("account_access_tokens")} t on t.id=e.source_id
    where e.kind='ACTIVATION' and t.purpose='ACTIVATION' and t.used_at>=t.created_at
  union all
  select 'access',extract(epoch from (t.used_at-t.created_at))
    from events e join ${tab("account_activation_tokens")} t on t.id=e.source_id
    where e.kind='REGISTRATION_ACTIVATION' and t.purpose='AGENCY_ADMIN_ACTIVATION' and t.used_at>=t.created_at
), flagged as (
  select distinct on (case when j.outcome='accepted_guidance' then j.source_id else j.envelope end) j.envelope ref,j.kind,j.agency_id agency,j.recipient_id recipient,
    j.source_id source,j.scope_id scope,coalesce(j.finished_at,j.recorded_at) at,
    coalesce(j.outcome in ('delivery_rejected','delivery_domain_unavailable'),false) correctable,
    case when j.outcome in ('delivery_rejected','delivery_domain_unavailable') then 'permanent'
      when j.state='uncertain' then 'ambiguous'
      when j.outcome='accepted_guidance' then 'guidance'
      when j.state='ready' then 'temporary'
      when j.outcome='rejected' then 'rejected' else 'configuration' end category
  from jobs j
  where (j.state in ('failed','uncertain') and j.outcome is distinct from 'delivery_resolved')
    or j.outcome in ('delivery_rejected','delivery_domain_unavailable')
    or (j.state='ready' and j.attempts>0 and j.outcome is distinct from 'waiting')
    or (j.outcome='accepted_guidance' and exists(
      select 1 from ${tab("document_requests")} r where r.id=j.source_id and r.application_id=j.scope_id and r.status='OPEN'))
  order by (case when j.outcome='accepted_guidance' then j.source_id else j.envelope end),
    (j.event_id=j.envelope) desc,j.event_id
)
select statement_timestamp() "now",last_tick_at tick,hold,reminders,
  (select count(*)::int from visa_os_mail.portal_send_reservations
    where reserved_at>statement_timestamp()-interval '24 hours') reserved,
  (select count(distinct envelope)::int from accepted) accepted,
  (select count(distinct envelope)::int from recent where state='failed') failed,
  -- The original confirmed bounce was recorded on its cancelled reminder.
  -- V3 DNS exclusions use state failed, and are never post-acceptance bounces.
  (select count(distinct a.envelope)::int from accepted a
    where a.outcome in ('delivery_rejected','delivery_resolved') or exists(
      select 1 from jobs child where child.parent_id=a.event_id and child.state='cancelled'
        and child.outcome in ('delivery_domain_unavailable','delivery_resolved')
        and child.kind='ACTIVATION_REMINDER' and child.recipient_id=a.recipient_id
        and child.agency_id=a.agency_id and child.address_tag=a.address_tag)) rejections,
  (select count(distinct envelope)::int from recent where state='uncertain') uncertain,
  (select count(distinct envelope)::int from jobs where state='ready' and attempts>0 and outcome is distinct from 'waiting') retries,
  (select (count(*)-count(distinct envelope))::int from accepted) grouped,
  (select count(*)::int from recent where outcome='notice_covered') covered,
  (select coalesce(sum(n),0)::int from duplicates) duplicates,
  (select count(distinct envelope)::int from jobs where state='ready' and due_at<=statement_timestamp()
     and available_at<=statement_timestamp()) backlog,
  (select count(*)::int from jobs where kind in ('MISSING_DOCUMENTS','ACTIVATION_REMINDER')
     and state='ready' and due_at>statement_timestamp()) scheduled,
  (select count(distinct envelope)::int from accepted where kind in ('MISSING_DOCUMENTS','ACTIVATION_REMINDER')) reminded,
  (select count(*)::int from recent where state='cancelled' and kind in ('MISSING_DOCUMENTS','ACTIVATION_REMINDER')) retired,
  case when $1::boolean then (select count(*)::int from ${tab("account_recovery_requests")} r
    join ${tab("users")} u on u.id=r.user_id where r.status='PENDING' and u.agency_id is not null)
    else null end "pendingReview",
  (select round(percentile_cont(0.5) within group(order by elapsed))::int from durations where channel='docs') docs,
  (select round(percentile_cont(0.5) within group(order by elapsed))::int from durations where channel='access') activation,
  (select count(*)::int from flagged) issues,
  coalesce((select json_agg(f) from (select * from flagged order by at desc,ref limit 40) f),'[]'::json) incidents
from visa_os_mail.control where singleton`;

function incident(row:Row["incidents"][number],actor:AuthUser):Incident{
  const {ref,category,kind,at,correctable}=row;
  const finance=kind==="TOPUP_REQUESTED"||kind==="WALLET_TOPUP_DECIDED"||kind==="REFUND_CREDITED";
  const access=["REGISTRATION_RECEIVED","ACTIVATION_REMINDER","ACTIVATION","PASSWORD_RESET","PASSWORD_CHANGED","REGISTRATION_ACTIVATION","ACCOUNT_READY"].includes(kind);
  const team=category==="temporary"||category==="ambiguous"||category==="configuration"?"technical":
    category==="permanent"||access?"accounts":finance?"finance":"visa";
  let href:string|null=null;
  if(kind==="REGISTRATION_RECEIVED"&&hasPermission(actor,"registrations.view"))
    href="/admin/registrations/"+row.source;
  else if(team==="accounts"&&row.agency&&hasPermission(actor,"users.view"))
    href="/admin/users?view="+(kind==="TOPUP_REQUESTED"?"staff":"agency&agency="+row.agency)+"&focusId="+row.recipient;
  else if(team==="visa"&&row.scope&&hasPermission(actor,"applications.view.all"))
    href="/admin/applications/"+row.scope+(category==="guidance"?"?tab=documents":"");
  else if(team==="finance"&&hasPermission(actor,"wallet.view.all"))href="/admin/billing";
  return {ref,category,kind,at,team,href,correctable};
}

export async function readMailActivity(actor:AuthUser):Promise<MailActivity|null>{
  if(!canReadMailActivity(actor))throw new AppError("FORBIDDEN","Not authorized");
  if(!mailProduction()){
    const env=mailEnvironment();
    if(env.VERCEL_ENV==="production")return null;
    // This example has no connection to either mail schema.
    return {
      sample:true,active:false,reminders:false,now:"2026-12-28T11:05:00Z",tick:"2026-12-28T11:00:00Z",
      reserved:56,accepted:54,failed:1,rejections:0,uncertain:0,retries:1,grouped:9,covered:2,duplicates:0,
      backlog:0,scheduled:8,reminded:3,retired:6,pendingReview:null,docs:3540,activation:1020,issues:2,
      incidents:[
        {ref:"EX-012",at:"2026-12-28T10:53:00Z",kind:"ACTIVATION",team:"accounts",category:"permanent",href:null,correctable:false},
        {ref:"EX-013",at:"2026-12-28T10:40:00Z",kind:"DOCUMENT_REQUESTED",team:"technical",category:"temporary",href:null,correctable:false}
      ]
    };
  }
  try{
    const {rows:[row]}=await pool.query<Row>(snapshot(),[actor.role==="SUPER_ADMIN"]);
    if(!row)return null;
    const {hold,incidents,...rest}=row;
    return {...rest,now:new Date(row.now).toISOString(),tick:row.tick&&new Date(row.tick).toISOString(),
      active:!hold&&gmailReadiness(mailEnvironment()).ready,sample:false,
      incidents:incidents.map(item=>incident(item,actor))};
  }catch{return null;} // Do not present database failure as zero incidents.
}
