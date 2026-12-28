import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs } from "@/db/schema";
import { qualifiedTable as tab } from "@/lib/database-schema";
import { lockIdentityState, currentAccountActor } from "@/lib/account-security";
import { AppError, type AuthUser } from "@/lib/types";
import { canReadMailActivity, mailProduction } from "./activity";

// No webhook and no mailbox permissions. A provider acceptance is immutable.
// A verified non-delivery is a separate outcome recorded by an authenticated
// owner using the dispatch ID from the original headers, never the address.
export async function recordDeliveryReview(actor:AuthUser,dispatch:string,mode:"permanent"|"corrected") {
  if(!mailProduction()||!canReadMailActivity(actor)||actor.role!=="SUPER_ADMIN")
    throw new AppError("FORBIDDEN","Not authorized");
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(dispatch)||
    (mode!=="permanent"&&mode!=="corrected"))return false;
  return db.transaction(async tx=>{
    await lockIdentityState(tx);
    const current=await currentAccountActor(tx,actor);
    if(current.role!=="SUPER_ADMIN"||!canReadMailActivity(current))throw new AppError("FORBIDDEN","Not authorized");
    const stop=mode==="permanent";
    const changed=await tx.execute(sql`update visa_os_mail.outbox o
      set outcome=${stop?"delivery_rejected":"delivery_resolved"}
      where coalesce(o.bundle_id,o.event_id)=${dispatch}::uuid
        and ${stop?sql`o.state='accepted' and o.outcome in ('accepted','accepted_guidance')`:
          sql`o.outcome in ('delivery_rejected','delivery_domain_unavailable')`}
      returning o.event_id`);
    if(!changed.rowCount)return false;
    if(stop){
      // Never move a sent/submitting job back to ready. A leased reminder
      // is additionally fenced during re-projection and during the send gate.
      await tx.execute(sql`update visa_os_mail.outbox j
        set state='cancelled',outcome='reminder_undeliverable',sealed_link=null,finished_at=clock_timestamp()
        from visa_os_mail.outbox stopped
        where coalesce(stopped.bundle_id,stopped.event_id)=${dispatch}::uuid and stopped.outcome='delivery_rejected'
          and j.agency_id=stopped.agency_id and j.recipient_id=stopped.recipient_id and j.address_tag=stopped.address_tag
          and j.kind in ('MISSING_DOCUMENTS','ACTIVATION_REMINDER') and j.state='ready'`);
      // A current reset that hard-bounced needs the same safe manual fallback
      // as a pre-submission failure. No older/reset/revoked request can reopen.
      await tx.execute(sql`update ${sql.raw(tab("account_recovery_requests"))} q
        set status='PENDING',resolved_at=null
        from visa_os_mail.outbox o
        join ${sql.raw(tab("account_access_tokens"))} t on t.id=o.source_id and t.user_id=o.recipient_id
        join ${sql.raw(tab("users"))} u on u.id=o.recipient_id and u.agency_id=o.agency_id
        join ${sql.raw(tab("agencies"))} a on a.id=u.agency_id and a.status='ACTIVE'
        where o.event_id=${dispatch}::uuid and o.kind='PASSWORD_RESET' and o.outcome='delivery_rejected'
          and q.id=o.scope_id and q.user_id=u.id and q.status='LINK_ISSUED' and q.resolved_by is null
          and t.purpose='PASSWORD_RESET' and t.used_at is null and t.expires_at>statement_timestamp()
          and t.credential_version=u.credential_version and u.status='ACTIVE' and not u.activation_pending
          and lower(trim(u.email))=q.identifier
          and not exists(select 1 from ${sql.raw(tab("account_recovery_requests"))} n
            where n.id<>q.id and n.user_id=q.user_id and (n.status='PENDING' or n.created_at>q.created_at))`);
    }
    // Author and envelope are opaque. Never store bounce text, contacts or tokens.
    await tx.insert(auditLogs).values({actorId:current.id,actorRole:current.role,entity:"mail_dispatch",entityId:dispatch,
      action:stop?"MAIL_BOUNCE_CONFIRMED":"MAIL_ADDRESS_REVIEWED"});
    return true;
  });
}
