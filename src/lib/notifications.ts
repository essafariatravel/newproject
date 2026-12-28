import { and, inArray, sql } from "drizzle-orm";
import { agencyAudience,staffAudience } from "@/lib/notification-audience";
import { logEvent } from "@/lib/observability";
import { db } from "@/lib/db";
import { applications, notifications, users } from "@/db/schema";
import { sendOperationalNotificationEmail } from "@/lib/transactional-email";
import { scheduleDelivery } from "@/lib/notification-delivery";
import { dispatchStaffPush } from "@/lib/push-service";
import { vapidPublicKey } from "@/lib/web-push-crypto";

type NotificationType =
  | "APPLICATION_SUBMITTED"
  | "STATUS_CHANGED"
  | "DOCUMENTS_REQUIRED"
  | "DOCUMENT_REQUESTED"
  | "DOCUMENT_REJECTED"
  | "RESUBMISSION_REQUIRED"
  | "DOCUMENT_ACCEPTED"
  | "APPLICATION_COMPLETED"
  | "APPLICATION_DECISION"
  | "WALLET_ADJUSTED"
  | "APPLICATION_CREATED"
  | "APPLICATION_ASSIGNED"
  | "MESSAGE_POSTED"
  | "REGISTRATION_SUBMITTED"
  | "REGISTRATION_APPROVED"
  | "REGISTRATION_REJECTED"
  | "AGENCY_ONBOARDED"
  | "TOPUP_REQUESTED"
  | "WALLET_TOPUP_DECIDED"
  | "DOCUMENT_REQUEST_FULFILLED";

type Notice={
  type:NotificationType;
  title:string;
  body:string;
  link?:string|null;
  agencyId?:string|null;
  applicationId?:string|null;
  documentRequestId?:string|null;
  /** One opaque id per agency recipient for an exact conversation read receipt. */
  messageNoticeId?:(recipientId:string)=>string;
};

function audience(message:Notice){
  const staff=message.link?.startsWith("/admin/");
  const agency=message.link==="/portal"||message.link?.startsWith("/portal/");
  if(!staff&&(!agency||!message.agencyId))return sql`false`;
  const welcome=message.type==="REGISTRATION_APPROVED";
  const admin=welcome||message.type==="WALLET_TOPUP_DECIDED";
  if((admin||message.type==="WALLET_ADJUSTED")&&!agency)return sql`false`;
  if((message.type==="REGISTRATION_SUBMITTED"||message.type==="TOPUP_REQUESTED")&&!staff)return sql`false`;
  return and(staff?staffAudience():agencyAudience(message.agencyId!,{admin,welcome}),
    message.applicationId?sql`exists(select 1 from ${applications}
      where ${applications.id}=${message.applicationId} and ${applications.agencyId}=${message.agencyId??null})`:undefined);
}

function failed(stage:"lookup"|"persist"|"delivery"){
  logEvent({eventName:"notification.failed",severity:"error",classification:"BUSINESS_FAILURE",
    action:"notification",result:stage});
}

// Persist the in-app event after the business commit. Unknown errors in this
// independent transaction cannot turn a committed charge into a retry.
export async function notifyUsers(userIds:string[],payload:Notice):Promise<void>{
  const unique=[...new Set(userIds)];
  if(!unique.length)return;
  try{
    const saved=await db.transaction(async tx=>{
      const eligible=await tx.select({id:users.id,role:users.role}).from(users)
        .where(and(inArray(users.id,unique),audience(payload))).for("share");
      if(!eligible.length)return [];
      return tx.insert(notifications).values(eligible.map(({id,role})=>{
        // Agents may see the current balance but not adjustment details.
        const limited=role==="AGENCY_USER"&&payload.type==="WALLET_ADJUSTED";
        return {
          id:payload.type==="MESSAGE_POSTED" ? payload.messageNoticeId?.(id) : undefined,
          userId:id,agencyId:payload.agencyId??null,applicationId:payload.applicationId??null,
          documentRequestId:payload.documentRequestId??null,
          type:limited?"WALLET_BALANCE_CHANGED":payload.type,
          title:limited?"Balance updated":payload.title,
          body:limited?"Check the balance in your agency portal.":payload.body,
          link:limited?"/portal":payload.link??null,
        };
      })).returning({id:notifications.id,userId:notifications.userId,type:notifications.type});
    });
    if(!saved.length)return;
    const ids=saved.filter(row=>row.type===payload.type).map(row=>row.userId);
    if(!ids.length)return;
    // Recheck the audience after the response, even if the caller supplied
    // prefiltered IDs. The push service independently verifies its recipients.
    scheduleDelivery(async()=>{
        try{
          const recipients=await db.select({email:users.email,name:users.name}).from(users)
            .where(and(inArray(users.id,ids),audience(payload)));
          if(vapidPublicKey())await dispatchStaffPush(saved.map(row=>row.id)).catch(()=>failed("delivery"));
          for(let i=0;i<recipients.length;i+=4){
            const batch=await Promise.allSettled(recipients.slice(i,i+4).map(recipient=>
              sendOperationalNotificationEmail({type:payload.type,to:recipient.email,name:recipient.name,link:payload.link??null})));
            if(batch.some(r=>r.status==="rejected"))failed("delivery");
          }
        }catch{failed("delivery")}
    });
  }catch{failed("persist")}
}

export async function staffUserIds(roles?:string[]):Promise<string[]>{
  try{
    const rows=await db.select({id:users.id}).from(users).where(staffAudience(roles));
    return rows.map(r=>r.id);
  }catch{failed("lookup");return []}
}

export async function agencyUserIds(agencyId:string):Promise<string[]>{
  try{
    const rows=await db.select({id:users.id}).from(users).where(agencyAudience(agencyId));
    return rows.map(r=>r.id);
  }catch{failed("lookup");return []}
}
