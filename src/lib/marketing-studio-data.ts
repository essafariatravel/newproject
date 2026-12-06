import {randomUUID} from "node:crypto";
import {and,desc,eq,inArray,sql} from "drizzle-orm";
import {auditLogs} from "@/db/schema";
import {db} from "@/lib/db";
import {currentOperationActor} from "@/lib/operation-identity";
import {recordAudit} from "@/lib/audit";
import {requireGrowthAccess,requireGrowthWrite} from "@/lib/agency-growth-access";
import {activeVisaOptions} from "@/lib/queries";
import {AppError,type AuthUser} from "@/lib/types";
import {STUDIO_ENTITY,STUDIO_SAVE,STUDIO_CANCEL,parsePlan,uuid,revisionAllowed,type CampaignPlan} from "@/lib/marketing-studio";
const denied=()=>new AppError("FORBIDDEN","Campaign changes are restricted to the owner in Production.");
const invalid=()=>new AppError("BAD_STATE","Invalid campaign or inactive visa service.");
function requireOwner(user:AuthUser){requireGrowthWrite(user);if(user.role!=="SUPER_ADMIN")throw denied()}
export async function studioPlans(user:AuthUser){
 requireGrowthAccess(user);
 const rows=await db.select({id:auditLogs.entityId,revision:auditLogs.id,action:auditLogs.action,metadata:auditLogs.metadata,createdAt:auditLogs.createdAt}).from(auditLogs).where(and(eq(auditLogs.entity,STUDIO_ENTITY),inArray(auditLogs.action,[STUDIO_SAVE,STUDIO_CANCEL]))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id));
 const seen=new Set<string>();return rows.flatMap(r=>{
  if(!r.id||seen.has(r.id))return [];seen.add(r.id);
  if(r.action===STUDIO_CANCEL)return [];
  const m=r.metadata;if(!m||!uuid(m.productId)||typeof m.name!=="string"||typeof m.subjectA!=="string"||typeof m.subjectB!=="string"||typeof m.body!=="string"||typeof m.reviewDate!=="string")return [];
  return [{id:r.id,revision:r.revision,plan:m as unknown as CampaignPlan,createdAt:r.createdAt}];
 }).slice(0,100);
}
export async function saveStudioPlan(user:AuthUser,form:FormData){
 requireOwner(user);let plan:CampaignPlan;try{plan=parsePlan(Object.fromEntries(form.entries()),new Date())}catch{throw invalid()}
 if(!(await activeVisaOptions()).some(p=>p.id===plan.productId))throw invalid();
 const edit=form.get("editId"),expected=form.get("expectedRevision"),request=form.get("requestId");
 if(edit!==null&&!uuid(edit)||edit===null&&expected!==null||!uuid(request))throw invalid();
 const id=uuid(edit)?edit:request;
 await db.transaction(async tx=>{
  const actor=await currentOperationActor(tx,user);requireOwner(actor);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
  const [latest]=await tx.select({id:auditLogs.id,action:auditLogs.action,metadata:auditLogs.metadata}).from(auditLogs).where(and(eq(auditLogs.entity,STUDIO_ENTITY),eq(auditLogs.entityId,id))).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)).limit(1);
  if(latest?.action===STUDIO_SAVE&&latest.metadata?.requestId===request)return;
  if(edit!==null?!revisionAllowed(latest,expected):!!latest)throw new AppError("BAD_STATE","Campaign changed; reload before saving.");
  if(!(await activeVisaOptions()).some(p=>p.id===plan.productId))throw invalid();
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
  await recordAudit({actor:user,entity:STUDIO_ENTITY,entityId:id,action:STUDIO_CANCEL,metadata:{reason:"owner_cancelled"}},tx);
 });
}
