import Link from "next/link";
import { AccessMasthead } from "@/components/access-masthead";
import type { ReactNode } from "react";
import { LoginWindow } from "@/components/login-window";
import { premiumLoginCopy } from "@/lib/premium-login-copy";
import type { UiLocale } from "@/lib/ui-locale-values";

export function PremiumLoginShell({ locale, logoUrl, brandName, returnPath, registerLabel, disclosure, children }: {
  locale: UiLocale;
  logoUrl: string | null;
  brandName: string;
  returnPath: string;
  registerLabel: string;
  disclosure: string;
  children: ReactNode;
}) {
  const copy = premiumLoginCopy[locale];

  return (
    <div className="premium-ui premium-login" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <AccessMasthead locale={locale} brandName={brandName} logoUrl={logoUrl} returnPath={returnPath} />
      <section className="login-composition" aria-labelledby="login-welcome">
        <LoginWindow />
        <div className="login-intro">
          <h1 id="login-welcome" key={locale}>
            <span>{copy.title[0]}</span>{" "}<span>{copy.title[1]}</span>
          </h1>
          <p>{copy.introduction}</p>
        </div>
        <div className="login-controls">
          {children}
          <p className="login-register">{copy.newPartner}{" "}<Link prefetch={false} href={`/agency/register?lang=${locale}`}>{registerLabel}</Link></p>
        </div>
      </section>
      <footer className="login-colophon">
        <span dir="ltr">© ESSAFARIA TRAVEL</span>
        <p>{disclosure.replace(". ", ".\n")}</p>
      </footer>
    </div>
  );
}
