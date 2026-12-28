"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createSession, destroySession, requirePasswordChangeSession, setSessionCookie, touchCurrentSession } from "@/lib/auth";
import { changeAccountPassword } from "@/lib/account-security";
import { assertPublicBotProtection } from "@/lib/bot-protection";
import { botProtectionError } from "@/lib/bot-protection-copy";
import { AppError, isAgencyRole } from "@/lib/types";
import type { ActionState } from "@/components/forms";
import { runAction } from "@/lib/action-helpers";
import { getUiLocale } from "@/lib/ui-i18n";
import { passwordLogin } from "@/lib/password-login";
import { resumeMail } from "@/lib/visa-os-gmail/messages/links.mjs";
import { mfaEnforcementEnabled } from "@/lib/mfa-policy";

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await passwordLogin(formData, await getUiLocale());
  if ("destination" in result) redirect(result.destination);
  return result.state;
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

/** Called only by the shell's real user-interaction timer, never background polls. */
export async function touchSessionAction(): Promise<{ expired: boolean }> {
  return { expired: !await touchCurrentSession() };
}

/* ---------------- Phase 2.2 §11 — forced first password change ---------------- */

const changePasswordSchema = z.object({
  current: z.string().min(1, "Enter your current password."),
  password: z
    .string()
    .min(12, "Use at least 12 characters, preferably a unique passphrase.")
    .max(200),
  confirm: z.string(),
});

/**
 * The ONLY action allowed while `mustChangePassword` is set
 * (requireUser() blocks other protected mutations; this action accepts both
 * normal password changes and the required first password change).
 * The new hash is stored, the flag is cleared, and a PASSWORD_CHANGED audit
 * row records the actor + timestamp — never any secret material.
 */
export async function changePasswordAction(formData: FormData): Promise<void> {
  let successPath = "/change-password";
  const fragment = formData.get("mailFragment");
  const route = typeof fragment === "string" ? fragment : "";
  await runAction(resumeMail("/change-password", route), async () => {
    const user = await requirePasswordChangeSession();
    try { await assertPublicBotProtection(formData, "password_change", await headers()); }
    catch (error) { throw new AppError("BOT_INVALID", botProtectionError(await getUiLocale(), error)); }
    const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues[0]?.message ?? "Check the form values.");
    if (parsed.data.password !== parsed.data.confirm) {
      throw new AppError("VALIDATION", "The confirmation does not match the new password.");
    }
    if (parsed.data.password === parsed.data.current) {
      throw new AppError("VALIDATION", "Choose a different password.");
    }
    const version = await changeAccountPassword(user, parsed.data.current, parsed.data.password);
    const session = await createSession(user.id, { expectedCredentialVersion: version });
    await setSessionCookie(session.token, session.expiresAt);
    if (user.mustChangePassword) {
      const home = isAgencyRole(user.role) ? "/portal" : mfaEnforcementEnabled() ? "/mfa" : "/admin";
      successPath = resumeMail(home, route);
    }
    return "Password updated. Welcome!";
  }, { successPath: () => successPath });
}
