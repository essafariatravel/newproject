import { headers } from "next/headers";
import type { ActionState } from "@/components/forms";
import { setSessionCookie, signInWithPassword } from "@/lib/auth";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { assertPublicBotProtection, publicClientIp } from "@/lib/bot-protection";
import { botProtectionError } from "@/lib/bot-protection-copy";
import { localizeError } from "@/lib/i18n-content";
import { PasswordLoginLockedError } from "@/lib/login-lockout";
import { loginLockoutCopy } from "@/lib/login-lockout-copy";
import { mfaEnforcementEnabled } from "@/lib/mfa-policy";
import { logEvent, pseudonymizeIdentifier } from "@/lib/observability";
import { AppError, isAgencyRole } from "@/lib/types";
import type { UiLocale } from "@/lib/ui-locale-values";

type LoginOutcome = "invalid_input" | "challenge_rejected" | "rate_limited" | "locked" | "rejected" | "password_verified" | "unavailable";
type PasswordLoginResult =
  | { destination: "/change-password" | "/mfa" | "/portal" | "/admin" }
  | { state: ActionState; unavailable?: boolean };

export async function passwordLogin(formData: FormData, locale: UiLocale): Promise<PasswordLoginResult> {
  const started = performance.now();
  const report = (outcome: LoginOutcome, actorRole?: string, actorId?: string) => {
    logEvent({
      eventName: "auth.password_login",
      route: "/login",
      result: outcome,
      severity: outcome === "unavailable" ? "error" : "info",
      durationMs: Math.round(performance.now() - started),
      actorRole,
      resourceRef: pseudonymizeIdentifier(actorId),
    });
  };
  const fail = (outcome: LoginOutcome, message: string): PasswordLoginResult => {
    report(outcome);
    return { state: { error: localizeError(locale, message) }, unavailable: outcome === "unavailable" };
  };
  const email = String(formData.get("identifier") ?? formData.get("email") ?? "").trim().slice(0, 254);
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return fail("invalid_input", "Enter your registered email and password.");
  }
  if (password.length > 200) {
    return fail("invalid_input", "Invalid email or password.");
  }
  const hdrs = await headers();
  try {
    await assertPublicBotProtection(formData, "password_login", hdrs);
  } catch (error) {
    report("challenge_rejected");
    return { state: { error: botProtectionError(locale, error) } };
  }
  let user;
  try {
    // These request budgets are independent of the agency password lock.
    // Preserve the original Production scopes, subjects and thresholds.
    const ip = publicClientIp(hdrs);
    if (!ip) return fail("unavailable", "Service temporarily unavailable. Please try again.");
    const subject = email.includes("@") ? email.toLowerCase() : email.normalize("NFKC").toLowerCase();
    const ipAllowed = await consumeAuthRateLimit("login-ip", ip, 40, 15 * 60_000);
    const identityAllowed = await consumeAuthRateLimit("login-identity", subject, 10, 15 * 60_000);
    if (!ipAllowed || !identityAllowed) return fail("rate_limited", "Sign-in is temporarily unavailable. Please try again later.");
    const session = await signInWithPassword(email, password);
    user = session.user;
    await setSessionCookie(session.token, session.expiresAt);
  } catch (err) {
    if (err instanceof PasswordLoginLockedError) {
      // This error can only follow a correct password and an active agency
      // identity rechecked inside the session transaction. Never infer it by email.
      report("locked");
      return { state: { error: loginLockoutCopy(locale).locked, retryAfterSeconds: err.retryAfterSeconds } };
    }
    if (err instanceof AppError) return fail("rejected", err.message);
    return fail("unavailable", "Service temporarily unavailable. Please try again.");
  }
  report("password_verified", user.role, user.id);
  if (user.mustChangePassword) return { destination: "/change-password" };
  if (!user.agencyId && mfaEnforcementEnabled()) return { destination: "/mfa" };
  return { destination: isAgencyRole(user.role) ? "/portal" : "/admin" };
}
