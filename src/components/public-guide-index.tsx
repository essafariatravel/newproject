import Link from "next/link";
import type { UiLocale } from "@/lib/ui-locale-values";
import { PUBLIC_RESOURCE_COPY } from "@/lib/public-resources";
import { publicBrandCopy } from "@/lib/public-brand-copy";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";

const journal = {
  fr: { title: "Carnets d’agence", guides: ["Vérifier les pièces", "Suivre un dossier", "Choisir un partenaire"] },
  en: { title: "Agency journal", guides: ["Check the documents", "Follow a case", "Choose a partner"] },
  ar: { title: "دفاتر الوكالة", guides: ["مراجعة المستندات", "متابعة ملف", "اختيار شريك"] },
};

const prints = {
  "resource-document-check": ["ostuni", 1680, 2518],
  "resource-case-followup": ["st-gallen", 1680, 1121],
  "resource-partner-selection": ["alger", 1280, 960],
} as const;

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
  const copy = PUBLIC_RESOURCE_COPY[locale];
  const path = seoLocalizedPublicPath("resources", locale);
  return (
    <section className="journal" id="home-guides" aria-labelledby="journal-title">
      <header>
        <div>
          <p className="chapter-name">{copy.nav}</p>
          <h2 id="journal-title">{journal[locale].title}</h2>
        </div>
        <Link prefetch={false} className="flight-link" href={`${path}#academy`}>
          <span><svg className="flight-ahead" aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2 12h19M13 4l8 8-8 8" /></svg></span>
          {publicBrandCopy(locale).practice}
        </Link>
      </header>
      <nav aria-label={copy.nav}>
        {copy.guides.map(({ id, title }, index) => {
          const [photo, width, height] = prints[id];
          return <Link key={id} prefetch={false} href={`${path}#${id}`} aria-label={journal[locale].guides[index] + " — " + title}>
            <picture>
              <source media="(max-width: 1800px)" srcSet={`/images/travel/${photo}-${photo === "alger" ? "mobile" : "small"}.webp`} />
              <img src={`/images/travel/${photo}.webp`} width={width} height={height} alt="" loading="lazy" decoding="async" />
            </picture>
            <span>{journal[locale].guides[index]}
              <svg className="flight-ahead" aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 20 20 4M4 4h16v16" /></svg>
            </span>
          </Link>;
        })}
      </nav>
    </section>
  );
}
