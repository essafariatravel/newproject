"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { recordDeliveryReview } from "@/lib/visa-os-gmail/bounces";

export async function reviewDelivery(_previous:string,form:FormData):Promise<string>{
  const actor=await requireUser();
  const mode=form.get("mode");
  if((mode!=="permanent"&&mode!=="corrected")||form.get("checked")!=="yes")return "incomplete";
  const id=String(form.get("dispatch")??"").trim();
  try{
    if(!await recordDeliveryReview(actor,id,mode))return "unchanged";
  }catch{return "failed";}
  revalidatePath("/admin/emails");
  return mode;
}
