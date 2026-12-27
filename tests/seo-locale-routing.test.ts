import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { config, proxy } from "@/proxy";
import {
  SEO_INDEXABLE_PUBLIC_ENTRIES,
  SEO_PUBLIC_LOCALES,
  seoIndexablePageForPath,
  seoLocalizedPublicPath,
} from "@/lib/seo-manifest";

const host = "https://visa.essafariavoyages.com";

describe("stable public locale URLs", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it("exposes only the approved six pages in each of three languages", () => {
    const paths = SEO_INDEXABLE_PUBLIC_ENTRIES.flatMap((entry) =>
      SEO_PUBLIC_LOCALES.map((locale) => seoLocalizedPublicPath(entry.key, locale)),
    );
    expect(paths).toHaveLength(18);
    expect(new Set(paths).size).toBe(18);
    expect(paths).toContain("/");
    expect(paths).toContain("/faq");
    expect(paths).toContain("/en");
    expect(paths).toContain("/en/faq");
    expect(paths).toContain("/ar/contact");
    expect(paths).toContain("/resources");
    expect(paths).toContain("/ar/resources");
    expect(paths).not.toContain("/fr/portal");
  });

  it("keeps explicit language links, including older /fr links, without rewriting", () => {
    expect(config.matcher).toContain("/en/:path*");
    for (const [path, locale, page] of [
      ["/fr", "fr", "home"],
      ["/en", "en", "home"],
      ["/en/resources", "en", "resources"],
      ["/ar/b2b", "ar", "b2b"],
      ["/fr/contact", "fr", "contact"],
      ["/ar/resources", "ar", "resources"],
      ["/fr/resources", "fr", "resources"],
    ]) {
      const response = proxy(new NextRequest(`${host}${path}`));
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(response.headers.get("x-middleware-request-x-essafaria-public-locale")).toBe(locale);
      expect(response.headers.get("x-middleware-request-x-essafaria-public-page")).toBe(page);
    }
  });

  it("serves French directly on every unprefixed public page, even after an English visit", () => {
    for (const page of SEO_INDEXABLE_PUBLIC_ENTRIES) {
      expect(seoLocalizedPublicPath(page.key, "fr")).toBe(page.path);
      for (const cookie of ["", "evos_ui_locale=en"]) {
        const response = proxy(new NextRequest(host + page.path + "?utm_source=agency", {
          headers: { cookie, "accept-language": "en-US,en;q=0.9", "sec-fetch-dest": "document" },
        }));
        expect(response.headers.get("location")).toBeNull();
        expect(response.headers.get("x-middleware-rewrite")).toBeNull();
        expect(response.headers.get("x-middleware-request-x-essafaria-public-locale")).toBe("fr");
        expect(response.headers.get("x-middleware-request-x-essafaria-public-page")).toBe(page.key);
        expect(response.cookies.get("evos_ui_locale")?.value).toBe("fr");
      }
      for (const locale of SEO_PUBLIC_LOCALES) {
        const response = proxy(new NextRequest(host + "/" + locale + (page.path === "/" ? "" : page.path)));
        expect(response.headers.get("x-middleware-request-x-essafaria-public-locale")).toBe(locale);
        expect(response.headers.get("x-middleware-request-x-essafaria-public-page")).toBe(page.key);
      }
    }
  });

  it("defaults direct public access to French while retaining an explicit selection", () => {
    for (const path of ["/login", "/agency/register", "/forgot-password", "/terms", "/privacy"]) {
      const direct = proxy(new NextRequest(host + path));
      expect(direct.headers.get("x-middleware-request-x-essafaria-public-locale")).toBe("fr");
      expect(direct.headers.get("x-middleware-request-x-essafaria-public-page")).toBeNull();
      for (const locale of ["en", "ar"]) {
        const visit = proxy(new NextRequest(host + "/" + locale, { headers: { "sec-fetch-dest": "document" } }));
        expect(visit.cookies.get("evos_ui_locale")?.value).toBe(locale);
        const saved = proxy(new NextRequest(host + path, { headers: { cookie: "evos_ui_locale=" + locale } }));
        expect(saved.headers.get("x-middleware-request-x-essafaria-public-locale")).toBe(locale);
      }
    }
  });

  it("never rewrites token, account, portal, admin or unknown localized routes", () => {
    for (const path of ["/fr/login", "/ar/portal", "/fr/api/session", "/ar/agency/register", "/en/login", "/en/portal", "/en/admin"]) {
      expect(seoIndexablePageForPath(path.replace(/^\/(en|fr|ar)/, "") || "/")).toBeNull();
      const response = proxy(new NextRequest(`${host}${path}`));
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(response.headers.get("x-middleware-request-x-essafaria-public-locale")).toBeNull();
    }
    // Both private prefixes now pass through deployment recovery. They must
    // never acquire a marketing locale, a public page name or a locale cookie.
    for (const path of ["/portal", "/portal/applications", "/admin", "/admin/users"]) {
      for (const env of ["production", "development", "preview"]) {
        vi.stubEnv("VERCEL_ENV", env).stubEnv("VERCEL_GIT_COMMIT_REF", "main");
        const response = proxy(new NextRequest(host + path + "?lang=fr", { headers: { "sec-fetch-dest": "document" } }));
        expect(response.headers.get("x-middleware-rewrite")).toBeNull();
        expect(response.headers.get("x-middleware-request-x-essafaria-public-locale")).toBeNull();
        expect(response.headers.get("x-middleware-request-x-essafaria-public-page")).toBeNull();
        expect(response.cookies.get("evos_ui_locale")).toBeUndefined();
      }
    }
  });

  it.each([
    ["codex/isolated-clean-preview-agence-v2-20261221", true],
    ["codex/isolated-clean-preview-visa-os-public-agence-20261223", false],
  ] as const)("limits the offline rewrite to the original design reference on %s", (branch, offline) => {
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", branch);
    expect(config.matcher).toContain("/portal/:path*");
    const target = host + "/portal/panorama-03-6";
    for (const env of ["production", "development", "preview"]) {
      vi.stubEnv("VERCEL_ENV", env);
      for (const method of ["GET", "HEAD", "POST"]) {
        for (const path of ["/portal", "/portal/applications"]) {
          const response = proxy(new NextRequest(host + path + "?lang=ar", { method }));
          const displayPanorama = offline && env === "preview" && method !== "POST";
          expect(response.headers.get("x-middleware-rewrite")).toBe(displayPanorama ? target : null);
          expect(response.headers.get("x-middleware-request-x-essafaria-public-page")).toBeNull();
          expect(response.cookies.get("evos_ui_locale")).toBeUndefined();
        }
        for (const path of ["/fr", "/ar/resources", "/admin", "/login", "/agency/register", "/api/session", "/portal/panorama-03-6"]) {
          const response = proxy(new NextRequest(host + path, { method }));
          expect(response.headers.get("x-middleware-rewrite")).toBeNull();
        }
      }
    }
  });

  it("gives the login document the explicit language of the agency link", () => {
    for (const locale of ["fr", "en", "ar"]) {
      const response = proxy(new NextRequest(`${host}/login?reason=session-expired&lang=${locale}`, {
        headers: { cookie: "evos_ui_locale=ar" },
      }));
      expect(response.headers.get("x-middleware-request-x-essafaria-public-locale")).toBe(locale);
      expect(response.headers.get("x-middleware-request-x-essafaria-public-page")).toBeNull();
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    }
    for (const query of ["lang=xx", "lang=en&lang=ar"]) {
      expect(proxy(new NextRequest(`${host}/login?${query}`)).headers.get("x-middleware-request-x-essafaria-public-locale")).toBe("fr");
    }
  });

  it("remembers a public document visit and ignores speculative navigation", () => {
    for (const path of ["/ar", "/login?lang=ar", "/forgot-password?lang=ar"]) {
      const visit = proxy(new NextRequest(host + path, { headers: { "sec-fetch-dest": "document" } }));
      expect(visit.cookies.get("evos_ui_locale")?.value).toBe("ar");
      const prefetch = proxy(new NextRequest(host + path, { headers: { "sec-fetch-dest": "document", "sec-purpose": "prefetch;prerender" } }));
      expect(prefetch.cookies.get("evos_ui_locale")).toBeUndefined();
    }
  });

  it("reflects the selected language on public one-time links without rewriting the URL", () => {
    for (const path of ["/activate/example", "/reset-access/example", "/agency/verification/example"]) {
      expect(proxy(new NextRequest(host + path)).headers.get("x-middleware-request-x-essafaria-public-locale")).toBeNull();
      const response = proxy(new NextRequest(host + path + "?lang=ar", {
        headers: { "sec-fetch-dest": "document", cookie: "evos_ui_locale=fr" },
      }));
      expect(response.headers.get("x-middleware-request-x-essafaria-public-locale")).toBe("ar");
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
      expect(response.cookies.get("evos_ui_locale")?.value).toBe("ar");
    }
  });
});
