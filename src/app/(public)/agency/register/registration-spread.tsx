"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { RegistrationLocale } from "@/lib/i18n";
import { registrationUi, type RegistrationSection } from "./registration-ui";

export function RegistrationSpread({ locale, title, introduction, alreadyPartner, signIn, agencyName, section, children }: {
  locale: RegistrationLocale;
  title: string;
  introduction: string;
  alreadyPartner: string;
  signIn: string;
  agencyName?: string;
  section?: RegistrationSection;
  children: ReactNode;
}) {
  const text = registrationUi[locale];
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
          {section === "company" && (
            <aside className="registration-preflight">
              <h2>{text.start}</h2>
              <p>{text.prepare}</p>
              <p>{text.noFiles}</p>
            </aside>
          )}
          {section && section !== "company" && agencyName?.trim() && (
            <div className="registration-preflight">
              <h2>{text.agency}</h2>
              <p><bdi>{agencyName.trim()}</bdi></p>
            </div>
          )}
          <p className="registration-access">{alreadyPartner} <Link href={"/login?lang=" + locale}>{signIn}</Link></p>
        </div>
        <div className="registration-sheet">{children}</div>
      </div>
    </section>
  );
}
