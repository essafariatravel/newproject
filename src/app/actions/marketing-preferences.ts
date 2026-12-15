"use server";
import { requireAgencyUser,requireStaff } from "@/lib/auth";
import { runAction } from "@/lib/action-helpers";
import { getUiLocale } from "@/lib/ui-i18n";
import { revalidatePath } from "next/cache";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {ONBOARDING_COOKIE,ONBOARDING_SNOOZE_SECONDS,onboardingScope} from "@/lib/marketing-onboarding";
import {growthWritesAllowed} from "@/lib/agency-growth-access";
import { saveMarketingPreference,importMarketingSuppressions,importMarketingHistory,recordPhoneMarketingConsents } from "@/lib/marketing-preferences-data";
import { marketingCopy } from "@/lib/marketing-preferences-copy";
const profile="/portal/profile/marketing",admin="/admin/agency-growth/marketing";
export async function saveMarketingAction(form:FormData){await runAction(profile,async()=>{await saveMarketingPreference(await requireAgencyUser(),form);revalidatePath(profile);return marketingCopy[await getUiLocale()].saved})}
export async function importSuppressionAction(form:FormData){await runAction(admin,async()=>{await importMarketingSuppressions(await requireStaff(),form);revalidatePath(admin);return marketingCopy[await getUiLocale()].imported})}
export async function importHistoryAction(form:FormData){await runAction(admin,async()=>{const r=await importMarketingHistory(await requireStaff(),form);revalidatePath(admin);return marketingCopy[await getUiLocale()].imported+" "+r.inserted+" / "+(r.inserted+r.skipped)})}

export async function recordPhoneConsentAction(form:FormData){await runAction(admin,async()=>{const r=await recordPhoneMarketingConsents(await requireStaff(),form);revalidatePath(admin);revalidatePath(profile);return marketingCopy[await getUiLocale()].saved+" "+r.inserted+" / "+(r.inserted+r.skipped)})}

/** Snoozing only hides the invitation on this browser; it does not change consent. */
export async function snoozeMarketingOnboarding(){
 const u=await requireAgencyUser();
 if(u.role==="AGENCY_ADMIN"&&u.userStatus==="ACTIVE"&&!u.mustChangePassword&&!u.mfaPending&&growthWritesAllowed()){
  (await cookies()).set(ONBOARDING_COOKIE,onboardingScope(u.id,u.agencyId),{path:"/portal",httpOnly:true,secure:true,sameSite:"lax",maxAge:ONBOARDING_SNOOZE_SECONDS});
 }
 redirect("/portal");
}
export async function declineMarketingOnboarding(){
 await runAction("/portal/profile/marketing",async()=>{
  const u=await requireAgencyUser(),form=new FormData();
  form.set("frequency","none");
  await saveMarketingPreference(u,form);
  revalidatePath("/portal");
  revalidatePath("/portal/profile/marketing");
  return marketingCopy[await getUiLocale()].saved;
 });
}
