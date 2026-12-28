// Insert only opaque pointers in the business transaction. The post-response
// callback merely wakes the same bounded worker used by the private schedule.
import {and,eq,sql} from "drizzle-orm";
import {drizzle} from "drizzle-orm/node-postgres";
import type {PoolClient} from "pg";
import {accountAccessTokens, agencies, agencyRegistrations, applications, statuses, users} from "@/db/schema";
import {generateSessionToken,hashToken} from "@/lib/crypto";
import type {IdentityTransaction} from "@/lib/account-security";
import {agencyAudience,staffAudience} from "@/lib/notification-audience";
import {scheduleDelivery} from "@/lib/notification-delivery";
import {mailAllowed, type AccessKind, type EventKind} from "./gmail.mjs";
import {addressTag,eventKey,sealLink} from "./secrets";

type Tx = Pick<IdentityTransaction,"execute"|"select"|"insert"> | PoolClient;
type Account = {agencyId:string;userId:string};
type LinkEvent = Account & {kind:AccessKind;sourceId:string;token:string;issuedAt:Date;recoveryId?:string};
type MailEvent = LinkEvent
  | {kind:"REGISTRATION_RECEIVED";sourceId:string}
  | (Account & {kind:"ACCOUNT_READY"|"PASSWORD_CHANGED";version:number})
  | {kind:"TOPUP_REQUESTED"|"WALLET_TOPUP_DECIDED";sourceId:string;agencyId:string}
  | {kind:"REFUND_CREDITED";sourceId:string;agencyId:string;cancellationId?:string}
  | {kind:"APPLICATION_SUBMITTED"|"APPLICATION_DECISION"|"CANCELLATION_APPROVED"|"CANCELLATION_REFUSED"|"MESSAGE_POSTED";agencyId:string;sourceId:string;applicationId:string}
  | {kind:"DOCUMENT_REQUESTED"|"MISSING_DOCUMENTS";agencyId:string;sourceId:string;applicationId:string;openedAt:Date};
export const financeRoles = ["SUPER_ADMIN","ACCOUNTING"] as const;
// Deliberately distinct from the private mail event. No message text or
// approximate timestamp match is needed to honour a read in the portal.
export const messageNoticeId=(messageId:string,userId:string)=>eventKey("inbox-message",messageId,userId);
const isAgency = (kind:string) => kind!=="TOPUP_REQUESTED";
const writer=(tx:Tx)=>"execute" in tx ? tx : drizzle(tx);
export function canSendActivation(kind:AccessKind="REGISTRATION_ACTIVATION") {
  return mailAllowed(kind,"agency");
}

export async function channelOpen(tx:Tx,kind:AccessKind) {
  if(!canSendActivation(kind))return false;
  // An independent hold restores manual issuance without a rebuild.
  const result=await writer(tx).execute(sql`select 1 from visa_os_mail.control where singleton and not hold`);
  return result.rowCount===1;
}

export async function inviteNewAccount(tx:IdentityTransaction,user:typeof users.$inferSelect,actorId:string) {
  if(!user.agencyId||!user.activationPending||!canSendActivation("ACTIVATION"))return;
  const token=generateSessionToken();
  const [row]=await tx.insert(accountAccessTokens).values({
    userId:user.id,tokenHash:hashToken(token),credentialVersion:user.credentialVersion,
    purpose:"ACTIVATION",expiresAt:new Date(Date.now()+86_400_000),createdBy:actorId,
  }).returning({id:accountAccessTokens.id,at:accountAccessTokens.createdAt});
  await recordMail(tx,{kind:"ACTIVATION",sourceId:row!.id,userId:user.id,agencyId:user.agencyId,token,issuedAt:row!.at});
}

async function firstSubmission(tx:Tx,agencyId:string,applicationId:string) {
  // All submission paths lock the agency for the ledger. The unique row is
  // also a fence across concurrent transactions and first ever group entries.
  const result=await writer(tx).execute(sql`
    insert into visa_os_mail.first_submissions(agency_id,application_id)
    select ${agencyId}::uuid,${applicationId}::uuid
    where exists(select 1 from ${applications} where agency_id=${agencyId} and id=${applicationId} and submitted_at is not null)
      and not exists(select 1 from ${applications} h join ${statuses} s on s.id=h.status_id
        where h.agency_id=${agencyId} and h.id<>${applicationId} and (h.submitted_at is not null or not s.is_draft))
    on conflict do nothing returning 1`);
  return result.rowCount===1;
}

type Recipient={id:string;email:string;version:number|null};
async function recipients(tx:Tx,event:MailEvent):Promise<Recipient[]> {
  const db=writer(tx);
  if(event.kind==="REGISTRATION_RECEIVED") {
    const [r]=await db.select({id:agencyRegistrations.id,email:agencyRegistrations.email}).from(agencyRegistrations)
      .where(eq(agencyRegistrations.id,event.sourceId));
    return r?[{...r,version:null}]:[];
  }
  const targeted="userId" in event;
  const audience=event.kind==="TOPUP_REQUESTED"?staffAudience(financeRoles):
    agencyAudience(event.agencyId,{welcome:targeted,admin:["REFUND_CREDITED","WALLET_TOPUP_DECIDED"].includes(event.kind)});
  return db.select({id:users.id,email:users.email,version:users.credentialVersion}).from(users).where(and(audience,
    targeted?eq(users.id,event.userId):undefined,
    sql`exists(select 1 from ${agencies} where id=${event.agencyId} and status='ACTIVE')`));
}

export async function recordMail(tx:Tx,event:MailEvent) {
  try{return await registerIntent(tx,event);}
  catch{
    // Do not propagate adapter errors containing the statement or values.
    // A failure rolls back the transaction instead of losing the intent.
    throw Error("MAIL_INTENT_UNAVAILABLE");
  }
}
async function registerIntent(tx:Tx,event:MailEvent) {
  if(!mailAllowed(event.kind,isAgency(event.kind)?"agency":"staff"))return false;
  const db=writer(tx);
  const rows=await recipients(tx,event);
  if(!rows.length)return false;
  let kind:EventKind=event.kind;
  if(event.kind==="APPLICATION_SUBMITTED"&&await firstSubmission(tx,event.agencyId,event.applicationId))kind="FIRST_SUBMISSION";
  const agencyId="agencyId" in event?event.agencyId:null;
  const sourceId="sourceId" in event?event.sourceId:event.userId;
  const scope="applicationId" in event?event.applicationId:"recoveryId" in event?event.recoveryId:null;
  const version="version" in event?event.version:null;
  const token="token" in event?event.token:null;
  const at="issuedAt" in event?event.issuedAt:"openedAt" in event?event.openedAt:new Date();
  const due=new Date(at.getTime()+86_400_000);
  let inserted=false;
  const seen=new Set<string>();
  for(const r of rows) {
    if(version!==null&&version!==r.version)continue;
    const tag=addressTag(r.email);
    if(seen.has(tag))continue;
    seen.add(tag);
    const save=async (name:EventKind,parent:string|null,when:Date,secret:string|null)=>{
      const id=eventKey(name,sourceId,r.id,version);
      const encrypted=secret?sealLink(secret,id):null;
      // One short grace period, never extended by another post. The next
      // dispatch or scheduled pass can group unread posts in the same case.
      const available=name==="MESSAGE_POSTED"?new Date(when.getTime()+120_000):when;
      const result=await db.execute(sql`
        insert into visa_os_mail.outbox(event_id,kind,source_id,scope_id,agency_id,recipient_id,
          address_tag,credential_version,sealed_link,parent_id,due_at,available_at)
        select ${id}::uuid,${name},${sourceId}::uuid,${scope??null}::uuid,${agencyId}::uuid,${r.id}::uuid,
          ${tag},${r.version}::int,${encrypted},${parent}::uuid,${when}::timestamptz,${available}::timestamptz
        from visa_os_mail.control where singleton and started_at<=clock_timestamp()
        on conflict do nothing returning event_id`);
      // Both entries commit together. The second id remains the idempotency
      // key for this ledger row, but only the first can head the dispatch.
      if(result.rowCount===1&&event.kind==="REFUND_CREDITED"&&event.cancellationId){
        const primary=eventKey("CANCELLATION_APPROVED",event.cancellationId,r.id,null);
        await db.execute(sql`update visa_os_mail.outbox w set
            scope_id=a.scope_id,parent_id=a.event_id,bundle_id=a.event_id
          from visa_os_mail.outbox a
          where w.event_id=${id}::uuid and a.event_id=${primary}::uuid
            and a.kind='CANCELLATION_APPROVED' and a.source_id=${event.cancellationId}::uuid
            and a.state='ready' and a.attempts=0 and a.bundle_id is null
            and w.agency_id=a.agency_id and w.recipient_id=a.recipient_id and w.address_tag=a.address_tag`);
      }
      inserted ||= result.rowCount===1;
      return id;
    };
    const parent=await save(kind,null,kind==="MISSING_DOCUMENTS"?due:at,token);
    if(kind==="DOCUMENT_REQUESTED")await save("MISSING_DOCUMENTS",parent,due,null);
    if((kind==="ACTIVATION"||kind==="REGISTRATION_ACTIVATION") && mailAllowed("ACTIVATION_REMINDER","agency")) {
      // The 24-hour invitation has expired by then. Only offer a fresh request.
      await save("ACTIVATION_REMINDER",parent,due,kind==="ACTIVATION"?null:token);
    }
  }
  if(inserted&&kind!=="MISSING_DOCUMENTS"&&kind!=="MESSAGE_POSTED")scheduleDelivery(async()=>{
    try {const {runMailWorker}=await import("./worker");await runMailWorker(false);}
    catch {console.warn("[portal-mail] dispatch_unavailable");}
  });
  return inserted;
}
