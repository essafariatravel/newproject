import {timingSafeEqual} from "node:crypto";
import {gmailReadiness} from "@/lib/visa-os-gmail/gmail.mjs";
import {scheduleIntegrityCheck} from "@/lib/scheduled-integrity";
import {runMailWorker} from "@/lib/visa-os-gmail/worker";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex"};

export async function GET(request:Request){
  const key=process.env.CRON_SECRET;
  const value=Buffer.from(request.headers.get("authorization")??"");
  const expected=Buffer.from("Bearer "+key);
  if(!key||key.length<32||value.length!==expected.length||!timingSafeEqual(value,expected)||
    process.env.VERCEL_ENV!=="production"||!gmailReadiness().ready){
    return new Response(null,{status:404,headers});
  }
  try{
    const counters=await runMailWorker(true);
    return Response.json(counters,{headers});
  }catch{
    return Response.json({error:"dispatch_unavailable"},{status:503,headers});
  }finally{
    scheduleIntegrityCheck();
  }
}
