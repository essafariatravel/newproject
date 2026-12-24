import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { request } from "./helpers/request";
import { matchQuestions } from "@/app/(public)/faq/search";
import FaqPage from "@/app/(public)/faq/page";
import ResourcesPage from "@/app/(public)/resources/page";
import { HomeGuides } from "@/components/public-guide-index";
import { PublicOrganizationData } from "@/components/public-organization-data";
import { LegalReader } from "@/components/public-documents/legal-reader";
import { buildOrganizationJsonLd } from "@/lib/seo";
import { SEO_PUBLIC_LOCALES, seoLocalizedPublicPath } from "@/lib/seo-manifest";

// Markup tests have no style pipeline. The application build handles CSS.
vi.mock("@/components/public-documents/documents.css", () => ({}));

describe("Public agency guidance", () => {
  it.each(SEO_PUBLIC_LOCALES)("connects home and FAQ with reachable %s guides", async locale => {
    const original = request.headers;
    request.headers = new Headers({ "x-essafaria-public-locale": locale });
    try {
      const home = renderToStaticMarkup(createElement(HomeGuides, { locale }));
      expect(home.match(/sizes="\(max-width: 34rem\) 92vw/g)).toHaveLength(4);
      expect(home).toContain("ostuni-small.webp 720w, /images/travel/ostuni.webp 1680w");
      expect(home).toContain("alger-mobile.webp 800w, /images/travel/alger.webp 1280w");
      const guides = renderToStaticMarkup(await ResourcesPage());
      const faq = renderToStaticMarkup(await FaqPage());
      const path = seoLocalizedPublicPath("resources", locale);
      for (const anchor of ["academy", "resource-document-check", "resource-case-followup", "resource-partner-selection"]) {
        expect(home).toContain(`href="${path}#${anchor}"`);
        expect(faq).toContain(`href="${path}#${anchor}"`);
        expect(guides).toContain(`href="#${anchor}"`);
        expect(guides.match(new RegExp(`id="${anchor}"`, "g"))).toHaveLength(1);
      }
      expect(guides).toContain("<details><summary>");
      expect(guides).toContain("ESSAFARIA Academy");
      expect(guides).toContain(`href="${seoLocalizedPublicPath("home", locale)}#visa-services"`);
      expect(guides).toContain(`href="${seoLocalizedPublicPath("faq", locale)}#document-request"`);
      expect(guides).toContain(`href="${seoLocalizedPublicPath("b2b", locale)}#partner-guide-title"`);
      expect(faq.match(/id="document-request"/g)).toHaveLength(1);
      expect(faq).toContain(`href="${seoLocalizedPublicPath("home", locale)}#visa-services"`);
      expect(faq).toContain(`href="/forgot-password?lang=${locale}"`);
      for (const html of [faq, guides]) {
        expect(html).toContain(`href="/login?lang=${locale}"`);
        expect(html).toContain(`href="/agency/register?lang=${locale}"`);
        expect(html).not.toMatch(/href="[^"]*\/(?:portal|admin|api|countries|visas)\b|\d+\s*(?:DZD|EUR|USD)\b/);
      }
    } finally {
      request.headers = original;
    }
  });

  it.each(SEO_PUBLIC_LOCALES)("offers a %s contact path when a legal document is unavailable", locale => {
    const html = renderToStaticMarkup(createElement(LegalReader, {
      locale, documentKey: "terms", legal: null, effectiveDate: null,
    }));
    expect(html).toContain(`href="${seoLocalizedPublicPath("contact", locale)}"`);
    expect(html).toContain('role="status"');
    expect(html).not.toContain('class="document-body"');
  });

  it("matches words from visible text across accents, punctuation and Arabic variants", () => {
    const questions = [
      { question: "L’accès à l’agence", answer: "Envoyez un e-mail." },
      { question: "Training", answer: "Check a file.", action: { href: "/resources#academy", label: "Try the Academy" } },
      { question: "أكاديميّة السّفر", answer: "مراجعة وثيقة" },
    ];
    expect(matchQuestions(questions, "  agence l'acces E–Mail ")).toEqual([questions[0]]);
    expect(matchQuestions(questions, "academy, FILE?")).toEqual([questions[1]]);
    expect(matchQuestions(questions, "اكـاديميه وثيقة")).toEqual([questions[2]]);
    expect(matchQuestions(questions, "resources")).toEqual([]);
    expect(matchQuestions(questions, "   ")).toEqual(questions);
  });

  it("renders exactly the approved organization object as JSON with React text children", () => {
    const html = renderToStaticMarkup(createElement(PublicOrganizationData, {
      page: "home", env: { VERCEL: "1", VERCEL_ENV: "production" },
    }));
    const body = html.match(/^<script type="application\/ld\+json">(.+)<\/script>$/)?.[1];
    expect(JSON.parse(body ?? "null")).toEqual(buildOrganizationJsonLd());
  });
});
