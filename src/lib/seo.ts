import type { Metadata, MetadataRoute } from "next";
import type { UiLocale } from "@/lib/ui-i18n";
import {
  DEFAULT_PUBLIC_LOCALE,
  SEO_INDEXABLE_PUBLIC_ENTRIES,
  SEO_PUBLIC_LOCALES,
  SEO_PRODUCTION_ORIGIN,
  isSearchIndexableEnvironment,
  seoLocalizedPublicPath,
  type IndexablePublicSeoPage,
  type SeoRuntimeEnv,
} from "@/lib/seo-manifest";

export {
  SEO_PRODUCTION_ORIGIN,
  isSearchIndexableEnvironment,
  type SeoRuntimeEnv,
} from "@/lib/seo-manifest";

export const SEO_SITE_NAME = "ESSAFARIA";
// The three compositions use the real dimensions and the matching language of
// the public photographs. Titles inherit the configured product name once.
const socialImages = {
  cover: {
    path: "/films/cappadoce.webp", width: 1600, height: 900,
    alt: {
      fr: "Montgolfières au lever du soleil en Cappadoce, Turquie",
      en: "Hot air balloons at sunrise over Cappadocia, Türkiye",
      ar: "مناطيد تحلّق فوق كابادوكيا في تركيا عند شروق الشمس",
    },
  },
  airport: {
    path: "/images/essafaria-airport-hero.webp", width: 1680, height: 998,
    alt: {
      fr: "Terminal de l’aéroport de Washington-Dulles à la tombée du jour",
      en: "Washington Dulles airport terminal at dusk",
      ar: "مبنى مطار واشنطن دالاس عند الغسق",
    },
  },
  algiers: {
    path: "/images/travel/alger.webp", width: 1280, height: 960,
    alt: {
      fr: "Terminal Ouest de l’aéroport d’Alger",
      en: "West terminal at Algiers Airport",
      ar: "المحطة الغربية لمطار الجزائر العاصمة",
    },
  },
} as const;

const pageImage = {
  home: "cover", about: "algiers", contact: "algiers",
  b2b: "airport", resources: "airport", faq: "airport",
} as const satisfies Record<IndexablePublicSeoPage, keyof typeof socialImages>;

// Substantive revisions only. Rebuilding the site does not change these dates.
// Omit lastmod where a reliable content-update date is not established.
// Update this allowlist ONLY after verified significant page changes.
const VERIFIED_PUBLIC_LASTMOD: Partial<Record<IndexablePublicSeoPage, string>> = {
  home: "2026-12-23",
  b2b: "2026-12-23",
  about: "2026-11-14",
  faq: "2026-11-24",
  resources: "2026-12-23",
};

const OG_LOCALE: Record<UiLocale, string> = {
  en: "en_DZ",
  fr: "fr_DZ",
  ar: "ar_DZ",
};

const PUBLIC_COPY: Record<
  UiLocale,
  Record<IndexablePublicSeoPage, { title: string; description: string }>
> = {
  en: {
    home: {
      title: "Visa and eVisa platform for agencies in Algeria",
      description: "ESSAFARIA is a B2B platform for travel agencies in Algeria. Prepare visa and eVisa applications, submit documents and track each request.",
    },
    b2b: {
      title: "B2B Visa Outsourcing for Travel Agencies",
      description: "See how agencies in Algeria share visa and eVisa work with ESSAFARIA, from checking documents to answering requests for additional information.",
    },
    about: {
      title: "Our travel agency in Algiers",
      description: "Learn who operates the ESSAFARIA visa platform. Find the Algiers office address, tourism licence and IATA accreditation number.",
    },
    contact: {
      title: "Contact the visa team in Algiers",
      description: "Find the ESSAFARIA office in Algiers, reach the team handling your agency’s visa files or request access for a new partner agency.",
    },
    resources: {
      title: "Visa application guides for travel agents",
      description: "Check a visa file before submission, follow up on missing documents and choose a visa partner. Review the ESSAFARIA Academy passport checklist.",
    },
    faq: {
      title: "Visa services for agencies in Algeria – FAQ",
      description: "How does an agency open an account? How do agents send documents or respond to a request? Find answers about ESSAFARIA visa services.",
    },
  },
  fr: {
    home: {
      title: "Visa et eVisa pour les agences de voyages en Algérie",
      description: "Plateforme B2B pour les agences de voyages en Algérie. Préparez vos demandes de visa et d’eVisa, transmettez les pièces et suivez vos dossiers avec ESSAFARIA.",
    },
    b2b: {
      title: "Sous-traitance visa B2B pour agences en Algérie",
      description: "Que confier à ESSAFARIA pour un visa ou un eVisa ? Découvrez qui prépare le dossier, contrôle les pièces et suit les demandes de complément.",
    },
    about: {
      title: "Notre agence de voyages à Alger",
      description: "Retrouvez l’adresse d’ESSAFARIA TRAVEL à Alger, sa licence de tourisme et son numéro d’accréditation IATA. Découvrez son rôle auprès des agences partenaires.",
    },
    contact: {
      title: "Contacter le service visas à Alger",
      description: "Vous avez un dossier en cours ou souhaitez devenir partenaire ? Retrouvez le service visas d’ESSAFARIA, l’accès agence et l’adresse du siège à Alger.",
    },
    resources: {
      title: "Guides pratiques du dossier de visa en agence",
      description: "Vérifiez les pièces avant l’envoi, suivez les demandes de complément et choisissez un partenaire visa. Consultez la fiche passeport de l’Academy.",
    },
    faq: {
      title: "Services visa en agence – Questions fréquentes",
      description: "Comment ouvrir un compte agence, transmettre un document ou suivre un dossier de visa ? Retrouvez les réponses d’ESSAFARIA pour les agences en Algérie.",
    },
  },
  ar: {
    home: {
      title: "منصة التأشيرات لوكالات السفر في الجزائر",
      description: "منصة ESSAFARIA لخدمات B2B مخصّصة لوكالات السفر في الجزائر. جهّزوا طلبات التأشيرات الإلكترونية والعادية وأرسلوا الوثائق وتابعوا تقدّم كل طلب من مساحة الوكالة.",
    },
    b2b: {
      title: "خدمات التأشيرات B2B لوكالات السفر في الجزائر",
      description: "تعرّفوا على دور وكالتكم ودور فريق ESSAFARIA في تجهيز ملفات التأشيرات الإلكترونية والعادية ومراجعة الوثائق ومتابعة طلبات الاستكمال.",
    },
    about: {
      title: "وكالة السفر في الجزائر العاصمة",
      description: "تعرّفوا على وكالة ESSAFARIA TRAVEL ودورها في متابعة ملفات التأشيرات، واطّلعوا على عنوانها في الجزائر العاصمة ورخصة السياحة ورقم اعتماد IATA.",
    },
    contact: {
      title: "التواصل مع مكتب التأشيرات في الجزائر العاصمة",
      description: "لديكم ملف قيد المتابعة أو ترغبون في الانضمام إلى شركاء ESSAFARIA؟ تواصلوا مع فريق التأشيرات واطّلعوا على عنوان الوكالة في الجزائر العاصمة.",
    },
    resources: {
      title: "أدلة عملية لإدارة ملفات التأشيرات في الوكالة",
      description: "راجعوا وثائق السفر قبل الإرسال، وتابعوا طلبات الاستكمال واختاروا شريكًا لخدمات التأشيرات. اطّلعوا على دليل مراجعة جواز السفر من أكاديمية ESSAFARIA.",
    },
    faq: {
      title: "أسئلة وكالات السفر حول خدمات التأشيرات",
      description: "كيف تفتح الوكالة حسابًا وترسل وثائق المسافر وتتابع طلب التأشيرة؟ اطّلعوا على إجابات فريق ESSAFARIA عن أسئلة وكالات السفر في الجزائر.",
    },
  },
};

export function publicCanonicalUrl(
  page: IndexablePublicSeoPage,
  locale: UiLocale = DEFAULT_PUBLIC_LOCALE,
): string {
  return new URL(seoLocalizedPublicPath(page, locale), SEO_PRODUCTION_ORIGIN).toString();
}

export function publicLanguageAlternates(page: IndexablePublicSeoPage): Record<string, string> {
  return {
    en: publicCanonicalUrl(page, "en"),
    fr: publicCanonicalUrl(page, "fr"),
    ar: publicCanonicalUrl(page, "ar"),
    "x-default": publicCanonicalUrl(page),
  };
}

export function buildNoIndexMetadata(
  title: string,
  options: { referrer?: Metadata["referrer"] } = {},
): Metadata {
  return {
    title,
    robots: { index: false, follow: false },
    ...(options.referrer ? { referrer: options.referrer } : {}),
  };
}

export function buildPublicMetadata(
  page: IndexablePublicSeoPage,
  locale: UiLocale,
  env: SeoRuntimeEnv = process.env,
): Metadata {
  const copy = PUBLIC_COPY[locale][page];
  const canonical = publicCanonicalUrl(page, locale);
  const fullTitle = `${copy.title} | ${SEO_SITE_NAME}`;
  const production = isSearchIndexableEnvironment(env);
  const { path, width, height, alt } = socialImages[pageImage[page]];
  const image = { url: SEO_PRODUCTION_ORIGIN + path, width, height, alt: alt[locale], type: "image/webp" };

  return {
    title: copy.title,
    description: copy.description,
    ...(production ? { alternates: { canonical, languages: publicLanguageAlternates(page) } } : {}),
    openGraph: {
      type: "website",
      siteName: SEO_SITE_NAME,
      title: fullTitle,
      description: copy.description,
      locale: OG_LOCALE[locale],
      alternateLocale: SEO_PUBLIC_LOCALES.filter(lang => lang !== locale).map(lang => OG_LOCALE[lang]),
      images: [image],
      ...(production ? { url: canonical } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: copy.description,
      images: [{ url: image.url, alt: image.alt }],
    },
  };
}

export function buildPublicSitemap(
  env: SeoRuntimeEnv = process.env,
): MetadataRoute.Sitemap {
  if (!isSearchIndexableEnvironment(env)) return [];

  return SEO_INDEXABLE_PUBLIC_ENTRIES
    .filter((entry) => entry.sitemap)
    .flatMap((entry) => {
      const verifiedLastmod = VERIFIED_PUBLIC_LASTMOD[entry.key];
      return SEO_PUBLIC_LOCALES.map((locale) => ({
        url: publicCanonicalUrl(entry.key, locale),
        ...(verifiedLastmod ? { lastModified: verifiedLastmod } : {}),
        alternates: { languages: publicLanguageAlternates(entry.key) },
      }));
    });
}

export function buildRobots(
  env: SeoRuntimeEnv = process.env,
): MetadataRoute.Robots {
  if (!isSearchIndexableEnvironment(env)) {
    // Allow crawling so response-level/page-level noindex remains observable.
    // Authentication and deployment protection are the security boundary.
    return { rules: { userAgent: "*", allow: "/" } };
  }

  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SEO_PRODUCTION_ORIGIN}/sitemap.xml`,
  };
}

export function buildOrganizationJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "ESSAFARIA TRAVEL",
    url: "https://www.essafariavoyages.com/",
    logo: `${SEO_PRODUCTION_ORIGIN}/images/essafaria-logo.png`,
    sameAs: [
      `${SEO_PRODUCTION_ORIGIN}/`,
      "https://www.instagram.com/essafaria.travel/",
    ],
  };
}

export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Only the approved Production home pages emit the public operator's identity. */
export function publicOrganizationJsonLd(
  page: IndexablePublicSeoPage | undefined,
  env: SeoRuntimeEnv = process.env,
): string | null {
  return page === "home" && isSearchIndexableEnvironment(env)
    ? serializeJsonLd(buildOrganizationJsonLd())
    : null;
}

// Only the approved public pages have localized URLs. Operational screens
// retain the existing cookie-based UI locale and private noindex guarantees.
