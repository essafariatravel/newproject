import Link from "next/link";
import { PublicBrandLockup } from "@/components/public-brand-lockup";
import { UiLanguageSwitcher } from "@/components/ui-language-switcher";
import { premiumLoginCopy } from "@/lib/premium-login-copy";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";
import type { UiLocale } from "@/lib/ui-locale-values";

export function AccessMasthead({ locale, logoUrl, brandName, returnPath, receiptReference }: {
  locale: UiLocale;
  logoUrl: string | null;
  brandName: string;
  returnPath: string;
  receiptReference?: string;
}) {
  const registration = returnPath === "/agency/register" || returnPath === "/agency/register/success";
  const receipt = returnPath === "/agency/register/success";
  const languages = { locale, nextPath: receipt ? undefined : returnPath, sameDocument: receipt, receiptReference };
  const copy = premiumLoginCopy[locale];
  const home = seoLocalizedPublicPath("home", locale);
  return (
    <header className={registration ? "login-masthead home-header" : "login-masthead"}>
      <Link prefetch={false} href={home} className="login-brand" title={brandName} aria-label="ESSAFARIA VISA OS">
        <PublicBrandLockup logoUrl={logoUrl} />
      </Link>
      <Link prefetch={false} className="login-back" href={home} aria-label={copy.back}>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="m8 4-6 6 6 6m-6-6h16"/>
        </svg>
        <span>{copy.back}</span>
      </Link>
      <div className="login-languages-wide">
        <UiLanguageSwitcher {...languages} login />
      </div>
      <div className="login-languages-small">
        <UiLanguageSwitcher key={locale} {...languages} login compact />
      </div>
    </header>
  );
}
