// Server-only. All public actions must commit before invoking these hooks.
import { mailEnvironment } from "./mail-runtime.mjs";
// The email transport receives only the resolved address, template and (for access) a single-use path.
import { createHash } from "node:crypto";
import { after } from "next/server";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { db, pool } from "@/lib/db";
import { hashToken } from "@/lib/crypto";
import { accountAccessTokens, accountActivationTokens, agencyRegistrations, agencies,
  agencyRegistrationFollowupTokens, agencyRegistrationRequests, accountRecoveryRequests,
  applicationPriceAdjustments, applications, documentRequests, notifications, users } from "@/db/schema";
import { gmailReadiness, sendGmail, type AccessKind, type UpdateKind, type PortalMail } from "./gmail.mjs";
import { notificationAudience } from "./routing.mjs";

type Gate = "VISA_OS_GMAIL_ACCESS" | "VISA_OS_GMAIL_UPDATES";
const staffRoles = ["SUPER_ADMIN","ADMIN","VISA_AGENT","ACCOUNTING"];
const agencyRoles = ["AGENCY_ADMIN","AGENCY_USER"];
const activeOwner = and(eq(users.status,"ACTIVE"),eq(agencies.status,"ACTIVE"),inArray(users.role,agencyRoles));
const approved = and(eq(agencyRegistrations.agencyId,agencies.id),eq(agencyRegistrations.status,"APPROVED"));
function enabled(flag: Gate) {
  return mailEnvironment().VERCEL_ENV === "production" && mailEnvironment()[flag] === "1" && gmailReadiness().ready;
}
export function canSendActivation() { return enabled("VISA_OS_GMAIL_ACCESS"); }

function background(flag: Gate, task: () => Promise<void>) {
  if (!enabled(flag)) return;
  try {
    after(async () => {
      try { if (enabled(flag)) await task(); }
      catch { console.warn("[portal-mail] dispatch_unavailable"); }
    });
  } catch { console.warn("[portal-mail] no_request_context"); }
}

// Namespace events that do not already have a distinct notification ID.
// No address, token, file name or free text is included.
function key(type: string, ...parts: (string|number)[]) {
  const h = createHash("sha256").update(JSON.stringify(["visa-mail-v1",type,...parts])).digest("hex");
  return [h.slice(0,8), h.slice(8,12), "8"+h.slice(13,16), "a"+h.slice(17,20), h.slice(20,32)].join("-");
}
async function deliver(input: PortalMail) {
  try {
    const result = await sendGmail(pool, input);
    if (result !== "accepted" && result !== "duplicate") console.warn("[portal-mail]", {type:input.type,result});
  } catch { console.warn("[portal-mail] dispatch_unavailable"); }
}

// Limit concurrency on grouped submissions. A slow delivery never blocks a business action.
async function sendBatch(inputs: PortalMail[]) {
  const unique = [...new Map(inputs.map(m=>[m.eventId,m])).values()];
  for(let i=0;i<unique.length;i+=3) await Promise.all(unique.slice(i,i+3).map(deliver));
}

export function queueGmailUpdates(eventIds: string[]) {
  if (!eventIds.length) return;
  background("VISA_OS_GMAIL_UPDATES", async () => {
    const rows = await db.select({
      eventId:notifications.id, type:notifications.type, userId:users.id, to:users.email,
      role:users.role, owner:users.agencyId, pending:users.activationPending, status:users.status,
      agencyId:notifications.agencyId, applicationId:notifications.applicationId, link:notifications.link,
      agencyStatus:agencies.status, caseOwner:applications.agencyId, decidedAt:applications.decisionAt,
      assigned:applications.assignedTo, requestStatus:documentRequests.status, locale:agencyRegistrations.locale,
    }).from(notifications)
      .innerJoin(users,eq(users.id,notifications.userId))
      .leftJoin(agencies,eq(agencies.id,notifications.agencyId))
      .leftJoin(applications,eq(applications.id,notifications.applicationId))
      .leftJoin(documentRequests,and(eq(documentRequests.id,notifications.documentRequestId),
        eq(documentRequests.applicationId,applications.id)))
      .leftJoin(agencyRegistrations,approved)
      .where(and(inArray(notifications.id,eventIds),eq(users.status,"ACTIVE")));
    const messages: PortalMail[] = [];
    for (const r of rows) {
      const audience = notificationAudience(r);
      if (!audience || (audience === "staff" && mailEnvironment().VISA_OS_GMAIL_STAFF !== "1")) continue;
      messages.push({type:r.type as UpdateKind, eventId:r.eventId, to:r.to,
        ...(audience === "staff" ? {audience:"staff" as const,locale:"fr"} : {locale:r.locale ?? "fr"})});
    }
    await sendBatch(messages);
  });
}

export function queueGmailAccess(input: {
  type: AccessKind; token: string; userId: string | null; agencyId: string | null; issuedTo: string;
}) {
  const {type,token,agencyId,userId,issuedTo}=input;
  if (!userId) return;
  background("VISA_OS_GMAIL_ACCESS", async () => {
    const hash=hashToken(token);
    const identity=and(eq(users.id,userId),eq(users.email,issuedTo),eq(users.status,"ACTIVE"));
    if (type==="REGISTRATION_ACTIVATION") {
      if (!agencyId) return;
      const a=accountActivationTokens;
      const [r]=await db.select({eventId:a.id,to:users.email,locale:agencyRegistrations.locale,expiresAt:a.expiresAt})
        .from(a).innerJoin(users,eq(users.id,a.userId)).innerJoin(agencies,eq(agencies.id,users.agencyId))
        .innerJoin(agencyRegistrations,and(approved,eq(agencyRegistrations.adminUserId,users.id)))
        .where(and(identity,activeOwner,eq(agencies.id,agencyId),eq(users.role,"AGENCY_ADMIN"),
          eq(a.tokenHash,hash),eq(a.purpose,"AGENCY_ADMIN_ACTIVATION"),isNull(a.usedAt),gt(a.expiresAt,new Date()))).limit(1);
      if (r) await deliver({...r,type,path:"/activate/"+token});
      return;
    }
    if (!agencyId && mailEnvironment().VISA_OS_GMAIL_STAFF!=="1") return;
    const a=accountAccessTokens;
    const agencyReset = !!agencyId && type === "PASSWORD_RESET";
    const recipient = agencyReset ? and(identity,eq(users.activationPending,false)) : identity;
    const [r]=await db.select({eventId:a.id,to:users.email,locale:agencyRegistrations.locale,expiresAt:a.expiresAt})
      .from(a).innerJoin(users,eq(users.id,a.userId)).leftJoin(agencies,eq(agencies.id,users.agencyId))
      .leftJoin(agencyRegistrations,approved)
      .where(and(recipient,agencyId?and(activeOwner,eq(agencies.id,agencyId)):and(isNull(users.agencyId),inArray(users.role,staffRoles)),
        eq(a.tokenHash,hash),eq(a.purpose,type),isNull(a.usedAt),eq(a.credentialVersion,users.credentialVersion),
        gt(a.expiresAt,new Date()))).limit(1);
    if (!r) return;
    // Only the agency and role verified above can qualify for the longer reset window.
    const audience = !agencyId ? "staff" : agencyReset ? "agency" : undefined;
    await deliver({...r,locale:r.locale??"fr",type,path:"/reset-access/"+token,audience});
  });
}

const registrationStates = {
  REGISTRATION_RECEIVED:["PENDING","UNDER_REVIEW"],
  REGISTRATION_INFORMATION:["MORE_INFORMATION_REQUIRED"],
  REGISTRATION_DECLINED:["REJECTED"],
};
export function queueRegistrationNotice(id:string,type:keyof typeof registrationStates) {
  if(mailEnvironment().VISA_OS_GMAIL_REGISTRATIONS!=="1") return;
  background("VISA_OS_GMAIL_UPDATES", async()=>{
    const a=agencyRegistrations;
    const [r]=await db.select({to:a.email,locale:a.locale,changed:a.updatedAt}).from(a)
      .where(and(eq(a.id,id),inArray(a.status,registrationStates[type]))).limit(1);
    if(r) await deliver({eventId:key(type,id,type==="REGISTRATION_RECEIVED"?0:r.changed.getTime()),type,to:r.to,locale:r.locale});
  });
}
export function queueRegistrationFollowup(id:string,token:string) {
  if(mailEnvironment().VISA_OS_GMAIL_REGISTRATIONS!=="1") return;
  background("VISA_OS_GMAIL_ACCESS",async()=>{
    const a=agencyRegistrations, t=agencyRegistrationFollowupTokens, s=agencyRegistrationRequests;
    const [r]=await db.select({eventId:t.id,to:a.email,locale:a.locale,expiresAt:t.expiresAt}).from(t)
      .innerJoin(a,eq(a.id,t.registrationId)).innerJoin(s,eq(s.registrationId,a.id))
      .where(and(eq(a.id,id),eq(a.status,"MORE_INFORMATION_REQUIRED"),eq(s.status,"OPEN"),eq(t.tokenHash,hashToken(token)),
        isNull(t.usedAt),isNull(t.revokedAt),gt(t.expiresAt,new Date()))).limit(1);
    if(r) await deliver({...r,type:"REGISTRATION_FOLLOWUP",path:"/agency/verification/"+token});
  });
}

export function queueAccountNotice(id:string,version:number,type:"ACCOUNT_READY"|"PASSWORD_CHANGED"|"AGENCY_ONBOARDED") {
  background("VISA_OS_GMAIL_UPDATES",async()=>{
    const [r]=await db.select({to:users.email,role:users.role,owner:users.agencyId,active:agencies.status,
      locale:agencyRegistrations.locale}).from(users).leftJoin(agencies,eq(agencies.id,users.agencyId))
      .leftJoin(agencyRegistrations,approved).where(and(eq(users.id,id),eq(users.status,"ACTIVE"),
        eq(users.activationPending,false),eq(users.credentialVersion,version))).limit(1);
    if(!r) return;
    const eventId=key(type,id,version);
    if(r.owner && r.active==="ACTIVE" && agencyRoles.includes(r.role)){
      if(type!=="AGENCY_ONBOARDED" || r.role==="AGENCY_ADMIN") await deliver({type,eventId,to:r.to,locale:r.locale??"fr"});
    } else if(!r.owner && staffRoles.includes(r.role) && type!=="AGENCY_ONBOARDED" && mailEnvironment().VISA_OS_GMAIL_STAFF==="1"){
      await deliver({type,eventId,to:r.to,audience:"staff",locale:"fr"});
    }
  });
}

export function queueStaffNotice(id:string,type:"RECOVERY_REQUESTED"|"REGISTRATION_FILES_RECEIVED") {
  if(mailEnvironment().VISA_OS_GMAIL_STAFF!=="1") return;
  background("VISA_OS_GMAIL_UPDATES",async()=>{
    const recovery=type==="RECOVERY_REQUESTED";
    let revision=0;
    if(recovery) {
      const a=accountRecoveryRequests;
      const [row]=await db.select({id:a.id}).from(a).innerJoin(users,eq(users.id,a.userId))
        .where(and(eq(a.id,id),eq(a.status,"PENDING"),eq(users.status,"ACTIVE"))).limit(1);
      if(!row) return;
    } else {
      const a=agencyRegistrations;
      const [row]=await db.select({changed:a.updatedAt}).from(a).where(and(eq(a.id,id),eq(a.status,"UNDER_REVIEW"))).limit(1);
      if(!row) return;
      revision=row.changed.getTime();
    }
    const rows=await db.select({id:users.id,to:users.email}).from(users).where(and(isNull(users.agencyId),
      eq(users.status,"ACTIVE"),eq(users.activationPending,false),inArray(users.role,recovery?["SUPER_ADMIN"]:staffRoles)));
    await sendBatch(rows.map(r=>({eventId:key(type,id,r.id,revision),type,locale:"fr",to:r.to,audience:"staff"})));
  });
}
export function queuePriceChange(id:string) {
  background("VISA_OS_GMAIL_UPDATES",async()=>{
    const a=applicationPriceAdjustments;
    const rows=await db.select({id:users.id,to:users.email,locale:agencyRegistrations.locale}).from(a)
      .innerJoin(applications,eq(applications.id,a.applicationId)).innerJoin(agencies,eq(agencies.id,applications.agencyId))
      .innerJoin(users,eq(users.agencyId,agencies.id)).leftJoin(agencyRegistrations,approved)
      .where(and(eq(a.id,id),activeOwner,eq(users.activationPending,false),eq(users.role,"AGENCY_ADMIN")));
    await sendBatch(rows.map(r=>({eventId:key("PRICE_ADJUSTED",id,r.id),type:"PRICE_ADJUSTED",to:r.to,locale:r.locale??"fr"})));
  });
}
