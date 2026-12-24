import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const INDEXABLE_PAGE_FILES = [
  "src/app/(public)/page.tsx",
  "src/app/(public)/b2b/page.tsx",
  "src/app/(public)/about/page.tsx",
  "src/app/(public)/contact/page.tsx",
  "src/app/(public)/faq/page.tsx",
  "src/app/(public)/resources/page.tsx",
] as const;

function source(path: string): string {
  return readFileSync(resolve(process.cwd(), path), "utf-8");
}

describe("public SEO performance guardrails", () => {
  it("keeps indexable route entrypoints as server components", () => {
    for (const path of INDEXABLE_PAGE_FILES) {
      expect(source(path), `${path} should stay server-rendered unless explicitly reviewed`).not.toMatch(/^["']use client["'];?/m);
    }
  });

  it("requires intrinsic width/height for raw public img elements", () => {
    for (const path of INDEXABLE_PAGE_FILES) {
      const body = source(path);
      for (const match of body.matchAll(/<img\b[\s\S]*?>/g)) {
        expect(match[0], `${path} image missing width`).toMatch(/\bwidth=/);
        expect(match[0], `${path} image missing height`).toMatch(/\bheight=/);
        expect(match[0], `${path} image missing alt`).toMatch(/\balt=/);
      }
    }
  });

  it("limits eager/high-priority media to a single candidate per page", () => {
    for (const path of INDEXABLE_PAGE_FILES) {
      const body = source(path);
      const highPriority = (body.match(/fetchPriority=["']high["']/g) ?? []).length;
      expect(highPriority, `${path} has too many high-priority images`).toBeLessThanOrEqual(1);
    }
  });

  it("keeps current core public imagery within a conservative payload budget", () => {
    const assets = [
      ["public/brand/visa-os/inter.woff2", 72_000],
      ["public/brand/visa-os/orbite.png", 20_000],
      ["public/images/departure-atelier.webp", 500_000],
      ["public/images/essafaria-airport-hero.webp", 250_000],
      ["public/images/essafaria-logo.png", 200_000],
      ["public/images/travel/dulles-terminal.webp", 150_000],
      ["public/images/travel/dulles-terminal-small.webp", 45_000],
      ["public/images/travel/st-gallen.webp", 180_000],
      ["public/images/travel/st-gallen-small.webp", 50_000],
      ["public/images/travel/cape-greco.webp", 330_000],
      ["public/images/travel/cape-greco-small.webp", 70_000],
      ["public/images/travel/ostuni.webp", 260_000],
      ["public/images/travel/ostuni-small.webp", 80_000],
      ...["en", "fr", "ar"].flatMap((locale) => [
        [`public/images/workflow/intake-${locale}.webp`, 45_000] as const,
        [`public/images/workflow/intake-${locale}-small.webp`, 45_000] as const,
      ]),
    ] as const;
    for (const [path, maxBytes] of assets) {
      expect(statSync(resolve(process.cwd(), path)).size, `${path} exceeds budget`).toBeLessThanOrEqual(maxBytes);
    }
  });

  it("keeps the public signature inline and the agency password logo a small WebP", () => {
    const asset = "public/images/essafaria-logo-header.webp";
    const bytes = readFileSync(resolve(process.cwd(), asset));
    expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
    expect(bytes.length, "header logo should not ship the full-resolution original").toBeLessThan(20_000);

    const header = source("src/components/public-header.tsx");
    expect(header).toContain("<PublicBrandLockup logoUrl={logoUrl} />");
    const mark = source("src/components/public-brand-lockup.tsx");
    expect(mark).toContain('viewBox="0 0 773 100"');
    expect(mark).toContain('className="essafaria-wordmark"');
    expect(mark).toContain("src={logoUrl}");
    expect(mark).not.toMatch(/(?:src="|data:image)/);
    expect(Buffer.byteLength(mark)).toBeLessThan(4_000);
    expect(header).not.toContain("essafaria-logo-header.webp");
    expect(mark).toMatch(/width="126"\s+height="42"/);
    const password = source("src/app/(public)/change-password/page.tsx");
    expect(password).toContain('src="/images/essafaria-logo-header.webp"');
    expect(password).toMatch(/width="80"\s+height="57"/);
  });

  it("does not embed base64 media or autoplay video in core indexable pages", () => {
    for (const path of INDEXABLE_PAGE_FILES) {
      const body = source(path);
      expect(body).not.toMatch(/data:image\//i);
      expect(body).not.toMatch(/<video\b/i);
      expect(body).not.toMatch(/autoPlay/i);
    }
  });
});

describe("public startup performance", () => {
  it("only requests agency access forms when a visitor follows the link", () => {
    const files = [
      ...INDEXABLE_PAGE_FILES,
      "src/components/public-header.tsx",
      "src/components/public-company-identity.tsx",
      "src/components/premium-login-shell.tsx",
      "src/app/(public)/login/login-form.tsx",
      "src/app/(public)/agency/register/registration-spread.tsx",
      "src/app/(public)/agency/register/success/page.tsx",
    ];
    const accessLinks = files.flatMap(path => {
      const links = source(path).match(/<Link\b[^>]*>/g) ?? [];
      return links.filter(link => /href=\{(?:[`"]\/(?:login|agency\/register|forgot-password)\?lang=|(?:login|register)\})/.test(link))
        .map(link => ({ path, link }));
    });
    expect(accessLinks.length).toBeGreaterThan(0);
    expect(accessLinks.filter(({ link }) => !link.includes("prefetch={false}"))).toEqual([]);
  });

  it("preloads only the current marketing language heading font", () => {
    const layout = source("src/app/(public)/layout.tsx");
    expect(layout).toContain('publicPage ? <link rel="preload" as="font"');
    expect(layout).toContain('locale === "ar" ? "/fonts/IBMPlexSansArabic-SemiBold.ttf" : "/brand/visa-os/inter.woff2"');
    expect(layout).toContain('crossOrigin="anonymous"');
  });
  it("reserves responsive blank-form image dimensions before image decoding", () => {
    const component = source("src/components/public-information/intake-capture.tsx");
    const css = source("src/app/public-premium.css");
    expect(component).toContain("--proof-wide-ratio");
    expect(component).toContain("--proof-small-ratio");
    expect(component).toContain('media="(max-width: 639px)"');
    expect(component).toContain("width={image.smallWidth} height={image.smallHeight}");
    expect(css).toContain("aspect-ratio: var(--proof-wide-ratio)");
    expect(css).toContain("aspect-ratio: var(--proof-small-ratio)");
  });
  it("does not eagerly prefetch public header routes during initial load", () => {
    const header = source("src/components/public-header.tsx");
    expect([...header.matchAll(/<Link\b[^>]*>/g)].every(m => m[0].includes("prefetch={false}"))).toBe(true);
  });
});
