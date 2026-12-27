import type { UiLocale } from "@/lib/ui-locale-values";

export const SEO_PRODUCTION_ORIGIN = "https://visa.essafariavoyages.com";

// Public URLs without a language prefix always serve French. Private screens
// retain their own locale policy and existing language preferences.
export const DEFAULT_PUBLIC_LOCALE = "fr" satisfies UiLocale;
export const SEO_PUBLIC_LOCALES = ["en", "fr", "ar"] as const satisfies readonly UiLocale[];

export const SEO_PUBLIC_ROUTE_MANIFEST = {
  home: {
    path: "/",
    classification: "indexable",
    sitemap: true,
    headerSource: "/",
    cacheNoStore: false,
    noReferrer: false,
  },
  b2b: {
    path: "/b2b",
    classification: "indexable",
    sitemap: true,
    headerSource: "/b2b",
    cacheNoStore: false,
    noReferrer: false,
  },
  about: {
    path: "/about",
    classification: "indexable",
    sitemap: true,
    headerSource: "/about",
    cacheNoStore: false,
    noReferrer: false,
  },
  contact: {
    path: "/contact",
    classification: "indexable",
    sitemap: true,
    headerSource: "/contact",
    cacheNoStore: false,
    noReferrer: false,
  },
  faq: {
    path: "/faq",
    classification: "indexable",
    sitemap: true,
    headerSource: "/faq",
    cacheNoStore: false,
    noReferrer: false,
  },
  resources: {
    path: "/resources",
    classification: "indexable",
    sitemap: true,
    headerSource: "/resources",
    cacheNoStore: false,
    noReferrer: false,
  },
  login: {
    path: "/login",
    classification: "noindex",
    sitemap: false,
    headerSource: "/login",
    cacheNoStore: true,
    noReferrer: true,
  },
  mfa: {
    path: "/mfa",
    classification: "noindex",
    sitemap: false,
    headerSource: "/mfa",
    cacheNoStore: true,
    noReferrer: true,
  },
  forgotPassword: {
    path: "/forgot-password",
    classification: "noindex",
    sitemap: false,
    headerSource: "/forgot-password",
    cacheNoStore: true,
    noReferrer: true,
  },
  changePassword: {
    path: "/change-password",
    classification: "noindex",
    sitemap: false,
    headerSource: "/change-password",
    cacheNoStore: true,
    noReferrer: true,
  },
  agencyRegister: {
    path: "/agency/register",
    classification: "noindex",
    sitemap: false,
    headerSource: "/agency/register",
    cacheNoStore: true,
    noReferrer: false,
  },
  agencyRegisterSuccess: {
    path: "/agency/register/success",
    classification: "noindex",
    sitemap: false,
    headerSource: "/agency/register/success",
    cacheNoStore: true,
    noReferrer: true,
  },
  activate: {
    path: "/activate/[token]",
    classification: "noindex",
    sitemap: false,
    headerSource: "/activate/:path*",
    cacheNoStore: true,
    noReferrer: true,
  },
  agencyVerification: {
    path: "/agency/verification/[token]",
    classification: "noindex",
    sitemap: false,
    headerSource: "/agency/verification/:path*",
    cacheNoStore: true,
    noReferrer: true,
  },
  resetAccess: {
    path: "/reset-access/[token]",
    classification: "noindex",
    sitemap: false,
    headerSource: "/reset-access/:path*",
    cacheNoStore: true,
    noReferrer: true,
  },
  countries: {
    path: "/countries",
    classification: "noindex",
    sitemap: false,
    headerSource: "/countries",
    cacheNoStore: false,
    noReferrer: false,
  },
  visas: {
    path: "/visas",
    classification: "noindex",
    sitemap: false,
    headerSource: "/visas",
    cacheNoStore: false,
    noReferrer: false,
  },
  // Legal visibility is controlled by the existing Legal hardening flow:
  // published versions may be indexed; missing/unpublished versions are noindex.
  privacy: {
    path: "/privacy",
    classification: "legal",
    sitemap: false,
    headerSource: "/privacy",
    cacheNoStore: false,
    noReferrer: false,
  },
  terms: {
    path: "/terms",
    classification: "legal",
    sitemap: false,
    headerSource: "/terms",
    cacheNoStore: false,
    noReferrer: false,
  },
  legalDocuments: {
    path: "/legal/[document]",
    classification: "noindex",
    sitemap: false,
    headerSource: "/legal/:document",
    cacheNoStore: true,
    noReferrer: true,
  },
  legalAcceptances: {
    path: "/legal/acceptances",
    classification: "noindex",
    sitemap: false,
    headerSource: "/legal/acceptances",
    cacheNoStore: true,
    noReferrer: true,
  },
} as const;

export type SeoPublicRouteKey = keyof typeof SEO_PUBLIC_ROUTE_MANIFEST;

export type IndexablePublicSeoPage = {
  [K in SeoPublicRouteKey]:
    (typeof SEO_PUBLIC_ROUTE_MANIFEST)[K]["classification"] extends "indexable"
      ? K
      : never;
}[SeoPublicRouteKey];

type SeoPublicRouteEntry = {
  [K in SeoPublicRouteKey]: { key: K } & (typeof SEO_PUBLIC_ROUTE_MANIFEST)[K];
}[SeoPublicRouteKey];

type IndexableSeoPublicRouteEntry = Extract<
  SeoPublicRouteEntry,
  { classification: "indexable" }
>;

export const SEO_PUBLIC_ROUTE_ENTRIES = (
  Object.keys(SEO_PUBLIC_ROUTE_MANIFEST) as SeoPublicRouteKey[]
).map(
  (key) => ({ key, ...SEO_PUBLIC_ROUTE_MANIFEST[key] }) as SeoPublicRouteEntry,
);

export const SEO_INDEXABLE_PUBLIC_ENTRIES = SEO_PUBLIC_ROUTE_ENTRIES.filter(
  (entry): entry is IndexableSeoPublicRouteEntry =>
    entry.classification === "indexable",
);

export const SEO_NOINDEX_PUBLIC_ENTRIES = SEO_PUBLIC_ROUTE_ENTRIES.filter(
  (entry): entry is Extract<SeoPublicRouteEntry, { classification: "noindex" }> =>
    entry.classification === "noindex",
);

export const SEO_PRIVATE_ROUTE_PREFIXES = ["/admin", "/portal", "/api"] as const;

export type SeoRuntimeEnv = Record<string, string | undefined>;

export function isSearchIndexableEnvironment(
  env: SeoRuntimeEnv = process.env,
): boolean {
  return env.VERCEL === "1" && env.VERCEL_ENV === "production";
}

export function seoPublicRoutePath(key: SeoPublicRouteKey): string {
  return SEO_PUBLIC_ROUTE_MANIFEST[key].path;
}

export function seoLocalizedPublicPath(
  page: IndexablePublicSeoPage,
  locale: UiLocale,
): string {
  const path = seoPublicRoutePath(page);
  if (locale === DEFAULT_PUBLIC_LOCALE) return path;
  return `/${locale}${path === "/" ? "" : path}`;
}

/** Resolve both canonical paths and previously shared /fr links. */
export function seoPublicRouteFromPathname(pathname: string) {
  const prefix = SEO_PUBLIC_LOCALES.find(lang => pathname === "/" + lang || pathname.startsWith("/" + lang + "/"));
  const path = prefix ? pathname.slice(prefix.length + 1) || "/" : pathname;
  const page = seoIndexablePageForPath(path);
  return page ? { page, locale: prefix ?? DEFAULT_PUBLIC_LOCALE } : null;
}

/** Resolve the current browser path after a localized client-side navigation. */
export function seoPublicPageFromPathname(pathname: string): IndexablePublicSeoPage | null {
  return seoPublicRouteFromPathname(pathname)?.page ?? null;
}

export function seoIndexablePageForPath(path: string): IndexablePublicSeoPage | null {
  return SEO_INDEXABLE_PUBLIC_ENTRIES.find((entry) => entry.path === path)?.key ?? null;
}
