"use server";
import { requireAgencyUser,requireStaff } from "@/lib/auth";
import { runAction } from "@/lib/action-helpers";
import { getUiLocale } from "@/lib/ui-i18n";
import { revalidatePath } from "next/cache";
import { saveMarketingPreference,importMarketingSuppressions,importMarketingHistory } from "@/lib/marketing-preferences-data";
import { marketingCopy } from "@/lib/marketing-preferences-copy";
const profile="/portal/profile/marketing",admin="/admin/agency-growth/marketing";
export async function saveMarketingAction(form:FormData){await runAction(profile,async()=>{await saveMarketingPreference(await requireAgencyUser(),form);revalidatePath(profile);return marketingCopy[await getUiLocale()].saved})}
export async function importSuppressionAction(form:FormData){await runAction(admin,async()=>{await importMarketingSuppressions(await requireStaff(),form);revalidatePath(admin);return marketingCopy[await getUiLocale()].imported})}
export async function importHistoryAction(form:FormData){await runAction(admin,async()=>{const r=await importMarketingHistory(await requireStaff(),form);revalidatePath(admin);return marketingCopy[await getUiLocale()].imported+" "+r.inserted+" / "+(r.inserted+r.skipped)})}
