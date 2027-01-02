import { monitorAgency } from "@/lib/agency-observability";
import { agencyFailure } from "@/lib/agency-failure";
import { staleWorkspace } from "@/lib/agency-workspace-scope";
import { acceptsSameOriginForm } from "@/lib/versioned-form";
import {canAccessGroups} from "@/lib/group-access";
import {saveVisaDates} from "@/lib/traveller-visa-dates";
import {changeTravellerLifecycle} from "@/lib/traveller-lifecycle";
import {completePassport,saveTraveller} from "@/lib/traveller-profile-write";
import {z} from "zod";
import {AppError} from "@/lib/types";
import {NextResponse} from "next/server";
import {requireAgencyUser} from "@/lib/auth";
import {hasPermission} from "@/lib/rbac";
import {changedProfiles,directory,repeatSource} from "@/lib/traveller-hub";
import {hubEnabled,safeLookupTerm,uuid,maskPassport} from "@/lib/traveller-hub-policy";
import {readRequestBodyLimited} from "@/lib/http-body";
export const dynamic="force-dynamic";
const selectedIdentity=z.object({
 id:z.string().uuid(),name:z.string().trim().min(1).max(200),nationality:z.string().trim().min(1).max(80),
 passport:z.string().max(20).default(""),expiry:z.string().max(10)
}).strict();
const profileCheck=z.object({
 action:z.literal("checkProfiles"),profiles:z.array(selectedIdentity).min(1).max(5)
}).strict();
const completion=selectedIdentity.extend({
 action:z.literal("completePassport"),version:z.number().int().positive().max(2147483646),confirmed:z.literal(true)
});
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
  return monitorAgency("travellers",async trace=>{
   if (!hubEnabled()) return reply({error:"Not found"},404);
   if (!acceptsSameOriginForm(request)) return reply({error:"Not found"},404);
   try{
   const user=await requireAgencyUser();
   if (staleWorkspace(request, user)) return NextResponse.json({ code: "SESSION_CHANGED" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
   if(!hasPermission(user,"applicants.view.all"))return reply({error:"Forbidden"},403);
   // A group check may contain five Unicode names. Keep the old limit for all other actions.
   const raw=await readRequestBodyLimited(request,8192);
   let data;
   try{data=JSON.parse(raw.toString("utf8"))}catch{throw new AppError("VALIDATION","Invalid request")}
   if(raw.length>2048&&data?.action!=="checkProfiles")throw new AppError("FILE_TOO_LARGE","Request body is too large.");
   if(data?.action!=="directorySearch"&&!hasPermission(user,"applications.create"))return reply({error:"Forbidden"},403);
   if(data?.action==="checkProfiles")return reply({changed:await changedProfiles(user,profileCheck.parse(data).profiles)});
   if(data?.action==="completePassport")return reply(await completePassport(user,completion.parse(data)));
   if(data?.action==="groupDirectory"){if(!canAccessGroups(user))return reply({error:"Forbidden"},403);const q=typeof data.q==="string"?data.q.slice(0,100):"";const page=Number.isSafeInteger(data.page)&&data.page>0?Math.min(data.page,100):1;const result=await directory(user,q,page,"all");return reply({hasNext:result.hasNext,rows:result.rows.map(r=>({id:r.id,name:r.name,nationality:r.nationality,reference:r.reference,passport:maskPassport(r.passport),expiry:r.expiry}))})}
   if(data?.action==="directorySearch"){const q=safeLookupTerm(data.q);if(!q)return reply({rows:[]});const result=await directory(user,q,1,data.filter,data.sort);return reply({rows:result.rows.slice(0,6).map(r=>({id:r.id,name:r.name,nationality:r.nationality,reference:r.reference,passport:maskPassport(r.passport)}))})}
   if(data?.action==="visaDates"){const f=z.object({profileId:z.string().uuid(),documentId:z.string().uuid(),from:z.string().max(10),until:z.string().max(10),version:z.number().int().min(0)}).parse(data);await saveVisaDates(user,f);return reply({id:f.documentId});}
   if(["archive","restore","merge"].includes(data?.action)){const f=z.object({action:z.enum(["archive","restore","merge"]),id:z.string().uuid(),version:z.number().int().positive(),sourceId:z.string().uuid().optional(),sourceVersion:z.number().int().positive().optional()}).parse(data);return reply({id:await changeTravellerLifecycle(user,f)});}
   if(data?.action==="create"||data?.action==="update"){const f=z.object({name:z.string().max(200),nationality:z.string().max(80),passport:z.string().max(20).optional(),expiry:z.string().max(10).optional(),dob:z.string().max(10).optional(),id:z.string().uuid().optional(),version:z.number().int().positive().optional()}).parse(data);if(data.action==="update"&&(!f.id||!f.version))return reply({error:"Invalid request"},400);return reply({id:await saveTraveller(user,f,data.action==="update"?f.id:undefined,f.version)});}
   if(data?.action==="search"){const q=safeLookupTerm(data.q);if(!q)return reply({rows:[]});const result=await directory(user,q,1,"all");return reply({rows:result.rows.slice(0,10).map(r=>({id:r.id,name:r.name,nationality:r.nationality,reference:r.reference,passport:maskPassport(r.passport)}))})}
   if(data?.action==="select"&&uuid(data.id)){const source=await repeatSource(user,data.id);return source?reply({source}):reply({error:"Not found"},404)}
   return reply({error:"Invalid request"},400);
   }catch(e){
     const {code,status}=agencyFailure(e);
     trace.failure(code);
     return reply({error:"Unavailable",code},status);
   }
  });
}
