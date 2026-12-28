"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/types";
import { closeRecoveryRequest, issueAccessToken, RECOVERY_LIMIT_REACHED, requestAccountRecovery, requestInvitationReview, resetAccountFromToken } from "@/lib/account-recovery";
import { runAction } from "@/lib/action-helpers";
import { getUiLocale } from "@/lib/ui-i18n";
import { localizeError } from "@/lib/i18n-content";
import { assertPublicBotProtection, publicClientIp } from "@/lib/bot-protection";
import { botProtectionError } from "@/lib/bot-protection-copy";

export interface RecoveryState { message?: string; error?: string; link?: string; expiresAt?: string }

export async function requestRecoveryAction(_previous: RecoveryState, form: FormData): Promise<RecoveryState> {
  const hdrs = await headers();
  try { await assertPublicBotProtection(form, "account_recovery", hdrs); }
  catch (error) { return { error: botProtectionError(await getUiLocale(), error) }; }
  const ip = publicClientIp(hdrs);
  const renewal = form.get("purpose") === "RENEW_INVITATION";
  const identifier = String(form.get("identifier") ?? "");
  const result = renewal ? await requestInvitationReview(identifier, ip) : await requestAccountRecovery(identifier, ip);
  // Only the per-identifier limit is public. Never expose eligibility or delivery status.
  if (result === RECOVERY_LIMIT_REACHED) {
    return { error: "The daily limit of 3 requests for this email address has been reached. Try again after midnight (Algiers time)." };
  }
  if (renewal) return { message: "If your invitation is eligible, our team will review the request. No further action is needed." };
  return { message: "If the account is eligible, you’ll receive a reset link by email." };
}

/** Serialized response shows the raw link once. It is never put in redirect/query/log/audit data. */
export async function generateAccessLinkAction(_previous: RecoveryState, form: FormData): Promise<RecoveryState> {
  try {
    const actor = await requireUser();
    const userId = z.string().uuid().parse(form.get("userId"));
    const requestId = form.get("requestId") ? z.string().uuid().parse(form.get("requestId")) : undefined;
    const purpose = form.get("purpose") === "ACTIVATION" ? "ACTIVATION" : "PASSWORD_RESET";
    const issued = await issueAccessToken(actor, userId, purpose, requestId);
    revalidatePath("/admin/recovery");
    if(requestId&&purpose==="ACTIVATION") return {message:"The invitation has been queued. Do not send a second link."};
    return { link: `/reset-access/${issued.token}`, expiresAt: issued.expiresAt.toISOString(), message: "Copy this single-use link now and share it securely with the user. Previous links were revoked." };
  } catch (err) {
    return { error: localizeError(await getUiLocale(),err instanceof AppError ? err.message : "The access link could not be generated.") };
  }
}

export async function resetAccessAction(_previous: RecoveryState, form: FormData): Promise<RecoveryState> {
  const locale = await getUiLocale();
  try { await assertPublicBotProtection(form, "access_reset", await headers()); }
  catch (error) { return { error: botProtectionError(locale, error) }; }
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { error: localizeError(locale,"The confirmation does not match the new password.") };
  try { await resetAccountFromToken(String(form.get("token") ?? ""), password); }
  catch (err) { return { error: localizeError(locale,err instanceof AppError ? err.message : "The password could not be updated. Please try again.") }; }
  redirect("/login?reset=complete");
}

export async function closeRecoveryAction(form: FormData): Promise<void> {
  await runAction("/admin/recovery", async () => {
    await closeRecoveryRequest(await requireUser(), z.string().uuid().parse(form.get("requestId")));
    revalidatePath("/admin/recovery");
    return "Recovery request closed.";
  });
}
