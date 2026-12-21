"use client";

import { useState } from "react";
import { requestRecoveryAction, type RecoveryState } from "@/app/actions/recovery";
import { TurnstileField, useProtectedAction } from "@/components/turnstile-field";
import type { TurnstilePublicConfig } from "@/lib/turnstile-config";
import { SubmitButton } from "@/components/forms";
import { identityT } from "@/lib/identity-copy";
import type { UiLocale } from "@/lib/ui-i18n";

export function RecoveryForm({ locale, botConfig, pendingLabel }: {
  locale: UiLocale;
  botConfig: TurnstilePublicConfig;
  pendingLabel: string;
}) {
  const { state, formAction, pending, verified, setVerified, challenge } = useProtectedAction<RecoveryState>(requestRecoveryAction, {}, botConfig, locale);
  const [dismissed, setDismissed] = useState<RecoveryState | null>(null);
  const confirmation = state !== dismissed ? state.message : undefined;
  const t = identityT(locale);
  return <form action={formAction} onReset={event => event.preventDefault()} aria-busy={pending} className="access-form">
    <div>
      <label className="label" htmlFor="recovery-identifier">{t("Email")}</label>
      <input id="recovery-identifier" name="identifier" className="input" type="email" required maxLength={254} autoComplete="username" dir="ltr" readOnly={pending}
        onChange={() => { if (confirmation) setDismissed(state); }} />
    </div>
    <TurnstileField ref={challenge} config={botConfig} action="account_recovery" locale={locale} onVerified={setVerified} />
    <SubmitButton disabled={!verified || Boolean(confirmation)} className="access-submit" pendingLabel={pendingLabel}>{t("Request access help")}</SubmitButton>
    {state.error ? <p role="alert" className="access-error">{t(state.error)}</p> : null}
    <div role="status" aria-live="polite" className="empty:hidden">
      {confirmation ? (
        <>
          <p className="access-status">{t(confirmation)}</p>
          <button className="access-return" type="button" onClick={() => {
            const input = document.getElementById("recovery-identifier");
            if (input instanceof HTMLInputElement) {
              input.value = "";
              input.focus();
            }
            setDismissed(state);
          }}>
            {({ fr: "Utiliser une autre adresse", en: "Use another email address", ar: "استخدام بريد إلكتروني آخر" })[locale]}
          </button>
        </>
      ) : null}
    </div>
  </form>;
}
