import {and,desc,eq,inArray,sql} from "drizzle-orm";
import {auditLogs,visaTypes,countries,visaCategories} from "@/db/schema";
import {db} from "@/lib/db";
import {currentOperationActor} from "@/lib/operation-identity";
import {recordAudit} from "@/lib/audit";
import {requireGrowthAccess,requireGrowthWrite} from "@/lib/agency-growth-access";
import {AppError,type AuthUser} from "@/lib/types";
import {STUDIO_ENTITY,STUDIO_SAVE,STUDIO_CANCEL,parsePlan,uuid,revisionAllowed,readStoredPlan,samePlan,type CampaignPlan} from "@/lib/marketing-studio";
const denied=()=>new AppError("FORBIDDEN","Campaign changes are restricted to the owner in Production.");
const invalid=()=>new AppError("BAD_STATE","Invalid campaign or inactive visa service.");
function requireOwner(user:AuthUser){requireGrowthWrite(user);if(user.role!=="SUPER_ADMIN")throw denied()}
const selection={id:auditLogs.entityId,revision:auditLogs.id,action:auditLogs.action,metadata:auditLogs.metadata,createdAt:auditLogs.createdAt};
function snapshot(r:{id:string|null;revision:string;action:string;metadata:Record<string,unknown>|null;createdAt:Date}){
 const plan=readStoredPlan(r.metadata);return r.id&&uuid(r.id)&&r.action===STUDIO_SAVE&&plan?{id:r.id,revision:r.revision,plan,createdAt:r.createdAt}:null;
}
export async function studioPlans(user:AuthUser,offset=0,limit=100){
 requireGrowthAccess(user);
 const latest=db.selectDistinctOn([auditLogs.entityId],selection).from(auditLogs).where(and(eq(auditLogs.entity,STUDIO_ENTITY),inArray(auditLogs.action,[STUDIO_SAVE,STUDIO_CANCEL]))).orderBy(auditLogs.entityId,desc(auditLogs.createdAt),desc(auditLogs.id)).as("latest_studio");
 const rows=await db.select().from(latest).where(eq(latest.action,STUDIO_SAVE)).orderBy(desc(latest.createdAt),desc(latest.revision)).limit(Math.min(101,Math.max(1,limit))).offset(Math.max(0,offset));
 return rows.flatMap(r=>{const p=snapshot(r);return p?[p]:[]});
}
export async function studioHistory(user:AuthUser,id:unknown){
 requireGrowthAccess(user);if(!uuid(id))return {current:null,versions:[]};
 const rows=await db.select(selection).from(auditLogs).where(and(eq(auditLogs.entity,STUDIO_ENTITY),eq(auditLogs.entityId,id),inArray(auditLogs.action,[STUDIO_SAVE,STUDIO_CANCEL]))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(101);
 const current=rows[0]?snapshot(rows[0]):null;
 return {current,versions:current?rows.slice(0,100).flatMap(r=>{const p=snapshot(r);return p?[p]:[]}):[]};
}
export async function saveStudioPlan(user:AuthUser,form:FormData){
 requireOwner(user);let plan:CampaignPlan;try{plan=parsePlan(Object.fromEntries(form.entries()),new Date())}catch{throw invalid()}
 const edit=form.get("editId"),expected=form.get("expectedRevision"),request=form.get("requestId");
 if(edit!==null&&!uuid(edit)||edit===null&&expected!==null||!uuid(request))throw invalid();
 const id=uuid(edit)?edit:request;
 await db.transaction(async tx=>{
  const actor=await currentOperationActor(tx,user);requireOwner(actor);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
  const [latest]=await tx.select({id:auditLogs.id,action:auditLogs.action,metadata:auditLogs.metadata}).from(auditLogs).where(and(eq(auditLogs.entity,STUDIO_ENTITY),eq(auditLogs.entityId,id))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(1);
  if(latest?.action===STUDIO_SAVE&&latest.metadata?.requestId===request){const previous=readStoredPlan(latest.metadata);if(previous&&samePlan(previous,plan))return;throw invalid()}
  if(edit!==null?!revisionAllowed(latest,expected):!!latest)throw new AppError("BAD_STATE","Campaign changed; reload before saving.");
  const [active]=await tx.select({id:visaTypes.id}).from(visaTypes).innerJoin(countries,eq(countries.id,visaTypes.countryId)).innerJoin(visaCategories,eq(visaCategories.id,visaTypes.categoryId)).where(and(eq(visaTypes.id,plan.productId),eq(visaTypes.active,true),eq(countries.active,true),eq(visaCategories.active,true),eq(visaTypes.currency,"DZD"))).for("share");if(!active)throw invalid();
  await recordAudit({actor,entity:STUDIO_ENTITY,entityId:id,action:STUDIO_SAVE,metadata:{...plan,dispatch:"external_growth_manager_only",version:1,requestId:request,previousRevision:latest?.id??null}},tx);
 });
 return id;
}
export async function cancelStudioPlan(user:AuthUser,id:unknown,expected:unknown){
 requireOwner(user);if(!uuid(id))throw invalid();
 await db.transaction(async tx=>{
  const actor=await currentOperationActor(tx,user);requireOwner(actor);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
  const [r]=await tx.select({id:auditLogs.id,action:auditLogs.action}).from(auditLogs).where(and(eq(auditLogs.entity,STUDIO_ENTITY),eq(auditLogs.entityId,id))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(1);
  if(!revisionAllowed(r,expected))throw invalid();
  await recordAudit({actor,entity:STUDIO_ENTITY,entityId:id,action:STUDIO_CANCEL,metadata:{reason:"owner_cancelled"}},tx);
 });
}
