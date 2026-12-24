import Link from "next/link";
import type { UiLocale } from "@/lib/ui-locale-values";
import { PUBLIC_RESOURCE_COPY } from "@/lib/public-resources";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";

const journal = {
  fr: {
    title: "Guides pour votre agence", all: "Tous les guides",
    guides: ["Vérifier les pièces", "Suivre un dossier", "Choisir un partenaire", "ESSAFARIA Academy"],
    topics: ["Passeport et justificatifs", "Compléments et réponses", "Services et responsabilités", "Contrôle des documents"],
  },
  en: {
    title: "Guides for your agency", all: "All guides",
    guides: ["Check documents", "Track an application", "Choose a partner", "ESSAFARIA Academy"],
    topics: ["Passport and supporting documents", "Requests and replies", "Services and responsibilities", "Document review"],
  },
  ar: {
    title: "أدلة لوكالتكم", all: "جميع الأدلة",
    guides: ["مراجعة المستندات", "متابعة الطلب", "اختيار شريك", "أكاديمية ESSAFARIA"],
    topics: ["جواز السفر والوثائق", "طلبات الاستكمال والردود", "الخدمات والمسؤوليات", "التحقق من الوثائق"],
  },
} as const;

const prints = {
  "resource-document-check": ["ostuni", 1680, 2518],
  "resource-case-followup": ["st-gallen", 1680, 1121],
  "resource-partner-selection": ["cape-greco", 1680, 1095],
  academy: ["alger", 1280, 960],
} as const;

export function PublicGuideIndex({ locale, onResources = false }: { locale: UiLocale; onResources?: boolean }) {
  const copy = PUBLIC_RESOURCE_COPY[locale];
  const path = onResources ? "" : seoLocalizedPublicPath("resources", locale);
  const entries = [...copy.guides, { id: "academy", title: "ESSAFARIA Academy" }] as const;

  return (
    <nav aria-label={copy.nav} className="public-guide-index">
      {entries.map(({ id, title }) => (
        <Link key={id} prefetch={false} href={`${path}#${id}`}>
          <img width="84" height="58" loading="lazy" decoding="async" alt=""
            src={`/images/travel/${prints[id][0]}-${id === "academy" ? "mobile" : "small"}.webp`} />
          <span>{title}</span>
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
  const labels = journal[locale];
  const entries = [...copy.guides, { id: "academy" }] as const;
  return (
    <section className="journal" id="home-guides" aria-labelledby="journal-title">
      <header>
        <h2 id="journal-title">{labels.title}</h2>
        <Link prefetch={false} className="journey-link" href={path}>
          {labels.all}
          <svg className="flight-ahead" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 12h16m-6-6 6 6-6 6" />
          </svg>
        </Link>
      </header>
      <nav aria-label={copy.nav}>
        {entries.map(({ id }, index) => {
          const [photo, width, height] = prints[id];
          const smaller = `/images/travel/${photo}-${photo === "alger" ? "mobile" : "small"}.webp`;
          const smallWidth = photo === "alger" ? 800 : 720;
          return <Link key={id} prefetch={false} href={`${path}#${id}`}>
            <picture>
              <img
                src={smaller}
                srcSet={`${smaller} ${smallWidth}w, /images/travel/${photo}.webp ${width}w`}
                sizes="(max-width: 34rem) 92vw, (max-width: 68rem) 43vw, min(20vw, 19.5rem)"
                width={width} height={height} alt="" loading="lazy" decoding="async"
              />
            </picture>
            <span>{labels.guides[index]}
              <svg className="flight-ahead" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19 19 5M5 5h14v14" /></svg>
            </span>
            <small>{labels.topics[index]}</small>
          </Link>;
        })}
      </nav>
    </section>
  );
}
