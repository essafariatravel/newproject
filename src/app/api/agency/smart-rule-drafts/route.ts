import {getUiLocale} from "@/lib/ui-i18n";
import {NextResponse} from "next/server";
import {z} from "zod";
import {requireAgencyUser} from "@/lib/auth";
import {readRequestBodyLimited} from "@/lib/http-body";
import {compatibleMime} from "@/lib/upload-reliability";
import {AppError} from "@/lib/types";
import {smartDraftsEnabled,draftFactsSchema} from "@/lib/smart-rule-draft-policy";
import {createSmartDraft,listSmartDrafts,getSmartDraft,editSmartMember,addSmartMember,removeSmartMember,uploadSmartFile,reconfirmSmartFile,deleteSmartFile,deleteSmartDraft,verifySmartDraft,acknowledgeSmartCatalogue,submitSmartDraft,reuseSmartFamilyFile,listSmartReceipts} from "@/lib/smart-rule-draft-store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const id=z.string().uuid(),revision=z.number().int().min(0).max(2147483646),code=z.string().regex(/^[A-Z0-9_-]{1,120}$/),slot=z.number().int().min(0).max(2);
const draft={id,revision},member={...draft,memberId:id},file={...member,code,slot};
const actions=z.discriminatedUnion("action",[
 z.object({action:z.literal("create"),visaTypeId:id,initialMembers:z.array(draftFactsSchema).min(1).max(5).optional()}).strict(),
 z.object({action:z.literal("list")}).strict(),
 z.object({action:z.literal("receipts")}).strict(),
 z.object({action:z.literal("get"),id}).strict(),
 z.object({action:z.literal("editMember"),...member,facts:draftFactsSchema}).strict(),
 z.object({action:z.literal("addMember"),...draft}).strict(),
 z.object({action:z.literal("removeMember"),...member}).strict(),
 z.object({action:z.literal("reconfirmFile"),...file}).strict(),
 z.object({action:z.literal("deleteFile"),...file}).strict(),
 z.object({action:z.literal("delete"),...draft}).strict(),
 z.object({action:z.literal("verify"),...draft}).strict(),
 z.object({action:z.literal("ackCatalogue"),...draft}).strict(),
 z.object({action:z.literal("reuseFamily"),...file,sourceMemberId:id,sourceSlot:slot,confirmed:z.literal(true)}).strict(),
 z.object({action:z.literal("submit"),...draft,expectedFee:z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/)}).strict()
]);
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function POST(req:Request){
 if(!smartDraftsEnabled()||req.headers.get("origin")!==new URL(req.url).origin)return reply({code:"NOT_FOUND"},404);
 try{
  const actor=await requireAgencyUser();
  const multipart=req.headers.get("content-type")?.startsWith("multipart/form-data");
  const raw=await readRequestBodyLimited(req,multipart?3*1024*1024:16*1024);
  if(multipart){
   const body=await new Request(req.url,{method:"POST",headers:req.headers,body:new Uint8Array(raw)}).formData();
   const parsed=z.object(file).strict().parse({id:body.get("id"),revision:Number(body.get("revision")??-1),memberId:body.get("memberId"),code:body.get("code"),slot:Number(body.get("slot")??-1)});
   const f=body.get("file");if(!(f instanceof File))throw new AppError("VALIDATION","Choose a file.");
   return reply(await uploadSmartFile(actor,{...parsed,file:{name:f.name,type:compatibleMime(f.name,f.type),data:Buffer.from(await f.arrayBuffer())}}));
  }
  const x=actions.parse(JSON.parse(raw.toString("utf8")));
  switch(x.action){
   case "create":return reply(await createSmartDraft(actor,x.visaTypeId,x.initialMembers),201);
   case "list":return reply({drafts:await listSmartDrafts(actor)});
   case "receipts":return reply({receipts:await listSmartReceipts(actor)});
   case "get":return reply(await getSmartDraft(actor,x.id,await getUiLocale()));
   case "editMember":return reply(await editSmartMember(actor,x.id,x.revision,x.memberId,x.facts));
   case "addMember":return reply(await addSmartMember(actor,x.id,x.revision));
   case "removeMember":return reply(await removeSmartMember(actor,x.id,x.revision,x.memberId));
   case "reconfirmFile":return reply(await reconfirmSmartFile(actor,x.id,x.revision,x.memberId,x.code,x.slot));
   case "deleteFile":return reply(await deleteSmartFile(actor,x.id,x.revision,x.memberId,x.code,x.slot));
   case "delete":return reply(await deleteSmartDraft(actor,x.id,x.revision));
   case "verify":return reply(await verifySmartDraft(actor,x.id,x.revision));
   case "ackCatalogue":return reply(await acknowledgeSmartCatalogue(actor,x.id,x.revision));
   case "submit":return reply(await submitSmartDraft(actor,x.id,x.revision,x.expectedFee));
   case "reuseFamily":return reply(await reuseSmartFamilyFile(actor,x));
  }
 }catch(e){
  const code=e instanceof AppError?e.code:e instanceof z.ZodError||e instanceof SyntaxError?"VALIDATION":"INTERNAL";
  return reply({code},code==="UNAUTHENTICATED"?401:code==="FORBIDDEN"?403:code==="RULE_DRAFT_CONFLICT"||code==="RULE_DRAFT_REVIEW"?409:code==="RULE_DRAFT_UNAVAILABLE"?503:code==="INTERNAL"?500:400);
 }
}
