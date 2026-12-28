import {randomUUID} from "node:crypto";
import type {PoolClient} from "pg";
import {pool} from "@/lib/db";
import {qualifiedTable as tab} from "@/lib/database-schema";
import {mailAllowed,sendGmail,type MailResult} from "./gmail.mjs";
import {TYPES,audienceFor} from "./messages/catalog.mjs";
import {checkRecipientDomain} from "./delivery-domain";
import {eventKey} from "./secrets";
import {projectMail,type Job,type PreparedMail} from "./facts";

type Outcome=MailResult|"waiting"|"obsolete"|"notice_covered"|"domain_recheck"|"delivery_domain_unavailable";
type Progress="accepted"|"failed"|"cancelled"|"uncertain"|"ready";
type Batch={rows:Job[];lease:string};
const reminders=["ACTIVATION_REMINDER","MISSING_DOCUMENTS"];
const enabled=()=>TYPES.filter(k=>mailAllowed(k,audienceFor(k)!));
const beforeSubmit=["auth_failed","reservation_failed","quota","disabled","throttled"];
const maxBatch=24;
const maxItems=40;

async function transaction<T>(fn:(c:PoolClient)=>Promise<T>){
  const c=await pool.connect();
  let broken=false;
  try{
    await c.query("begin");
    await c.query("set local statement_timeout='5s'");
    await c.query("set local lock_timeout='2s'");
    const value=await fn(c);
    await c.query("commit");
    return value;
  }catch{
    try{await c.query("rollback");}catch{broken=true;}
    throw Error("MAIL_DB_UNAVAILABLE");
  }finally{c.release(broken);}
}

// Preserve the reviewed manual path on failure. Serialize with account
// changes. An old attempt may never reopen a resolved or superseded request.
async function recovery(c:PoolClient,j:Job,accepted:boolean){
  if(j.kind!=="PASSWORD_RESET"||!j.scope_id)return;
  await c.query("select pg_advisory_xact_lock(1163087699)");
  await c.query(`update ${tab("account_recovery_requests")} q
    set status=case when $5 then 'LINK_ISSUED' else 'PENDING' end,
      resolved_at=case when $5 then clock_timestamp() else null end
    where q.id=$1 and q.user_id=$2 and q.resolved_by is null
      and q.status=case when $5 then 'PENDING' else 'LINK_ISSUED' end
      and exists(select 1 from ${tab("account_access_tokens")} t join ${tab("users")} u on u.id=t.user_id
        join ${tab("agencies")} a on a.id=u.agency_id and a.status='ACTIVE'
        where t.id=$3 and t.user_id=$2 and u.agency_id=$4 and u.status='ACTIVE' and t.used_at is null
          and t.purpose='PASSWORD_RESET' and t.credential_version=u.credential_version
          and lower(trim(u.email))=q.identifier and not u.activation_pending)
      and not exists(select 1 from ${tab("account_recovery_requests")} n where n.id<>q.id and n.user_id=q.user_id
        and (n.status='PENDING' or n.created_at>q.created_at))`,
    [j.scope_id,j.recipient_id,j.source_id,j.agency_id,accepted]);
}

async function maintain(scheduled:boolean){
  await transaction(async c=>{
    if(scheduled)await c.query("update visa_os_mail.control set last_tick_at=clock_timestamp(),ticks=ticks+1 where singleton");
    if(scheduled){
      // Retire obsolete reminders while their due date is still in the future.
      // A used invitation is different from a manual invitation that merely
      // expired. The latter still merits its one safe request route.
      await c.query(`with obsolete as (
        select j.event_id from visa_os_mail.outbox j join visa_os_mail.control ctl on ctl.singleton
        where not ctl.hold and j.recorded_at>=ctl.started_at and j.state='ready' and j.due_at>statement_timestamp()
          and j.bundle_id is null and (
          (j.kind='ACTIVATION_REMINDER' and exists(
            select 1 from ${tab("users")} u where u.id=j.recipient_id and u.agency_id=j.agency_id
              and (not u.activation_pending or u.credential_version<>j.credential_version)))
          or (j.kind='MISSING_DOCUMENTS' and exists(
            select 1 from ${tab("document_requests")} r where r.id=j.source_id and r.application_id=j.scope_id
              and (r.status<>'OPEN' or r.fulfilled_document_id is not null))))
        order by j.due_at,j.event_id limit 100 for update of j skip locked)
        update visa_os_mail.outbox j set state='cancelled',outcome='resolved_before_due',sealed_link=null,
          finished_at=clock_timestamp() from obsolete o where o.event_id=j.event_id`);
    }
    const expired=await c.query<Job>(`with expired as (
      select event_id from visa_os_mail.outbox where state='submitting' and lease_until<=clock_timestamp()
        order by lease_until limit 100 for update skip locked)
      update visa_os_mail.outbox j set state='uncertain',outcome='lost_reply',sealed_link=null,
        finished_at=clock_timestamp(),lease_id=null,lease_until=null
      from expired e where j.event_id=e.event_id returning j.*`);
    for(const j of expired.rows)await recovery(c,j,false);
    // Only jobs which have never crossed the submit fence may be reclaimed.
    await c.query(`update visa_os_mail.outbox set state='ready',outcome='interrupted',lease_id=null,
      lease_until=null,available_at=clock_timestamp() where state='leased' and lease_until<=clock_timestamp()`);
  });
}

async function take(kinds:readonly string[]):Promise<Batch|null>{
  return transaction(async c=>{
    // The lock protects just the bundle construction, never OAuth or Gmail.
    await c.query("select pg_advisory_xact_lock(1447646017,20261229)");
    const selected=await c.query<Job&{bundle_id:string|null}>(`
      select j.* from visa_os_mail.outbox j cross join visa_os_mail.control ctl
      where not ctl.hold and j.recorded_at>=ctl.started_at and j.state='ready'
        and j.available_at<=statement_timestamp() and j.due_at<=statement_timestamp()
        and j.kind=any($1::text[]) and (ctl.reminders or not (j.kind=any($2::text[])))
        and (j.bundle_id is null or j.bundle_id=j.event_id)
        and (j.kind<>'MISSING_DOCUMENTS' or not exists(
          select 1 from visa_os_mail.outbox parent where parent.event_id=j.parent_id
          and (parent.state in ('ready','leased','submitting') or
            (parent.state in ('accepted','uncertain') and parent.finished_at>statement_timestamp()-interval '24 hours'))))
      order by j.available_at,j.recorded_at,j.event_id limit 1 for update of j skip locked`,[kinds,reminders]);
    const j=selected.rows[0];
    if(!j)return null;
    const lease=randomUUID();
    const ids=[j.event_id];
    if(j.kind==="MISSING_DOCUMENTS"||j.kind==="MESSAGE_POSTED"){
      // Keep a retry's original membership. On the first pass, fold in new
      // posts from this very conversation, including those in the grace window.
      const siblings=await c.query<{event_id:string}>(`
        select j.event_id from visa_os_mail.outbox j where j.state='ready' and j.kind=$8
        and j.event_id<>$1 and j.scope_id=$2 and j.recipient_id=$3 and j.agency_id=$4 and j.address_tag=$5
        and j.bundle_id is not distinct from $6::uuid and j.due_at<=statement_timestamp()
        and (j.available_at<=statement_timestamp() or (j.kind='MESSAGE_POSTED' and j.attempts=0 and j.bundle_id is null))
        and (j.kind<>'MISSING_DOCUMENTS' or not exists(
          select 1 from visa_os_mail.outbox parent where parent.event_id=j.parent_id
          and (parent.state in ('ready','leased','submitting') or
            (parent.state in ('accepted','uncertain') and parent.finished_at>statement_timestamp()-interval '24 hours'))))
        order by j.due_at,j.event_id limit $7 for update`,[j.event_id,j.scope_id,j.recipient_id,j.agency_id,j.address_tag,j.bundle_id,maxItems-1,j.kind]);
      ids.push(...siblings.rows.map(r=>r.event_id));
    }
    if(j.kind==="CANCELLATION_APPROVED"){
      const refund=await c.query<{event_id:string}>(`
        select event_id from visa_os_mail.outbox where state='ready' and kind='REFUND_CREDITED'
        and bundle_id=$1 and parent_id=$1 and scope_id=$2 and recipient_id=$3 and agency_id=$4 and address_tag=$5
        for update`,[j.event_id,j.scope_id,j.recipient_id,j.agency_id,j.address_tag]);
      if(refund.rows.length>1)throw Error("AMBIGUOUS_REFUND");
      ids.push(...refund.rows.map(r=>r.event_id));
    }
    const {rows}=await c.query<Job>(`update visa_os_mail.outbox set state='leased',bundle_id=$1,
        lease_id=$2,lease_until=clock_timestamp()+interval '2 minutes',attempts=attempts+1
      where event_id=any($3::uuid[]) and state='ready' returning *`,[j.event_id,lease,ids]);
    if(rows.length!==ids.length)throw Error("CLAIM_RACE");
    rows.sort((a,b)=>ids.indexOf(a.event_id)-ids.indexOf(b.event_id));
    return {rows,lease};
  });
}

function resolution(j:Job,result:Outcome):{state:Progress;delay:number}{
  const terminal=(state:Progress)=>({state,delay:0});
  if(result==="accepted")return terminal("accepted");
  if(result==="unknown"||result==="duplicate")return terminal("uncertain");
  if(result==="domain_recheck")return {state:"ready",delay:60};
  if(result==="notice_covered"||result==="obsolete"||result==="blocked"||result==="expired")return terminal("cancelled");
  if(result==="waiting"){
    // Recheck the verified inventory on the next scheduled pass, without
    // contacting OAuth or taking a reservation while a file is unavailable.
    return {state:"ready",delay:14*60};
  }
  if(beforeSubmit.includes(result)&&j.attempts<(result==="quota"?120:12)){
    const delay=result==="quota"?900:Math.min(3600,60*2**Math.min(j.attempts-1,6));
    return {state:"ready",delay};
  }
  return terminal("failed");
}
async function finish({rows,lease}:Batch,result:Outcome,mail:PreparedMail|null){
  const j=rows[0]!;
  const {state,delay}=resolution(j,result);
  return transaction(async c=>{
    const updated=await c.query(`update visa_os_mail.outbox set state=$2,outcome=$3,lease_id=null,lease_until=null,
      sealed_link=case when $2='ready' then sealed_link else null end,
      available_at=case when $2='ready' then statement_timestamp()+$4::int*interval '1 second' else available_at end,
      finished_at=case when $2='ready' then null else clock_timestamp() end
      where lease_id=$1 and state in ('leased','submitting') and bundle_id=$5 returning event_id`,
      [lease,state,state==="accepted"&&mail?.guidanceInPortal?"accepted_guidance":result,delay,j.event_id]);
    if(updated.rowCount!==rows.length)throw Error("LEASE_LOST");
    if(result==="delivery_domain_unavailable"){
      // Only related, unsent reminders. Never suppress another user at the
      // same domain, and never mark another operation as sent or replay it.
      await c.query(`update visa_os_mail.outbox set state='cancelled',outcome='reminder_undeliverable',
          sealed_link=null,finished_at=clock_timestamp()
        where parent_id=any($1::uuid[]) and recipient_id=$2 and address_tag=$3
          and agency_id=$4 and state='ready' and bundle_id is null and kind in ('ACTIVATION_REMINDER','MISSING_DOCUMENTS')`,
        [rows.map(r=>r.event_id),j.recipient_id,j.address_tag,j.agency_id]);
    }
    if(state==="accepted"&&mail?.includedSources){
      // The reservation identifies the envelope, even if the oldest entry
      // was read or fulfilled during OAuth. Count only its actual contents.
      await c.query(`update visa_os_mail.outbox set state='cancelled',outcome='obsolete'
        where event_id=any($1::uuid[]) and bundle_id=$2 and kind in ('MESSAGE_POSTED','MISSING_DOCUMENTS')
          and not (source_id=any($3::uuid[]))`,[rows.map(row=>row.event_id),j.event_id,mail.includedSources]);
    }
    if(state==="accepted"&&mail?.type==="CANCELLATION_APPROVED"&&!mail.facts.refund&&rows.length===2){
      // For instance, an admin became an agent before the final read. Never
      // count a suppressed financial detail as a delivered credit receipt.
      await c.query(`update visa_os_mail.outbox set state='cancelled',outcome='obsolete'
        where event_id=$1 and parent_id=$2 and kind='REFUND_CREDITED'`,[rows[1]!.event_id,j.event_id]);
    }
    if(result!=="waiting")await recovery(c,j,state==="accepted");
    // A simultaneous positive decision and verified download was already
    // delivered as a single 14. Only a real, accepted 08 can arm this follow-up.
    if(state==="accepted"&&mail?.type==="APPLICATION_DECISION"&&mail.facts.outcome==="APPROVED"&&mail.facts.traveller){
      const id=eventKey("VISA_READY",j.source_id,j.recipient_id,null);
      await c.query(`insert into visa_os_mail.outbox(event_id,kind,source_id,scope_id,agency_id,recipient_id,
          address_tag,credential_version,parent_id,due_at,available_at)
        select $1,'VISA_READY',source_id,scope_id,agency_id,recipient_id,address_tag,credential_version,event_id,
          statement_timestamp(),statement_timestamp()+interval '1 minute'
        from visa_os_mail.outbox where event_id=$2 and state='accepted' on conflict do nothing`,[id,j.event_id]);
    }
    return state;
  });
}
async function dispatch(batch:Batch){
  let current:PreparedMail|null=null;
  let result:Outcome;
  try{
    const input=await projectMail(batch.rows);
    if(!input||typeof input==="string")result=input??"obsolete";
    else if(await checkRecipientDomain(input.to)){
      // Persist the first negative and use a separate worker pass to confirm.
      // No reservation or OAuth request has been made for this check.
      result=batch.rows[0]?.outcome==="domain_recheck"?"delivery_domain_unavailable":"domain_recheck";
    }
    else{
      result=await sendGmail(pool,input,{lease:batch.lease,confirm:async()=>{
        const fresh=await projectMail(batch.rows);
        current=typeof fresh==="string"?null:fresh;
        return current;
      }});
    }
  }catch{
    // Never turn an unclassified exception into a blind retry across a
    // possible network boundary. The persistent fence makes that decision.
    const r=await pool.query("select state from visa_os_mail.outbox where lease_id=$1 limit 1",[batch.lease]);
    result=r.rows[0]?.state==="leased"?"reservation_failed":"unknown";
  }
  const state=await finish(batch,result,current);
  return {state,result};
}

export async function runMailWorker(scheduled:boolean){
  const stats={claimed:0,accepted:0,failed:0,uncertain:0,cancelled:0,ready:0};
  const kinds=enabled();
  if(!kinds.length)return stats;
  const start=Date.now();
  await maintain(scheduled);
  while(stats.claimed<(scheduled?maxBatch:6)&&Date.now()-start<(scheduled?35000:12000)){
    const batch=await take(kinds);
    if(!batch)break;
    stats.claimed++;
    const {state,result}=await dispatch(batch);
    stats[state]++;
    if(["auth_failed","throttled","quota","reservation_failed","unknown"].includes(result))break;
  }
  return stats;
}
