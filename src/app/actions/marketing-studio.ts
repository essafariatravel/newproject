"use server";
import {requireStaff} from "@/lib/auth";
import {runAction} from "@/lib/action-helpers";
import {revalidatePath} from "next/cache";
import {saveStudioPlan,cancelStudioPlan} from "@/lib/marketing-studio-data";
const route="/admin/agency-growth/studio";
export async function saveStudioAction(form:FormData){let id="";await runAction(route,async()=>{id=await saveStudioPlan(await requireStaff(),form);revalidatePath(route);return "Campaign plan saved."},{successPath:()=>route+"?edit="+encodeURIComponent(id)})}
export async function cancelStudioAction(form:FormData){await runAction(route,async()=>{await cancelStudioPlan(await requireStaff(),form.get("id"),form.get("expectedRevision"));revalidatePath(route);return "Campaign plan cancelled."})}
