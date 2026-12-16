import Link from "next/link";
import type { Metadata } from "next";
import { getUiLocale } from "@/lib/ui-i18n";
import { publicBrandCopy } from "@/lib/public-brand-copy";
import { registrationCopy } from "@/lib/i18n";
import { buildPublicMetadata } from "@/lib/seo";
import { PublicVisaChapters } from "@/components/public-visa-chapters";
import { HomeGuides } from "@/components/public-guide-index";
import { PublicActionLabel } from "@/components/public-action-label";
import { PublicFlightCover } from "@/components/public-flight-cover";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildPublicMetadata("home", await getUiLocale());
}

const entry = {
  en: { partnership: "Partner with ESSAFARIA", details: "Partnership details", contact: "Contact the visa desk" },
  fr: { partnership: "Devenez partenaire ESSAFARIA", details: "Le partenariat", contact: "Contacter le service visas" },
  ar: { partnership: "انضمّوا إلى شركاء ESSAFARIA", details: "تفاصيل الشراكة", contact: "تواصلوا مع مكتب التأشيرات" },
} as const;

const cover = {
  fr: { title: "Les visas,", emphasis: "côté agence.", demo: "Essayer la démo", caption: "Agences de voyages en Algérie" },
  en: { title: "Visa applications,", emphasis: "in one place.", demo: "Try the demo", caption: "For travel agencies in Algeria" },
  ar: { title: "تأشيرات مسافريكم", emphasis: "في مكان واحد", demo: "جرّبوا المنصة", caption: "لوكالات السفر في الجزائر" },
} as const;

export default async function HomePage() {
  const locale = await getUiLocale();
  const copy = publicBrandCopy(locale);
  const labels = entry[locale];
  const registration = registrationCopy(locale);
  const heading = cover[locale];
  return (
    <div className="platform-home">
      <PublicFlightCover locale={locale}>
        <div className="film-copy">
          <p className="film-audience">{heading.caption}</p>
          <h1 id="public-hero-title">
            <span><span>{heading.title}</span></span>{" "}
            <span><em>{heading.emphasis}</em></span>
          </h1>
          <p className="film-intro">{copy.intro}</p>
          <div className="film-actions">
            <Link href={`/agency/register?lang=${locale}`} className="public-cta platform-primary"><PublicActionLabel locale={locale}>{copy.partner}</PublicActionLabel>
              <svg aria-hidden="true" className="directional-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>
            </Link>
            <a className="film-demo" href="#visa-services">{heading.demo}
              <svg aria-hidden="true" width="17" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M9 1v15M3 10l6 6 6-6"/>
              </svg>
            </a>
          </div>
        </div>
      </PublicFlightCover>
      <PublicVisaChapters locale={locale} />
      <section id="agency-access" className="partner-access" aria-labelledby="partner-title">
        <div className="platform-width access-layout">
          <picture className="journey-image">
            <source media="(max-width: 680px)" srcSet="/images/travel/cape-greco-small.webp" />
            <img src="/images/travel/cape-greco.webp" alt="" loading="lazy" decoding="async" width="1680" height="1095" />
          </picture>
          <div className="partner-copy">
            <h2 id="partner-title">{labels.partnership}</h2>
            <p>{copy.applyBody}</p>
            <div className="access-process">
              <ol>{registration.success.nextSteps.map(step => <li key={step}>{step}</li>)}</ol>
            </div>
            <div className="access-links">
              <Link href={`/agency/register?lang=${locale}`} className="public-cta platform-primary"><PublicActionLabel locale={locale}>{copy.partner}</PublicActionLabel></Link>
              <Link href={seoLocalizedPublicPath("b2b", locale)}>{labels.details}</Link>
            </div>
            <Link className="partner-contact" href={seoLocalizedPublicPath("contact", locale)}>{labels.contact}</Link>
          </div>
        </div>
      </section>
      <HomeGuides locale={locale} />
    </div>
  );
}
