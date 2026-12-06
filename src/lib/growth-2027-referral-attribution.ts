import {createHash} from "node:crypto";
import {and,eq,sql} from "drizzle-orm";
import {agencies,auditLogs} from "@/db/schema";
import {recordAudit,type AuditTransaction} from "@/lib/audit";
import {growthWritesAllowed} from "@/lib/agency-growth-access";
import {suspectedTestAccount} from "@/lib/agency-growth-v2";
import {validReferralCode,identityConflict} from "./growth-2027";
export const REFERRAL_ENTITY="growth_2027_referral";
export const REFERRAL_CODE="GROWTH_REFERRAL_CODE_CREATED";
export const REFERRAL_ATTRIBUTED="GROWTH_REFERRAL_ATTRIBUTED";
export const REFERRAL_VERIFIED="GROWTH_REFERRAL_VERIFIED";
export const codeHash=(code:string)=>createHash("sha256").update(code).digest("hex");
/** Called inside the existing registration transaction; untrusted code is never an agency ID. */
export async function attachReferral(tx:AuditTransaction,registrationId:string,code:unknown,registration:{name:string;email:string;phone:string|null}){
 if(!growthWritesAllowed()||process.env.ESSAFARIA_REFERRAL_ENABLED!=="true"||!validReferralCode(code))return;
 const rows=await tx.select({agencyId:agencies.id,name:agencies.legalName,trading:agencies.tradingName,email:agencies.email,phone:agencies.phone,status:agencies.status}).from(auditLogs).innerJoin(agencies,eq(agencies.id,auditLogs.agencyId)).where(and(eq(auditLogs.entity,REFERRAL_ENTITY),eq(auditLogs.action,REFERRAL_CODE),sql`${auditLogs.metadata}->>'codeHash' = ${codeHash(code)}`)).limit(2);
 const a=rows[0];
 if(rows.length!==1||!a||a.status!=="ACTIVE"||suspectedTestAccount(a.name,a.trading)||identityConflict(a,registration))return;
 await recordAudit({actor:null,entity:REFERRAL_ENTITY,entityId:registrationId,agencyId:a.agencyId,action:REFERRAL_ATTRIBUTED,metadata:{source:"optional_public_referral_consent",rewardGranted:false}},tx);
}
