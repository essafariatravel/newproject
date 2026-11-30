import { and,eq,gte,sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs } from "@/db/schema";
import type { AuthUser } from "@/lib/types";
import { safeUploadCode,safeUploadFormat,safeUploadSize,uploadBrowser,UPLOAD_PHASES } from "@/lib/upload-reliability";

export async function recordUploadFailure(actor:AuthUser,request:Request,input:{phase:string;code:unknown;format?:unknown;size?:unknown}){
 if(!actor.agencyId)return;
 const metadata={phase:(UPLOAD_PHASES as readonly string[]).includes(input.phase)?input.phase:"staging",code:safeUploadCode(input.code),format:safeUploadFormat(input.format),sizeBytes:safeUploadSize(input.size),browser:uploadBrowser(request.headers.get("user-agent")??"")};
 // The caller's identity comes only from the authenticated session. No arbitrary
 // client strings, user agent, filename, passport or document content is saved.
 try{
  await db.transaction(async tx=>{
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"upload-diagnostics/"+actor.agencyId}))`);
   const [usage]=await tx.select({n:sql<number>`count(*)::int`}).from(auditLogs).where(and(eq(auditLogs.agencyId,actor.agencyId!),eq(auditLogs.entity,"upload_failure"),gte(auditLogs.createdAt,new Date(Date.now()-3600000))));
   if((usage?.n??0)>=60)return;
   await tx.insert(auditLogs).values({agencyId:actor.agencyId,actorRole:actor.role,action:"UPLOAD_FAILED",entity:"upload_failure",metadata});
  });
 }catch{console.warn("[upload-diagnostics] persistence unavailable",metadata.code);}
}
