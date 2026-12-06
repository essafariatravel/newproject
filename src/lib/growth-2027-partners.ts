import {randomBytes} from "node:crypto";
import {and,desc,eq,inArray,sql} from "drizzle-orm";
import {agencies,agencyRegistrations,auditLogs,users} from "@/db/schema";
import {db} from "@/lib/db";
import {currentOperationActor} from "@/lib/operation-identity";
import {recordAudit,type AuditTransaction} from "@/lib/audit";
import {growthWritesAllowed,requireGrowthAccess,requireGrowthWrite} from "@/lib/agency-growth-access";
import {AppError,type AuthUser} from "@/lib/types";
import {suspectedTestAccount} from "@/lib/agency-growth-v2";
import {uuid} from "@/lib/marketing-studio";
import {codeHash,REFERRAL_ENTITY,REFERRAL_CODE,REFERRAL_ATTRIBUTED,REFERRAL_VERIFIED} from "./growth-2027-referral-attribution";
import {DAY,validReferralCode,identityConflict,referralStage} from "./growth-2027";
import {GROWTH_ENTITY} from "./agency-growth";
import {queryGrowthOrders} from "./growth-2027-data";
const CHANNEL_ENTITY="growth_2027_channels",CHANNEL_EVENT="GROWTH_IN_APP_PREFERENCE";
const denied=()=>new AppError("FORBIDDEN","Not authorized for partner programme changes.");
const invalid=()=>new AppError("BAD_STATE","Referral requires separate approved active agencies, an eligible order and owner review.");
function agencyAccess(u:AuthUser){if(!u.agencyId||!["AGENCY_ADMIN","AGENCY_USER"].includes(u.role)||u.userStatus!=="ACTIVE"||u.agencyStatus!=="ACTIVE"||u.mustChangePassword||u.mfaPending)throw denied();return u.agencyId}
function agencyWrite(u:AuthUser){const id=agencyAccess(u);if(u.role!=="AGENCY_ADMIN"||!growthWritesAllowed())throw denied();return id}
async function lock(tx:AuditTransaction,key:string){await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`)}
async function verifyAgencyAdmin(tx:AuditTransaction,u:AuthUser,id:string){
 const current=await currentOperationActor(tx,u);if(agencyWrite(current)!==id)throw denied();
 const [a]=await tx.select({status:agencies.status,name:agencies.legalName,trading:agencies.tradingName}).from(agencies).where(eq(agencies.id,id)).for("share");
 const [v]=await tx.select({role:users.role,status:users.status,agencyId:users.agencyId,mustChangePassword:users.mustChangePassword}).from(users).where(eq(users.id,u.id)).for("share");
 if(!a||a.status!=="ACTIVE"||suspectedTestAccount(a.name,a.trading)||!v||v.role!=="AGENCY_ADMIN"||v.status!=="ACTIVE"||v.agencyId!==id||v.mustChangePassword)throw denied();
}
async function referralRows(sponsorId:string|null,executor:Pick<typeof db,"select">=db){
 // Sponsoring agency scope is derived from authenticated session; never from request parameters.
 const rows=await executor.select({registrationId:agencyRegistrations.id,status:agencyRegistrations.status,referredId:agencyRegistrations.agencyId,approvedAt:agencyRegistrations.decidedAt,name:agencyRegistrations.legalName,email:agencyRegistrations.email,phone:agencyRegistrations.phone,sponsorId:agencies.id,sponsorName:agencies.legalName,sponsorEmail:agencies.email,sponsorPhone:agencies.phone,sponsorStatus:agencies.status,sponsorTrading:agencies.tradingName})
 .from(auditLogs).innerJoin(agencyRegistrations,eq(auditLogs.entityId,sql<string>`${agencyRegistrations.id}::text`)).innerJoin(agencies,eq(auditLogs.agencyId,agencies.id))
 .where(and(eq(auditLogs.entity,REFERRAL_ENTITY),eq(auditLogs.action,REFERRAL_ATTRIBUTED),sponsorId?eq(auditLogs.agencyId,sponsorId):undefined));
 const ids=[...new Set(rows.flatMap(r=>r.referredId?[r.referredId]:[]))];
 const [referred,orders,verified]=await Promise.all([
  ids.length?executor.select({id:agencies.id,status:agencies.status,name:agencies.legalName,email:agencies.email,phone:agencies.phone,trading:agencies.tradingName}).from(agencies).where(inArray(agencies.id,ids)):Promise.resolve([]),
  queryGrowthOrders(ids,new Date(),executor),
  executor.select({id:auditLogs.entityId}).from(auditLogs).where(and(eq(auditLogs.entity,REFERRAL_ENTITY),eq(auditLogs.action,REFERRAL_VERIFIED),sponsorId?eq(auditLogs.agencyId,sponsorId):undefined)),
 ]);
 const reviewed=new Set(verified.map(v=>v.id)),byId=new Map(referred.map(a=>[a.id,a]));
 return [...new Map(rows.map(r=>[r.registrationId,r])).values()].map(r=>{
  const a=r.referredId?byId.get(r.referredId):undefined;
  const sponsor={name:r.sponsorName,email:r.sponsorEmail,phone:r.sponsorPhone};
  const active=r.sponsorStatus==="ACTIVE"&&!suspectedTestAccount(r.sponsorName,r.sponsorTrading)&&!!a&&a.status==="ACTIVE"&&!suspectedTestAccount(a.name,a.trading);
  const distinct=!!a&&a.id!==r.sponsorId&&!identityConflict(sponsor,r)&&!identityConflict(sponsor,a)&&!rows.some(other=>other.registrationId!==r.registrationId&&other.referredId===r.referredId);
  const eligible=!!a&&!!r.approvedAt&&orders.orders.some(o=>o.agencyId===a.id&&o.submittedAt>=r.approvedAt!);
  return {registrationId:r.registrationId,sponsorId:r.sponsorId,sponsorName:r.sponsorName,referredName:r.name,stage:referralStage(r.status,active,distinct,eligible,reviewed.has(r.registrationId)),canReview:r.status==="APPROVED"&&active&&distinct&&eligible&&!reviewed.has(r.registrationId)};
 });
}
export async function partnerSummary(user:AuthUser){
 const id=agencyAccess(user);
 const [code,rows,financial,pref]=await Promise.all([
  db.select({metadata:auditLogs.metadata}).from(auditLogs).where(and(eq(auditLogs.entity,REFERRAL_ENTITY),eq(auditLogs.action,REFERRAL_CODE),eq(auditLogs.agencyId,id))).limit(2),
  referralRows(id),
  queryGrowthOrders([id],new Date()),
  readInAppPreference(user),
 ]);
 const cut=Date.now()-90*DAY,own=financial.orders.filter(o=>o.submittedAt.getTime()>=cut);
 const token=code.length===1&&validReferralCode(code[0]?.metadata?.code)?code[0]!.metadata!.code as string:null;
 // Never reveal a referred agency's identity, contact, financial data or dossier to sponsor.
 return {referralEnabled:process.env.ESSAFARIA_REFERRAL_ENABLED==="true",code:user.role==="AGENCY_ADMIN"&&process.env.ESSAFARIA_REFERRAL_ENABLED==="true"?token:null,canEdit:user.role==="AGENCY_ADMIN"&&growthWritesAllowed(),orders90:own.length,destinations90:new Set(own.map(o=>o.countryId)).size,counts:Object.fromEntries(["PENDING","REJECTED","WAITING_ORDER","REVIEW","VERIFIED"].map(k=>[k,rows.filter(r=>r.stage===k).length])) as Record<string,number>,inApp:pref};
}
export async function createPartnerCode(user:AuthUser){
 const id=agencyWrite(user);if(process.env.ESSAFARIA_REFERRAL_ENABLED!=="true")throw denied();
 await db.transaction(async tx=>{
  await verifyAgencyAdmin(tx,user,id);await lock(tx,"referral-code:"+id);
  const prior=await tx.select({id:auditLogs.id}).from(auditLogs).where(and(eq(auditLogs.entity,REFERRAL_ENTITY),eq(auditLogs.action,REFERRAL_CODE),eq(auditLogs.agencyId,id))).limit(1);
  if(prior.length)return;
  const code=randomBytes(24).toString("hex");
  await recordAudit({actor:user,entity:REFERRAL_ENTITY,entityId:id,agencyId:id,action:REFERRAL_CODE,metadata:{code,codeHash:codeHash(code),scope:"public_attribution_only",rewardGranted:false}},tx);
 });
}
export async function adminReferrals(user:AuthUser){requireGrowthAccess(user);return referralRows(null)}
export async function verifyReferral(user:AuthUser,form:FormData){
 requireGrowthWrite(user);if(user.role!=="SUPER_ADMIN"||user.agencyId)throw denied();
 const id=form.get("id");if(!uuid(id)||form.get("confirmed")!=="on")throw invalid();
 // No reward is payable from this attestation; later reward decisions must recheck eligibility.
 await db.transaction(async tx=>{
  const current=await currentOperationActor(tx,user);requireGrowthWrite(current);if(current.role!=="SUPER_ADMIN")throw denied();
  await lock(tx,"referral-review:"+id);
  const [actor]=await tx.select({role:users.role,status:users.status,agencyId:users.agencyId,mustChangePassword:users.mustChangePassword}).from(users).where(eq(users.id,user.id)).for("share");
  if(!actor||actor.role!=="SUPER_ADMIN"||actor.status!=="ACTIVE"||actor.agencyId||actor.mustChangePassword)throw denied();
  const r=(await referralRows(null,tx)).find(x=>x.registrationId===id);
  if(!r?.canReview)throw invalid();
  const previous=await tx.select({id:auditLogs.id}).from(auditLogs).where(and(eq(auditLogs.entity,REFERRAL_ENTITY),eq(auditLogs.action,REFERRAL_VERIFIED),eq(auditLogs.entityId,id))).limit(1);
  if(previous.length)throw invalid();
  await recordAudit({actor:user,entity:REFERRAL_ENTITY,entityId:id,agencyId:r.sponsorId,action:REFERRAL_VERIFIED,metadata:{scope:"review_only",rewardGranted:false,distinctIdentityOwnerAttested:true}},tx);
 });
}
export async function readInAppPreference(user:AuthUser){
 const id=agencyAccess(user);
 const [r]=await db.select({metadata:auditLogs.metadata}).from(auditLogs).where(and(eq(auditLogs.entity,CHANNEL_ENTITY),eq(auditLogs.action,CHANNEL_EVENT),eq(auditLogs.agencyId,id))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(1);
 if(r?.metadata?.version!==1||r.metadata.enabled!==true)return false;
 const [optOut]=await db.select({id:auditLogs.id}).from(auditLogs).where(and(eq(auditLogs.entity,GROWTH_ENTITY),eq(auditLogs.action,"AGENCY_GROWTH_OPT_OUT"),eq(auditLogs.agencyId,id))).limit(1);
 return !optOut;
}
export async function saveInAppPreference(user:AuthUser,form:FormData){
 const id=agencyWrite(user),value=form.get("enabled");
 if(value!=="yes"&&value!=="no")throw denied();
 if(value==="yes"&&form.get("confirmed")!=="on")throw denied();
 await db.transaction(async tx=>{
  await verifyAgencyAdmin(tx,user,id);await lock(tx,"growth-in-app:"+id);
  await recordAudit({actor:user,entity:CHANNEL_ENTITY,entityId:id,agencyId:id,action:CHANNEL_EVENT,metadata:{version:1,enabled:value==="yes",channel:"IN_APP",source:"agency_admin_explicit"}},tx);
 });
}
