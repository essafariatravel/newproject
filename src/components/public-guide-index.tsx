import Link from "next/link";
import type { UiLocale } from "@/lib/ui-locale-values";
import { PUBLIC_RESOURCE_COPY } from "@/lib/public-resources";
import { publicBrandCopy } from "@/lib/public-brand-copy";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";

const intro = {
  fr: "Préparez un dossier à l’aide des guides ou entraînez votre équipe avec un cas pratique de l’Academy.",
  en: "Use the guides to prepare a visa file or work through an Academy exercise with your team.",
  ar: "استعينوا بالأدلة لإعداد ملف التأشيرة أو تدرّبوا مع فريقكم على حالة عملية من الأكاديمية.",
};

export function PublicGuideIndex({ locale, onResources = false }: { locale: UiLocale; onResources?: boolean }) {
  const copy = PUBLIC_RESOURCE_COPY[locale];
  const path = onResources ? "" : seoLocalizedPublicPath("resources", locale);
  const entries = [{ id: "academy", title: publicBrandCopy(locale).practice }, ...copy.guides];

  return (
    <nav aria-label={copy.nav} className="public-guide-index">
      {entries.map(({ id, title }) => (
        <Link key={id} prefetch={false} href={`${path}#${id}`}>
          {title}
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d={onResources ? "M12 4v15m-6-6 6 6 6-6" : "M4 12h15m-6-6 6 6-6 6"} />
          </svg>
        </Link>
      ))}
    </nav>
  );
}

export function HomeGuides({ locale }: { locale: UiLocale }) {
  return (
    <section className="partner-access" aria-labelledby="home-guides">
      <div className="platform-width access-layout">
        <div>
          <h2 id="home-guides">{PUBLIC_RESOURCE_COPY[locale].nav}</h2>
          <p>{intro[locale]}</p>
        </div>
        <PublicGuideIndex locale={locale} />
      </div>
    </section>
  );
}
