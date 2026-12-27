"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { RegistrationLocale } from "@/lib/i18n";
import type { RegistrationSection } from "./registration-ui";

export function RegistrationSpread({ locale, title, introduction, alreadyPartner, signIn, agencyName, city, section, children }: {
  locale: RegistrationLocale;
  title: string;
  introduction: string;
  alreadyPartner: string;
  signIn: string;
  agencyName?: string;
  city?: string;
  section?: RegistrationSection;
  children: ReactNode;
}) {
  const name = agencyName?.trim();
  const router = useRouter();

  useEffect(() => {
    if (document.documentElement.lang !== locale) router.refresh();
  }, [locale, router]);

  return (
    <section className="public-front-page front-register" dir={locale === "ar" ? "rtl" : "ltr"}
      lang={locale} aria-labelledby="register-title">
      <div className="registration-spread-inner">
        <div className="registration-intro">
          <h1 id="register-title">{title}</h1>
          <p className="registration-intro-text">{introduction}</p>
          {section && (
            <div className="registration-horizon" aria-hidden="true" data-section={section}>
              <img src="/images/agency/eg-river.webp" alt="" width="1440" height="565" />
              {name && (
                <div className="registration-imprint">
                  <strong dir="auto">{name}</strong>
                  {city?.trim() && <span dir="auto">{city.trim()}</span>}
                </div>
              )}
            </div>
          )}
          <p className="registration-access">{alreadyPartner} <Link prefetch={false} href={"/login?lang=" + locale}>{signIn}</Link></p>
        </div>
        <div className="registration-sheet">{children}</div>
      </div>
    </section>
  );
}
