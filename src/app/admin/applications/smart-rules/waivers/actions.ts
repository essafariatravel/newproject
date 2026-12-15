"use server";
import {redirect} from "next/navigation";
import {z} from "zod";
import {requireUser} from "@/lib/auth";
import {setSmartWaiver} from "@/lib/smart-rule-draft-store";
const input=z.object({id:z.string().uuid(),revision:z.coerce.number().int().min(0).max(2147483646),memberId:z.string().uuid(),code:z.string().regex(/^[A-Z0-9_-]{1,120}$/),reason:z.string().trim().min(10).max(500),mode:z.enum(["grant","revoke"])});
export async function smartWaiverAction(form:FormData){
 const actor=await requireUser();
 const parsed=input.safeParse(Object.fromEntries(["id","revision","memberId","code","reason","mode"].map(k=>[k,form.get(k)])));
 if(!parsed.success)redirect("/admin/applications/smart-rules/waivers?result=invalid");
 const x=parsed.data;let result="ok";
 try{await setSmartWaiver(actor,{...x,revoke:x.mode==="revoke"})}catch{result="failed"}
 redirect("/admin/applications/smart-rules/waivers?draft="+encodeURIComponent(x.id)+"&result="+result);
}
