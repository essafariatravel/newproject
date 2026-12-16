"use server";
import {requireOpenPortalFeature} from "@/lib/portal-feature-access";
import {requireAgencyUser,requireStaff} from "@/lib/auth";
import {runAction} from "@/lib/action-helpers";
import {revalidatePath} from "next/cache";
import {createPartnerCode,verifyReferral,saveInAppPreference} from "@/lib/growth-2027-partners";
export async function createPartnerCodeAction(){await runAction("/portal/partners",async()=>{const user=await requireAgencyUser();await requireOpenPortalFeature("partners");await createPartnerCode(user);revalidatePath("/portal/partners");return "Referral link created."})}
export async function saveInAppPreferenceAction(form:FormData){await runAction("/portal/partners",async()=>{const user=await requireAgencyUser();await requireOpenPortalFeature("partners");await saveInAppPreference(user,form);revalidatePath("/portal/partners");revalidatePath("/portal");return "Preference saved."})}
export async function verifyReferralAction(form:FormData){await runAction("/admin/agency-growth/2027/partners",async()=>{await verifyReferral(await requireStaff(),form);revalidatePath("/admin/agency-growth/2027/partners");return "Referral verified; no financial reward granted."})}
