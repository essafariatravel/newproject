import {NextResponse} from "next/server";
import {z} from "zod";
import {eq} from "drizzle-orm";
import {requireStaff} from "@/lib/auth";
import {requirePermission} from "@/lib/rbac";
import {db} from "@/lib/db";
import {walletTopupRequests,walletTransactions} from "@/db/schema";
import {processTopupRequest,TOPUP_PROCESSING_ROLES} from "@/lib/topup";
import {AppError} from "@/lib/types";
import {acceptsSameOriginForm} from "@/lib/versioned-form";
import {readRequestBodyLimited} from "@/lib/http-body";
import {verifiedTopupState} from "@/lib/topup-decision-state";
import {logEvent,logErrorOnce} from "@/lib/observability";
import {getUiLocale} from "@/lib/ui-i18n";
import {localizeError} from "@/lib/i18n-content";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const id=z.string().uuid();
const input=z.object({requestId:id,decision:z.enum(["CREDIT","REJECT"]),amount:z.number().positive().finite().optional(),decisionNote:z.string().trim().max(500).optional()}).strict();
function json(data:unknown,status=200){return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store, max-age=0"}});}
async function actor(){const staff=await requireStaff();requirePermission(staff,"wallet.adjust");if(!TOPUP_PROCESSING_ROLES.includes(staff.role as (typeof TOPUP_PROCESSING_ROLES)[number]))throw new AppError("FORBIDDEN","Your role cannot process wallet top-ups.");return staff;}
async function state(requestId:string){
 const [row]=await db.select({status:walletTopupRequests.status,reference:walletTopupRequests.reference,requestAgencyId:walletTopupRequests.agencyId,transactionId:walletTopupRequests.walletTransactionId,transactionAgencyId:walletTransactions.agencyId,transactionType:walletTransactions.type,transactionCurrency:walletTransactions.currency,amount:walletTransactions.amount,balanceAfter:walletTransactions.balanceAfter,walletReference:walletTransactions.reference}).from(walletTopupRequests).leftJoin(walletTransactions,eq(walletTopupRequests.walletTransactionId,walletTransactions.id)).where(eq(walletTopupRequests.id,requestId)).limit(1);
 if(!row)throw new AppError("NOT_FOUND","Top-up request not found.");
 const verified=verifiedTopupState(row);
 if(!verified)throw new AppError("TOPUP_STATUS_UNVERIFIED","Unable to verify the transaction. Refresh before taking another action.");
 return verified;
}
async function failure(error:unknown){
 if(error instanceof AppError){
 const status=error.code==="UNAUTHENTICATED"?401:error.code==="FORBIDDEN"?403:error.code==="NOT_FOUND"?404:error.code==="TOPUP_ALREADY_PROCESSED"?409:error.code==="TOPUP_STATUS_UNVERIFIED"?503:400;
 return json({code:error.code,error:localizeError(await getUiLocale(),error.message)},status);
 }
 if(error instanceof z.ZodError||error instanceof SyntaxError)return json({code:"VALIDATION"},400);
 logErrorOnce("wallet.topup.api_failed",error,{severity:"error",classification:"BUSINESS_FAILURE",result:"technical_failed",action:"wallet_topup"});
 return json({code:"INTERNAL"},503);
}
export async function GET(request:Request){try{await actor();return json(await state(id.parse(new URL(request.url).searchParams.get("requestId"))));}catch(error){return failure(error);}}
export async function POST(request:Request){
 const started=performance.now();
 try{
  if (!acceptsSameOriginForm(request)) return json({code:"FORBIDDEN"},403);
  const staff=await actor();
  const data=input.parse(JSON.parse((await readRequestBodyLimited(request,8192)).toString("utf8")));
  await processTopupRequest({...data,actor:staff,amount:data.decision==="CREDIT"?data.amount:undefined});
  const result=await state(data.requestId);
  logEvent({eventName:"wallet.topup.response",action:"wallet_topup",result:result.status,durationMs:Math.round(performance.now()-started)});
  return json(result);
 }catch(error){return failure(error);}
}
