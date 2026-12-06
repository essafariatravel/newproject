"use server";
import {requireStaff} from "@/lib/auth";
import {runAction} from "@/lib/action-helpers";
import {revalidatePath} from "next/cache";
import {proposeGrowthPromotion,reviewGrowthPromotion,recordGrowthFeedback} from "@/lib/growth-2027-governance";
const route="/admin/agency-growth/2027/governance";
export async function proposeGrowthAction(form:FormData){await runAction(route,async()=>{await proposeGrowthPromotion(await requireStaff(),form);revalidatePath(route);return "Proposal recorded; no price changed."})}
export async function reviewGrowthAction(form:FormData){await runAction(route,async()=>{await reviewGrowthPromotion(await requireStaff(),form);revalidatePath(route);return "Review recorded; no price changed."})}
export async function feedbackGrowthAction(form:FormData){await runAction(route,async()=>{await recordGrowthFeedback(await requireStaff(),form);revalidatePath(route);return "Commercial feedback recorded."})}
