"use client";

import { resumeMail } from "@/lib/visa-os-gmail/messages/links.mjs";
import { suggestedAddress } from "@/lib/email-domain-hint";
import { premiumLoginCopy } from "@/lib/premium-login-copy";
import type { ActionState } from "@/components/forms";
import type { UiLocale } from "@/lib/ui-i18n";
import type { TurnstilePublicConfig } from "@/lib/turnstile-config";
import { TurnstileField, useProtectedAction } from "@/components/turnstile-field";
import { PasswordField, SubmitButton, initialActionState } from "@/components/forms";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { releaseRecoveryCopy } from "@/lib/release-recovery-copy";
import { postVersionedForm } from "@/lib/versioned-form-client";
import { botProtectionCopy } from "@/lib/bot-protection-copy";
import { loginLockoutCopy } from "@/lib/login-lockout-copy";

/**
 * Form only. The page (src/app/(public)/login/page.tsx) owns the layout
 * wrapper, the single welcome heading and the subtitle, so this component must
 * not repeat them.
 */
export interface LoginCopy {
  email: string;
  emailExample: string;
  password: string;
  signIn: string;
  signingIn: string;
  forgotPassword: string;
  showPassword: string;
  hidePassword: string;
}

export function LoginForm({ copy, locale, botConfig }: { copy: LoginCopy; locale: UiLocale; botConfig: TurnstilePublicConfig }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [checkSession, setCheckSession] = useState(false);
  const recovery = releaseRecoveryCopy(locale);
  const submit = useCallback(async (_previous: ActionState, form: FormData): Promise<ActionState> => {
    form.set("locale", locale);
    const clearPassword = () => {
      const password = formRef.current?.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
    };
    try {
      const response = await postVersionedForm("/api/auth/password/v1", form);
      if (response.status === 404 || response.status === 405) {
        clearPassword();
        setCheckSession(true);
        return { error: recovery.updated };
      }
      if (response.status !== 200 && response.status !== 503) return { error: botProtectionCopy(locale).unavailable };
      const result = await response.json();
      if (["/change-password", "/mfa", "/portal", "/admin"].includes(result.destination)) {
        window.location.assign(resumeMail(result.destination, window.location.hash));
        return {};
      }
      if (typeof result.error === "string") {
        return { error: result.error, retryAfterSeconds: result.retryAfterSeconds };
      }
    } catch {
      // A lost response can follow a successful session creation. Check the
      // current cookie with a GET before asking for another credential submission.
    }
    clearPassword();
    setCheckSession(true);
    return { error: recovery.uncertain };
  }, [locale, recovery]);
  const { state, formAction, pending, verified, setVerified, challenge } =
    useProtectedAction<ActionState>(submit, initialActionState, botConfig, locale);
  const submittedIdentifier = useRef("");
  const [currentIdentifier, setCurrentIdentifier] = useState("");
  const [caps, setCaps] = useState(false);
  const email = useRef<HTMLInputElement>(null);
  const bindEmail = useCallback((input: HTMLInputElement | null) => {
    email.current = input;
    // Sync a value typed or autofilled while the server-rendered form was loading.
    if (input?.value) setCurrentIdentifier(input.value);
  }, []);
  const candidate = suggestedAddress(currentIdentifier);
  const cue = premiumLoginCopy[locale];
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    const seconds = state.retryAfterSeconds;
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
      setRemaining(null);
      return;
    }
    const endAt = Date.now() + Math.min(600, Math.ceil(seconds)) * 1000;
    const update = () => setRemaining(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [state]);

  // A temporary agency lock must never disable login for a different identity (e.g. Staff).
  const lockedResult = typeof state.retryAfterSeconds === "number" && state.retryAfterSeconds > 0 &&
    currentIdentifier.trim().toLowerCase() === submittedIdentifier.current;
  const remainingSeconds = Math.max(0, remaining ?? state.retryAfterSeconds ?? 0);
  const stillLocked = lockedResult && remainingSeconds > 0;
  const countdown = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;
  const lockedCopy = loginLockoutCopy(locale);

  return (
      <form ref={formRef} action={formAction} aria-busy={pending || undefined} onSubmit={event => { submittedIdentifier.current = String(new FormData(event.currentTarget).get("identifier") ?? "").trim().toLowerCase(); }} onReset={event => event.preventDefault()} className="login-form">
        {state.error ? (
          <div role="alert" className="premium-notice" data-tone="error">
            {lockedResult ? (
              <>
                <p>{lockedCopy.locked}</p>
                {stillLocked ? (
                  <p className="mt-2 font-medium">
                    {lockedCopy.remaining}{" "}
                    <span role="timer" aria-live="off" dir="ltr" className="inline-block font-semibold tabular-nums" data-testid="login-lockout-countdown">
                      {countdown}
                    </span>
                  </p>
                ) : <p className="mt-2">{lockedCopy.ready}</p>}
              </>
            ) : state.error}
            {checkSession && <div><button type="button" className="underline" onClick={() => window.location.reload()}>{recovery.reload}</button></div>}
          </div>
        ) : null}
        <div>
          <label htmlFor="email" className="label">{copy.email}</label>
          <input
            id="email"
            ref={bindEmail}
            name="identifier"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={candidate ? "login-correction" : undefined}
            type="email"
            placeholder={copy.emailExample}
            value={currentIdentifier}
            onChange={event => setCurrentIdentifier(event.target.value)}
            autoComplete="username"
            maxLength={254}
            dir="ltr"
            required
            className="input"
          />
          {candidate && (
            <button type="button" className="login-correction" id="login-correction" disabled={pending}
              onClick={() => { setCurrentIdentifier(candidate); email.current?.focus(); }}>
              {cue.alternative} <bdi dir="ltr">{candidate}</bdi>
            </button>
          )}
        </div>
        <div className="login-secret"
          onKeyDown={event => setCaps(event.getModifierState("CapsLock"))}
          onKeyUp={event => setCaps(event.getModifierState("CapsLock"))}
          onBlur={() => setCaps(false)}>
          <PasswordField className="login-password" focusToggleOnClick id="password" name="password" label={copy.password} autoComplete="current-password" required showRequiredMark={false} minLength={0} hint="" showLabel={copy.showPassword} hideLabel={copy.hidePassword}/>
          <div className="login-recovery">
            <span role="status">{caps && cue.caps}</span>
            <Link prefetch={false} href={`/forgot-password?lang=${locale}`}>{copy.forgotPassword}</Link>
          </div>
        </div>
        <div className="login-verification"><TurnstileField ref={challenge} config={botConfig} action="password_login" locale={locale} onVerified={setVerified} /></div>
        <SubmitButton disabled={!verified || stillLocked || checkSession} className="premium-button" pendingLabel={copy.signingIn}>
          {copy.signIn}
        </SubmitButton>
      </form>
  );
}
