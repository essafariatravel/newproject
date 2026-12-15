import "server-only";
import {pool} from "@/lib/db";
import {qualifiedTable as qt} from "@/lib/database-schema";
import {hasPermission} from "@/lib/rbac";
import type {AuthUser} from "@/lib/types";
import {smartDraftsEnabled} from "@/lib/smart-rule-draft-policy";
import {currentOperationActorPg} from "@/lib/operation-identity";
export function smartStaffAllowed(user:AuthUser){return smartDraftsEnabled()&&!user.agencyId&&!user.mfaPending&&!user.mustChangePassword&&hasPermission(user,"applications.view.all")&&hasPermission(user,"applicants.view.all")&&hasPermission(user,"documents.view.all")}
type SmartStaffRow={id:string;reference:string;isMinor:boolean;age:number;required:number;received:number};
async function query<T>(user:AuthUser,work:(c:import("pg").PoolClient)=>Promise<T>,fallback:T):Promise<T>{
 if(!smartStaffAllowed(user))return fallback;
 const c=await pool.connect();
 try{await c.query("begin");const actor=await currentOperationActorPg(c,user,"read");if(!smartStaffAllowed(actor))return fallback;const exists=await c.query<{ready:boolean}>("select to_regclass($1) is not null ready",[qt("smart_application_rule_snapshots")]);if(!exists.rows[0]?.ready)return fallback;return await work(c)}finally{await c.query("rollback").catch(()=>{});c.release()}
}
const fields=`select a.id,a.reference,s.is_minor as "isMinor",s.age_at_creation age,
 (select count(*)::int from ${qt("checklist_items")} i where i.application_id=a.id and i.required) required,
 (select count(*)::int from ${qt("checklist_items")} i where i.application_id=a.id and i.required and exists(select 1 from ${qt("documents")} d where d.application_id=a.id and d.checklist_item_id=i.id and d.status in ('UPLOADED','UNDER_REVIEW','ACCEPTED'))) received
 from ${qt("smart_application_rule_snapshots")} s join ${qt("applications")} a on a.id=s.application_id and a.agency_id=s.agency_id`;
export async function listSmartStaffCases(user:AuthUser,filter:"all"|"minor"|"adult"){
 return query(user,async c=>(await c.query<SmartStaffRow>(fields+" where ($1='all' or s.is_minor=($1='minor')) order by a.created_at desc,a.id limit 100",[filter])).rows,[]);
}
export async function smartStaffCase(user:AuthUser,id:string,agencyId:string){
 return query<SmartStaffRow|null>(user,async c=>(await c.query<SmartStaffRow>(fields+" where a.id=$1 and a.agency_id=$2",[id,agencyId])).rows[0]??null,null);
}
