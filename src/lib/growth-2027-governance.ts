import {and,desc,eq,inArray,sql} from "drizzle-orm";
import {auditLogs,agencies,visaTypes,countries,visaCategories,users} from "@/db/schema";
import {db} from "@/lib/db";
import {currentOperationActor} from "@/lib/operation-identity";
import {recordAudit,type AuditTransaction} from "@/lib/audit";
import {requireGrowthAccess,requireGrowthWrite} from "@/lib/agency-growth-access";
import {AppError,type AuthUser} from "@/lib/types";
import {suspectedTestAccount} from "@/lib/agency-growth-v2";
import {uuid} from "@/lib/marketing-studio";
import {cents,simulatePromotion,parseProposal,FEEDBACK_CATEGORIES} from "./growth-2027";
const ENTITY="growth_2027_governance";
const PROPOSE="GROWTH_PROMOTION_PROPOSED";
const REVIEW="GROWTH_PROMOTION_REVIEWED";
const FEEDBACK="GROWTH_COMMERCIAL_FEEDBACK";
const invalid=()=>new AppError("BAD_STATE","Invalid commercial proposal or record.");
const deny=()=>new AppError("FORBIDDEN","Only the owner can record or review these proposals in Production.");
function owner(user:AuthUser){requireGrowthWrite(user);if(user.role!=="SUPER_ADMIN"||user.agencyId)throw deny()}
async function checkOwner(tx:AuditTransaction,user:AuthUser){const current=await currentOperationActor(tx,user);owner(current);}
async function product(tx:AuditTransaction,id:string){
 const [p]=await tx.select({id:visaTypes.id,fee:visaTypes.fee}).from(visaTypes).innerJoin(countries,eq(countries.id,visaTypes.countryId)).innerJoin(visaCategories,eq(visaCategories.id,visaTypes.categoryId)).where(and(eq(visaTypes.id,id),eq(visaTypes.active,true),eq(countries.active,true),eq(visaCategories.active,true),eq(visaTypes.currency,"DZD"))).for("share");
 if(!p)throw invalid();const price=cents(p.fee);if(price===null||price<=0n||price>BigInt(Number.MAX_SAFE_INTEGER))throw invalid();return Number(price);
}
async function activeAgency(tx:AuditTransaction,id:string){
 const [a]=await tx.select({status:agencies.status,name:agencies.legalName,trading:agencies.tradingName}).from(agencies).where(eq(agencies.id,id)).for("share");
 if(!a||a.status!=="ACTIVE"||suspectedTestAccount(a.name,a.trading))throw invalid();
}
async function lock(tx:AuditTransaction,id:string){await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ENTITY+":"+id}))`)}
export async function governanceRecords(user:AuthUser){
 requireGrowthAccess(user);
 const [all,counts]=await Promise.all([
  db.select({id:auditLogs.entityId,agencyId:auditLogs.agencyId,action:auditLogs.action,metadata:auditLogs.metadata,createdAt:auditLogs.createdAt}).from(auditLogs).where(and(eq(auditLogs.entity,ENTITY),eq(auditLogs.action,PROPOSE))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(101),
  db.select({category:sql<string>`${auditLogs.metadata}->>'category'`,total:sql<number>`count(*)::int`}).from(auditLogs).where(and(eq(auditLogs.entity,ENTITY),eq(auditLogs.action,FEEDBACK))).groupBy(sql`${auditLogs.metadata}->>'category'`),
 ]);
 const rows=all.slice(0,100),ids=rows.flatMap(r=>r.id?[r.id]:[]);
 const decisions=ids.length?await db.select({id:auditLogs.entityId,metadata:auditLogs.metadata}).from(auditLogs).where(and(eq(auditLogs.entity,ENTITY),eq(auditLogs.action,REVIEW),inArray(auditLogs.entityId,ids))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)):[];
 const feedback=Object.fromEntries(FEEDBACK_CATEGORIES.map(c=>[c,counts.find(r=>r.category===c)?.total??0])) as Record<typeof FEEDBACK_CATEGORIES[number],number>;
 const reviews=new Map<string,string>();
 for(const r of decisions){if(r.id&&!reviews.has(r.id)&&["APPROVED","REJECTED"].includes(String(r.metadata?.decision)))reviews.set(r.id,String(r.metadata?.decision))}
 const proposals=rows.flatMap(r=>{
  if(r.action===FEEDBACK){const c=FEEDBACK_CATEGORIES.find(c=>c===r.metadata?.category);if(c)feedback[c]++;return []}
  if(!r.id||!uuid(r.id))return [];
  if(r.action===REVIEW)return [];
  const m=r.metadata;
  if(!m||!uuid(m.productId)||typeof m.kind!=="string"||typeof m.priceMinor!=="number"||typeof m.costMinor!=="number"||typeof m.discountBps!=="number"||typeof m.floorBps!=="number"||typeof m.volume!=="number")return [];
  const sim=simulatePromotion(m.priceMinor,m.costMinor,m.discountBps,m.floorBps);if(!sim)return [];
  return [{id:r.id,productId:m.productId,kind:m.kind,agencyId:r.agencyId,price:m.priceMinor,cost:m.costMinor,discount:m.discountBps,volume:m.volume,simulation:sim,decision:reviews.get(r.id)??"PENDING",createdAt:r.createdAt}];
 });
 return {proposals,feedback,limited:all.length>100};
}
export async function proposeGrowthPromotion(user:AuthUser,form:FormData){
 owner(user);
 let p;try{p=parseProposal(Object.fromEntries(form),new Date())}catch{throw invalid()}
 if(!uuid(p.requestId)||!uuid(p.productId)||p.agencyId&&!uuid(p.agencyId))throw invalid();
 if(form.get("costConfirmed")!=="on")throw invalid();
 await db.transaction(async tx=>{
  await checkOwner(tx,user);await lock(tx,p.requestId);
  const [prior]=await tx.select({id:auditLogs.id}).from(auditLogs).where(and(eq(auditLogs.entity,ENTITY),eq(auditLogs.entityId,p.requestId),eq(auditLogs.action,PROPOSE))).limit(1);
  if(prior)throw new AppError("DUPLICATE","This proposal already exists.");
  const price=await product(tx,p.productId);if(p.agencyId)await activeAgency(tx,p.agencyId);
  const sim=simulatePromotion(price,p.costMinor,p.discountBps,p.floorBps);
  if(!sim?.eligible)throw invalid();
  await recordAudit({actor:user,entity:ENTITY,entityId:p.requestId,agencyId:p.agencyId||null,action:PROPOSE,metadata:{...p,priceMinor:price,costSource:"owner_attested_manual",scope:"proposal_only",applied:false}},tx);
 });
}
export async function reviewGrowthPromotion(user:AuthUser,form:FormData){
 owner(user);const id=form.get("id"),decision=form.get("decision");
 if(!uuid(id)||!(decision==="APPROVED"||decision==="REJECTED")||form.get("confirm")!=="on")throw invalid();
 await db.transaction(async tx=>{
  await checkOwner(tx,user);await lock(tx,id);
  const rows=await tx.select({action:auditLogs.action,metadata:auditLogs.metadata,agencyId:auditLogs.agencyId}).from(auditLogs).where(and(eq(auditLogs.entity,ENTITY),eq(auditLogs.entityId,id),inArray(auditLogs.action,[PROPOSE,REVIEW])));
  const r=rows.find(x=>x.action===PROPOSE),m=r?.metadata;
  if(!r||!m||rows.some(x=>x.action===REVIEW))throw invalid();
  if(decision==="APPROVED"){
   if(!uuid(m.productId)||typeof m.priceMinor!=="number"||typeof m.costMinor!=="number"||typeof m.discountBps!=="number"||typeof m.floorBps!=="number"||typeof m.endsOn!=="string"||m.endsOn<new Date(Date.now()+3600000).toISOString().slice(0,10))throw invalid();
   const current=await product(tx,m.productId);
   if(current!==m.priceMinor||!simulatePromotion(current,m.costMinor,m.discountBps,m.floorBps)?.eligible)throw invalid();
   if(r.agencyId)await activeAgency(tx,r.agencyId);
  }
  await recordAudit({actor:user,entity:ENTITY,entityId:id,agencyId:r.agencyId,action:REVIEW,metadata:{decision,scope:"proposal_review_only",applied:false}},tx);
 });
}
export async function recordGrowthFeedback(user:AuthUser,form:FormData){
 owner(user);const id=form.get("requestId"),agencyId=form.get("agencyId"),category=form.get("category");
 if(!uuid(id)||!uuid(agencyId)||!FEEDBACK_CATEGORIES.some(x=>x===category)||form.get("confirmed")!=="on")throw invalid();
 await db.transaction(async tx=>{
  await checkOwner(tx,user);await lock(tx,id);await activeAgency(tx,agencyId);
  const [prior]=await tx.select({id:auditLogs.id}).from(auditLogs).where(and(eq(auditLogs.entity,ENTITY),eq(auditLogs.entityId,id),eq(auditLogs.action,FEEDBACK))).limit(1);
  if(prior)throw invalid();
  await recordAudit({actor:user,entity:ENTITY,entityId:id,agencyId,action:FEEDBACK,metadata:{category,source:"owner_attested_partner_feedback"}},tx);
 });
}
