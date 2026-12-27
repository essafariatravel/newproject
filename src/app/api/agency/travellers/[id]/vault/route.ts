import { monitorAgency } from "@/lib/agency-observability";
import { agencyFailure } from "@/lib/agency-failure";
import { staleWorkspace } from "@/lib/agency-workspace-scope";
import { acceptsSameOriginForm } from "@/lib/versioned-form";
import {NextResponse} from "next/server";
import {requireAgencyUser} from "@/lib/auth";
import {readRequestBodyLimited} from "@/lib/http-body";
import {vaultSave} from "@/lib/traveller-vault";
import {vaultEnabled,uuid} from "@/lib/traveller-hub-policy";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
  return monitorAgency("vault",async trace=>{
   if (!vaultEnabled()) return NextResponse.json({error:"Not found"},{status:404});
   if (!acceptsSameOriginForm(request)) return NextResponse.json({error:"Not found"},{status:404});
   try{const user=await requireAgencyUser();
   if (staleWorkspace(request, user)) return NextResponse.json({ code: "SESSION_CHANGED" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
   const {id}=await params;const url=new URL(request.url),type=url.searchParams.get("type"),version=Number(url.searchParams.get("version"));
   if(!uuid(id)||!uuid(type))return NextResponse.json({error:"Invalid request"},{status:400});
   const name=decodeURIComponent(request.headers.get("x-file-name")??""),mime=request.headers.get("content-type")??"";
   const data=await readRequestBodyLimited(request,2097152);
   const result=await vaultSave(user,id,type,version,{name,type:mime,data},url.searchParams.get("issued"));
   return NextResponse.json({id:result},{headers:{"Cache-Control":"private, no-store"}});
   }catch(error){
     const {code,status}=agencyFailure(error);
     trace.failure(code);
     return NextResponse.json({error:"Unable to save document",code},{status,headers:{"Cache-Control":"private, no-store"}});
   }
  });
}
