import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {parsePhoneConsentAddresses,phoneConsentDecision,phoneConsentMetadata} from "@/lib/marketing-phone-consent-v7";
import { agencies, agencyRegistrations, auditLogs, countries, users, visaTypes } from "@/db/schema";
import {REGISTRATION_MARKETING_EVENT,readPendingChoice,shouldInviteMarketing} from "@/lib/marketing-onboarding";
import { db } from "@/lib/db";
import { recordAudit, type AuditTransaction } from "@/lib/audit";
import { growthWritesAllowed, requireGrowthAccess, requireGrowthWrite } from "@/lib/agency-growth-access";
import { CAMPAIGN_EVENT, suspectedTestAccount } from "@/lib/agency-growth-v2";
import { GROWTH_ENTITY } from "@/lib/agency-growth";
import { AppError, type AuthUser } from "@/lib/types";
import { MARKETING_ENTITY, PREFERENCE_EVENT, SUPPRESSION_EVENT, SUPPRESSION_SYNC, HISTORY_EVENT, CONSENT_VERSION, cleanMarketingPreference, emailFingerprint, normalizedMarketingEmail, newUnsubscribeToken, validToken, preferenceState, parseSuppressionList, parseMarketingHistory, SOURCES } from "@/lib/marketing-preferences";

const deny=()=>new AppError("FORBIDDEN","Marketing preferences cannot be changed in this session.");
const invalid=()=>new AppError("BAD_STATE","Invalid marketing preference or import.");
async function lock(tx:AuditTransaction){await tx.execute(sql`select pg_advisory_xact_lock(hashtext('essafaria-marketing-preferences-v1'))`);}
async function suppressionSet(executor:Pick<typeof db,"select">=db){
 const rows=await executor.select({hash:auditLogs.entityId}).from(auditLogs).where(and(eq(auditLogs.entity,MARKETING_ENTITY),eq(auditLogs.action,SUPPRESSION_EVENT)));
 return new Set(rows.map(r=>r.hash).filter((v):v is string=>!!v));
}
export async function marketingSuppressedAddresses(){return suppressionSet()}
async function legacyBlocked(executor:Pick<typeof db,"select">,id:string){
 const [r]=await executor.select({id:auditLogs.id}).from(auditLogs).where(and(eq(auditLogs.entity,GROWTH_ENTITY),eq(auditLogs.action,"AGENCY_GROWTH_OPT_OUT"),eq(auditLogs.agencyId,id))).limit(1);
 return !!r;
}
async function latestPreference(executor:Pick<typeof db,"select">,id:string){
 const [r]=await executor.select({metadata:auditLogs.metadata,createdAt:auditLogs.createdAt}).from(auditLogs).where(and(eq(auditLogs.entity,MARKETING_ENTITY),eq(auditLogs.action,PREFERENCE_EVENT),eq(auditLogs.agencyId,id))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(1);
 return r;
}
/** Only approved, linked registrations can suggest a pending choice. A matching
 * current email fingerprint is required; this never grants marketing consent. */
async function registrationIntention(agencyId:string,email:unknown){
 const hash=emailFingerprint(email);
 if(!hash)return null;
 const rows=await db.select({metadata:auditLogs.metadata}).from(agencyRegistrations)
  .innerJoin(auditLogs,and(eq(auditLogs.entityId,sql<string>`${agencyRegistrations.id}::text`),eq(auditLogs.entity,MARKETING_ENTITY),eq(auditLogs.action,REGISTRATION_MARKETING_EVENT)))
  .where(and(eq(agencyRegistrations.agencyId,agencyId),eq(agencyRegistrations.status,"APPROVED")))
  .orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(1);
 return readPendingChoice(rows[0]?.metadata,hash);
}
async function addressSuppressed(emailHash:string){
 const [r]=await db.select({id:auditLogs.id}).from(auditLogs)
  .where(and(eq(auditLogs.entity,MARKETING_ENTITY),eq(auditLogs.action,SUPPRESSION_EVENT),eq(auditLogs.entityId,emailHash))).limit(1);
 return !!r;
}
export async function marketingOnboardingFor(user:AuthUser & {agencyId:string}){
 if(user.role!=="AGENCY_ADMIN"||user.userStatus!=="ACTIVE"||user.mustChangePassword||user.mfaPending||!growthWritesAllowed())return null;
 const [a]=await db.select({id:agencies.id,email:agencies.email,status:agencies.status,legalName:agencies.legalName,tradingName:agencies.tradingName}).from(agencies).where(eq(agencies.id,user.agencyId)).limit(1);
 if(!a||a.status!=="ACTIVE"||suspectedTestAccount(a.legalName,a.tradingName))return null;
 const hash=emailFingerprint(a.email);
 if(!hash)return null;
 const [p,blocked,legacy]=await Promise.all([latestPreference(db,a.id),addressSuppressed(hash),legacyBlocked(db,a.id)]);
 const state=preferenceState(p?.metadata,a.email,blocked||legacy);
 if(state.status!=="unknown")return null;
 const pending=await registrationIntention(a.id,a.email);
 return shouldInviteMarketing({status:state.status,pending,snoozed:false,editable:true,validAddress:true})?{pending}:null;
}
export async function marketingPreferenceFor(user:AuthUser & {agencyId:string}){
 const [a]=await db.select({id:agencies.id,email:agencies.email,status:agencies.status}).from(agencies).where(eq(agencies.id,user.agencyId)).limit(1);
 if(!a)throw deny();
 const [p,s,b,options]=await Promise.all([latestPreference(db,a.id),suppressionSet(),legacyBlocked(db,a.id),db.select({iso:countries.iso2,name:countries.name,fr:countries.nameFr,ar:countries.nameAr}).from(countries).where(eq(countries.active,true))]);
 const h=emailFingerprint(a.email),blocked=b||!!h&&s.has(h);
 const state=preferenceState(p?.metadata,a.email,blocked);
 const pending=state.status==="unknown"?await registrationIntention(a.id,a.email):null;
 return {email:a.email,status:state.status,frequency:state.frequency,destinations:state.destinations,updatedAt:p?.createdAt??null,options,pending,canEdit:user.role==="AGENCY_ADMIN"&&user.userStatus==="ACTIVE"&&a.status==="ACTIVE"&&growthWritesAllowed()&&!user.mustChangePassword&&!user.mfaPending};
}
export async function saveMarketingPreference(user:AuthUser & {agencyId:string},form:FormData){
 if(user.role!=="AGENCY_ADMIN"||user.userStatus!=="ACTIVE"||user.mustChangePassword||user.mfaPending||!growthWritesAllowed())throw deny();
 let pref;try{pref=cleanMarketingPreference(form.get("frequency"),form.get("consent"),form.getAll("destinations"))}catch{throw invalid()}
 await db.transaction(async tx=>{
  await lock(tx);
  const [a]=await tx.select({id:agencies.id,email:agencies.email,status:agencies.status,legalName:agencies.legalName,tradingName:agencies.tradingName}).from(agencies).where(eq(agencies.id,user.agencyId)).for("update");
  const [u]=await tx.select({id:users.id,role:users.role,status:users.status,agencyId:users.agencyId}).from(users).where(eq(users.id,user.id)).for("update");
  if(!a||!u||u.agencyId!==a.id||u.role!=="AGENCY_ADMIN"||u.status!=="ACTIVE"||a.status!=="ACTIVE"||suspectedTestAccount(a.legalName,a.tradingName))throw deny();
  const hash=emailFingerprint(a.email);
  if(!hash)throw invalid();
  const blocked=await legacyBlocked(tx,a.id)||(await suppressionSet(tx)).has(hash);
  if(blocked&&pref.frequency!=="none")throw new AppError("BAD_STATE","This address is suppressed. Contact ESSAFARIA to review it.");
  const options=await tx.select({iso:countries.iso2}).from(countries).where(eq(countries.active,true));
  const allowed=new Set(options.map(x=>x.iso));
  if(pref.destinations.some(x=>!allowed.has(x)))throw invalid();
  const previous=await latestPreference(tx,a.id);
  const prior=preferenceState(previous?.metadata,a.email,false);
  // A token authorizes withdrawal only, not any account access. Rotate only when a new consent is granted.
  const unsubscribeToken=pref.frequency!=="none"?(prior.unsubscribeToken??newUnsubscribeToken()):null;
  await recordAudit({actor:user,agencyId:a.id,entity:MARKETING_ENTITY,entityId:a.id,action:PREFERENCE_EVENT,metadata:{version:CONSENT_VERSION,emailHash:hash,frequency:pref.frequency,destinations:pref.destinations,consent:pref.frequency!=="none",unsubscribeToken,source:"agency_admin_explicit"}},tx);
 });
}
export async function unsubscribeMarketing(token:unknown):Promise<boolean>{
 if(!validToken(token)||!growthWritesAllowed())return false;
 return db.transaction(async tx=>{
  await lock(tx);
  const [r]=await tx.select({agencyId:auditLogs.agencyId,metadata:auditLogs.metadata}).from(auditLogs).where(and(eq(auditLogs.entity,MARKETING_ENTITY),eq(auditLogs.action,PREFERENCE_EVENT),sql`${auditLogs.metadata}->>'unsubscribeToken' = ${token}`)).limit(1);
  const hash=r?.metadata?.emailHash;
  if(!r||typeof hash!=="string"||!/^[a-f0-9]{64}$/.test(hash))return false;
  if(!(await suppressionSet(tx)).has(hash))await recordAudit({actor:null,agencyId:r.agencyId,entity:MARKETING_ENTITY,entityId:hash,action:SUPPRESSION_EVENT,metadata:{source:"unsubscribe_link"}},tx);
  return true;
 });
}
/** Records a Super Admin's actual telephone attestation. Never creates consent from registration alone. */
export async function recordPhoneMarketingConsents(user:AuthUser,form:FormData){
 requireGrowthWrite(user);if(user.role!=="SUPER_ADMIN"||form.get("confirmed")!=="on")throw deny();
 let addresses:string[];try{addresses=parsePhoneConsentAddresses(form.get("addresses"))}catch{throw invalid()}
 return db.transaction(async tx=>{
  await lock(tx);
  const [actor]=await tx.select({id:users.id,role:users.role,status:users.status}).from(users).where(eq(users.id,user.id)).for("update");
  if(!actor||actor.role!=="SUPER_ADMIN"||actor.status!=="ACTIVE")throw deny();
  const suppressed=await suppressionSet(tx);
  let inserted=0,skipped=0;
  for(const email of addresses){
   const accounts=await tx.select({id:agencies.id,email:agencies.email,status:agencies.status,legalName:agencies.legalName,tradingName:agencies.tradingName}).from(agencies).where(sql`lower(trim(${agencies.email}))=${email}`).for("update");
   const a=accounts[0],hash=emailFingerprint(email);
   if(accounts.length!==1||!a||!hash||a.status!=="ACTIVE"||suspectedTestAccount(a.legalName,a.tradingName)||suppressed.has(hash)||await legacyBlocked(tx,a.id)||await latestPreference(tx,a.id)){skipped++;continue}
   const [approved]=await tx.select({id:agencyRegistrations.id}).from(agencyRegistrations).where(and(eq(agencyRegistrations.agencyId,a.id),eq(agencyRegistrations.status,"APPROVED"),sql`lower(trim(${agencyRegistrations.email}))=${email}`)).limit(1);
   const [admin]=await tx.select({id:users.id}).from(users).where(and(eq(users.agencyId,a.id),eq(users.role,"AGENCY_ADMIN"),eq(users.status,"ACTIVE"))).limit(1);
   const choices=await tx.select({metadata:auditLogs.metadata}).from(agencyRegistrations).innerJoin(auditLogs,and(eq(auditLogs.entityId,sql<string>`${agencyRegistrations.id}::text`),eq(auditLogs.entity,MARKETING_ENTITY),eq(auditLogs.action,REGISTRATION_MARKETING_EVENT))).where(and(eq(agencyRegistrations.agencyId,a.id),eq(agencyRegistrations.status,"APPROVED"))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(1);
   const pending=choices.length?readPendingChoice(choices[0]?.metadata,hash):null;
   if(!phoneConsentDecision({confirmed:true,active:true,approvedAddress:!!approved,activeAdmin:!!admin,legitimate:true,uniqueAddress:true,previousPreference:false,suppressed:false,registrationChoice:pending,registrationChoiceInvalid:choices.length>0&&pending===null})){skipped++;continue}
   await recordAudit({actor:user,agencyId:a.id,entity:MARKETING_ENTITY,entityId:a.id,action:PREFERENCE_EVENT,metadata:phoneConsentMetadata(a.email,newUnsubscribeToken(),new Date())},tx);
   inserted++;
  }
  return {inserted,skipped};
 });
}
export async function importMarketingSuppressions(user:AuthUser,form:FormData){
 requireGrowthWrite(user);if(user.role!=="SUPER_ADMIN"||form.get("confirmed")!=="on")throw deny();
 const source=form.get("source");
 if(typeof source!=="string"||!(SOURCES as readonly string[]).includes(source))throw invalid();
 let hashes:string[];try{hashes=parseSuppressionList(form.get("addresses"))}catch{throw invalid()}
 if(!hashes.length&&form.get("empty")!=="on")throw invalid();
 await db.transaction(async tx=>{
  await lock(tx);
  const existing=await suppressionSet(tx);
  const rows=hashes.filter(h=>!existing.has(h)).map(h=>({actorId:user.id,actorEmail:user.email,actorRole:user.role,entity:MARKETING_ENTITY,entityId:h,action:SUPPRESSION_EVENT,metadata:{source}}));
  for(let i=0;i<rows.length;i+=250)await tx.insert(auditLogs).values(rows.slice(i,i+250));
  await recordAudit({actor:user,entity:MARKETING_ENTITY,entityId:source,action:SUPPRESSION_SYNC,metadata:{source,count:hashes.length,added:rows.length,completeAttested:true}},tx);
 });
}
export async function importMarketingHistory(user:AuthUser,form:FormData){
 requireGrowthWrite(user);if(user.role!=="SUPER_ADMIN"||form.get("confirmed")!=="on")throw deny();
 let rows;try{rows=parseMarketingHistory(form.get("history"),new Date())}catch{throw invalid()}
 return db.transaction(async tx=>{
  await lock(tx);
  const accounts=await tx.select({id:agencies.id,email:agencies.email,status:agencies.status,legalName:agencies.legalName,tradingName:agencies.tradingName}).from(agencies);
  const productIds=[...new Set(rows.flatMap(r=>r.productId?[r.productId]:[]))];
  if(productIds.length){
   const valid=await tx.select({id:visaTypes.id}).from(visaTypes).where(inArray(visaTypes.id,productIds));
   if(valid.length!==productIds.length)throw invalid();
  }
  const previous=await tx.select({metadata:auditLogs.metadata}).from(auditLogs).where(inArray(auditLogs.action,[CAMPAIGN_EVENT,HISTORY_EVENT]));
  const ids=new Set(previous.map(r=>r.metadata?.messageId));
  let inserted=0,skipped=0;
  for(const r of rows){
   const matches=accounts.filter(a=>normalizedMarketingEmail(a.email)===r.email);
   const a=matches[0];
   if(ids.has(r.messageId)||matches.length!==1||!a||a.status!=="ACTIVE"||suspectedTestAccount(a.legalName,a.tradingName)){skipped++;continue}
   await recordAudit({actor:user,agencyId:a.id,entity:MARKETING_ENTITY,entityId:a.id,action:HISTORY_EVENT,metadata:{source:"gmail_export_owner_attested",messageId:r.messageId,sentAt:r.sentAt,campaign:r.campaign,...(r.productId?{productId:r.productId}:{}),delivery:"sent_not_confirmed_delivered"}},tx);
   ids.add(r.messageId);inserted++;
  }
  return {inserted,skipped};
 });
}
export async function marketingOverview(user:AuthUser){
 requireGrowthAccess(user);
 const [accounts,events,legacy,suppressed,history]=await Promise.all([
  db.select({id:agencies.id,email:agencies.email,legalName:agencies.legalName,tradingName:agencies.tradingName}).from(agencies).where(eq(agencies.status,"ACTIVE")),
  db.select({agencyId:auditLogs.agencyId,action:auditLogs.action,entityId:auditLogs.entityId,metadata:auditLogs.metadata,createdAt:auditLogs.createdAt}).from(auditLogs).where(and(eq(auditLogs.entity,MARKETING_ENTITY),inArray(auditLogs.action,[PREFERENCE_EVENT,SUPPRESSION_SYNC]))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)),
  db.select({id:auditLogs.agencyId}).from(auditLogs).where(and(eq(auditLogs.entity,GROWTH_ENTITY),eq(auditLogs.action,"AGENCY_GROWTH_OPT_OUT"))),
  suppressionSet(),
  db.select({id:auditLogs.id,agencyId:auditLogs.agencyId,action:auditLogs.action,metadata:auditLogs.metadata,createdAt:auditLogs.createdAt}).from(auditLogs).where(inArray(auditLogs.action,[CAMPAIGN_EVENT,HISTORY_EVENT])).orderBy(desc(auditLogs.createdAt)).limit(100),
 ]);
 const latest=new Map<string,Record<string,unknown>|null>(),sync=new Map<string,Date>();
 for(const e of events){if(e.action===PREFERENCE_EVENT&&e.agencyId&&!latest.has(e.agencyId))latest.set(e.agencyId,e.metadata);if(e.action===SUPPRESSION_SYNC&&e.entityId&&!sync.has(e.entityId))sync.set(e.entityId,e.createdAt)}
 const legacyIds=new Set(legacy.map(x=>x.id));
 const counts={unknown:0,declined:0,consented:0,suppressed:0,daily:0,weekly:0,monthly:0,duplicate:0};
 const emails=new Map<string,number>();for(const a of accounts){const h=emailFingerprint(a.email);if(h)emails.set(h,(emails.get(h)??0)+1)}
 for(const a of accounts.filter(a=>!suspectedTestAccount(a.legalName,a.tradingName))){
  const h=emailFingerprint(a.email);
  const duplicate=!!h&&(emails.get(h)??0)>1;
  if(duplicate)counts.duplicate++;
  const state=preferenceState(latest.get(a.id),a.email,legacyIds.has(a.id)||!!h&&suppressed.has(h));
  counts[state.status]++;
  if(state.status==="consented"&&state.frequency!=="none"&&!duplicate)counts[state.frequency]++;
 }
 return {counts,suppressionCount:suppressed.size,sync:SOURCES.map(source=>({source,at:sync.get(source)??null})),history:history.map(r=>({id:r.id,campaign:String(r.metadata?.campaign??r.metadata?.campaignId??"—"),sentAt:String(r.metadata?.sentAt??""),source:r.action===CAMPAIGN_EVENT?"verified_export":"owner_attested_export"}))};
}
