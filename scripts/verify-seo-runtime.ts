import {
  SEO_INDEXABLE_PUBLIC_ENTRIES,
  SEO_NOINDEX_PUBLIC_ENTRIES,
  SEO_PUBLIC_LOCALES,
  SEO_PRODUCTION_ORIGIN,
  seoLocalizedPublicPath,
} from "../src/lib/seo-manifest";

type Mode = "preview" | "production-sim";

const baseRaw = process.env.SEO_VERIFY_BASE_URL;
const mode = (process.env.SEO_VERIFY_MODE ?? "preview") as Mode;

if (!baseRaw) {
  throw new Error("SEO_VERIFY_BASE_URL is required.");
}
if (mode !== "preview" && mode !== "production-sim") {
  throw new Error("SEO_VERIFY_MODE must be preview or production-sim.");
}

const base = new URL(baseRaw);
if (
  base.origin === SEO_PRODUCTION_ORIGIN &&
  process.env.SEO_VERIFY_ALLOW_PRODUCTION !== "1"
) {
  throw new Error(
    "Refusing to probe the real Production host without SEO_VERIFY_ALLOW_PRODUCTION=1.",
  );
}

function fail(message: string): never {
  throw new Error(`SEO runtime verification failed: ${message}`);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message);
}

async function request(path: string, redirect: RequestRedirect = "follow") {
  const url = new URL(path, base);
  const response = await fetch(url, {
    redirect,
    signal: AbortSignal.timeout(20_000),
    headers: { "user-agent": "ESSAFARIA-SEO-Gate/2.0 (metadata verification)" },
  });
  const body = await response.text();
  return { response, body, url };
}

function xRobots(response: Response): string {
  return response.headers.get("x-robots-tag")?.toLowerCase() ?? "";
}

function attribute(tag: string, key: string): string | null {
  return tag.match(new RegExp("(?:^|\\s)" + key + "\\s*=\\s*[\"']([^\"']*)[\"']", "i"))?.[1] ?? null;
}

function metaValues(html: string, name: string): string[] {
  return (html.match(/<meta\b[^>]*>/gi) ?? [])
    .filter(tag => attribute(tag, "name")?.toLowerCase() === name)
    .flatMap(tag => {
      const content = attribute(tag, "content")?.trim();
      return content ? [content] : [];
    });
}

function assertAlternates(actual: Record<string, string>, expected: Record<string, string>, label: string) {
  assert(Object.keys(actual).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, value]) => normalizedUrl(actual[key] ?? null) === normalizedUrl(value)),
    label + " hreflang mismatch");
}

// Independent contract: a deleted manifest entry must not make the gate pass.
const requiredPublicPaths = ["", "/fr", "/ar"].flatMap(prefix =>
  ["", "/b2b", "/about", "/contact", "/faq", "/resources"].map(suffix => prefix + suffix || "/"));
function verifyManifest() {
  const declared = SEO_INDEXABLE_PUBLIC_ENTRIES.flatMap(entry =>
    SEO_PUBLIC_LOCALES.map(locale => seoLocalizedPublicPath(entry.key, locale)));
  assert(declared.length === 18 && new Set(declared).size === 18 &&
    requiredPublicPaths.every(path => declared.includes(path)), "18-route public manifest regression");
}

function htmlHasNoindex(html: string): boolean {
  return /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html) ||
    metaValues(html, "googlebot").some(value => /(?:noindex|none)/i.test(value)) ||
    metaValues(html, "robots").some(value => /(?:noindex|none)/i.test(value)) ||
    /<meta[^>]+content=["'][^"']*noindex[^"']*["'][^>]+name=["']robots["']/i.test(html);
}

function canonicalFromHtml(html: string): string | null {
  const match =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ??
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  return match?.[1] ?? null;
}

function normalizedUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).toString();
  } catch {
    return null;
  }
}

function htmlAttribute(html: string, attribute: "lang" | "dir"): string | null {
  const openingTag = html.match(/<html\b[^>]*>/i)?.[0] ?? "";
  return openingTag.match(new RegExp(`\\b${attribute}=["']([^"']+)["']`, "i"))?.[1] ?? null;
}

function hreflangLinks(html: string): Record<string, string> {
  const head = html.split("</head>", 1)[0] ?? "";
  const result: Record<string, string> = {};
  for (const tag of head.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel=["']alternate["']/i.test(tag)) continue;
    const locale = tag.match(/\bhreflang=["']([^"']+)["']/i)?.[1];
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (locale && href) {
      assert(!(locale in result), `duplicate hreflang ${locale}`);
      result[locale] = href;
    }
  }
  return result;
}

function ogUrlFromHtml(html: string): string | null {
  const match =
    html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:url["']/i);
  return match?.[1] ?? null;
}

function sitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].flatMap((match) =>
    match[1] ? [match[1]] : [],
  );
}

function forbiddenMetadataHost(html: string): string | null {
  const head = html.split("</head>", 1)[0] ?? html;
  for (const pattern of [/https?:\/\/[^"'<>\s]*\.vercel\.app/i, /https?:\/\/localhost(?::\d+)?/i, /https?:\/\/127\.0\.0\.1(?::\d+)?/i]) {
    const match = head.match(pattern);
    if (match) return match[0];
  }
  return null;
}

async function verifyPublicPages() {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const entry of SEO_INDEXABLE_PUBLIC_ENTRIES) {
    for (const locale of SEO_PUBLIC_LOCALES) {
    const path = seoLocalizedPublicPath(entry.key, locale);
    const { response, body } = await request(path, "manual");
    assert(response.status === 200, `${path} returned ${response.status}, expected 200`);
    const titleTags = [...body.matchAll(/<title\b[^>]*>([^<]*)<\/title>/gi)];
    const title = titleTags[0]?.[1]?.trim() ?? "";
    const description = metaValues(body, "description");
    assert(titleTags.length === 1 && title.length > 0 && !titles.has(title), path + " missing or duplicate title");
    const descriptionText = description[0] ?? "";
    assert(description.length === 1 && descriptionText.length > 0 && !descriptions.has(descriptionText), path + " missing or duplicate description");
    titles.add(title);
    descriptions.add(descriptionText);
    assert((body.match(/<h1\b/gi) ?? []).length === 1, path + " must have one H1");
    assert(htmlAttribute(body, "lang") === locale, `${path} served the wrong html language`);
    assert(htmlAttribute(body, "dir") === (locale === "ar" ? "rtl" : "ltr"), `${path} has the wrong text direction`);
    const localizedB2b = seoLocalizedPublicPath("b2b", locale);
    assert(body.includes(`href="${localizedB2b}"`), `${path} navigation does not preserve its public locale`);
    const resourcesPath = seoLocalizedPublicPath("resources", locale);
    assert(body.includes(`href="${resourcesPath}"`), `${path} lacks a localized resource link`);
    if (entry.key === "resources") assert(body.includes('id="resource-document-check"'), `${path} lacks guide content`);
    const headingFont = locale === "ar" ? "/fonts/IBMPlexSansArabic-SemiBold.ttf" : "/fonts/Barlow-SemiBold.ttf";
    assert((body.split("</head>", 1)[0] ?? "").includes(`href="${headingFont}"`), `${path} lacks an early heading font hint`);
    const forbidden = forbiddenMetadataHost(body);
    assert(!forbidden, `${path} leaked non-Production metadata host ${forbidden}`);

    if (mode === "preview") {
      assert(xRobots(response).includes("noindex"), `${path} Preview response lacks X-Robots-Tag noindex`);
      assert(canonicalFromHtml(body) === null, `${path} Preview must not emit a canonical`);
      assert(ogUrlFromHtml(body) === null, `${path} Preview must not emit og:url`);
      assert(Object.keys(hreflangLinks(body)).length === 0, `${path} Preview must not emit hreflang`);
    } else {
      const expectedCanonical = new URL(path, SEO_PRODUCTION_ORIGIN).toString();
      assert(!/\b(?:noindex|none)\b/i.test(xRobots(response)), `${path} Production-sim public response is noindex`);
      assert(!htmlHasNoindex(body), `${path} Production-sim public HTML is noindex`);
      assert(normalizedUrl(canonicalFromHtml(body)) === expectedCanonical, `${path} canonical mismatch`);
      assert(normalizedUrl(ogUrlFromHtml(body)) === expectedCanonical, `${path} og:url mismatch`);
      const expectedHreflang = Object.fromEntries([
        ...SEO_PUBLIC_LOCALES.map((language) => [
          language,
          new URL(seoLocalizedPublicPath(entry.key, language), SEO_PRODUCTION_ORIGIN).toString(),
        ]),
        ["x-default", new URL(seoLocalizedPublicPath(entry.key, "en"), SEO_PRODUCTION_ORIGIN).toString()],
      ]);
      assertAlternates(hreflangLinks(body), expectedHreflang, path);
    }

    console.log(`PASS public ${path}`);
    }
  }
}

async function verifySitemapAndRobots() {
  const sitemap = await request("/sitemap.xml");
  assert(sitemap.response.status === 200, `/sitemap.xml returned ${sitemap.response.status}`);
  const locs = sitemapLocs(sitemap.body);

  const robots = await request("/robots.txt");
  assert(robots.response.status === 200, `/robots.txt returned ${robots.response.status}`);

  if (mode === "preview") {
    assert(locs.length === 0, `Preview sitemap exposed ${locs.length} URL(s)`);
    assert(!/\bSitemap:/i.test(robots.body), "Preview robots.txt must not advertise a sitemap");
  } else {
    const expected = SEO_INDEXABLE_PUBLIC_ENTRIES.flatMap((entry) =>
      SEO_PUBLIC_LOCALES.map((locale) =>
        new URL(seoLocalizedPublicPath(entry.key, locale), SEO_PRODUCTION_ORIGIN).toString(),
      ),
    );
    assert(locs.length === 18 && new Set(locs).size === 18 &&
      expected.every(url => locs.includes(url)), "Production-sim sitemap mismatch");
    const blocks = [...sitemap.body.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)];
    assert(blocks.length === 18, "sitemap must have exactly 18 URL blocks");
    for (const match of blocks) {
      const block = match[1];
      assert(typeof block === "string" && block.length > 0, "empty sitemap URL block");
      const loc = sitemapLocs(block)[0] ?? "";
      assert(loc && sitemapLocs(block).length === 1, "sitemap block missing a unique loc");
      const entry = SEO_INDEXABLE_PUBLIC_ENTRIES.find(item => SEO_PUBLIC_LOCALES.some(locale =>
        new URL(seoLocalizedPublicPath(item.key, locale), SEO_PRODUCTION_ORIGIN).toString() === loc));
      assert(entry, "unexpected sitemap URL " + loc);
      const expectedAlternates = Object.fromEntries([
        ...SEO_PUBLIC_LOCALES.map(locale => [locale, new URL(seoLocalizedPublicPath(entry.key, locale), SEO_PRODUCTION_ORIGIN).toString()]),
        ["x-default", new URL(seoLocalizedPublicPath(entry.key, "en"), SEO_PRODUCTION_ORIGIN).toString()],
      ]);
      const actual: Record<string, string> = {};
      for (const tag of block.match(/<xhtml:link\b[^>]*>/gi) ?? []) {
        const lang = attribute(tag, "hreflang");
        const href = attribute(tag, "href");
        assert(lang && href && attribute(tag, "rel") === "alternate" && !(lang in actual), "invalid sitemap alternate " + loc);
        actual[lang] = href;
      }
      assertAlternates(actual, expectedAlternates, loc);
      const lastmod = block.match(/<lastmod>([^<]+)<\/lastmod>/i)?.[1];
      if (lastmod) {
        const date = Date.parse(lastmod);
        assert(Number.isFinite(date) && date <= Date.now(), "invalid or future sitemap lastmod " + loc);
      }
    }
    assert(
      robots.body.includes(`Sitemap: ${SEO_PRODUCTION_ORIGIN}/sitemap.xml`),
      "Production-sim robots.txt does not advertise the Production sitemap",
    );
  }

  assert(!/^\s*Disallow:\s*\/\s*$/im.test(robots.body), "robots.txt blocks crawling of all paths");
  console.log("PASS sitemap + robots");
}

async function verifyNoIndexSurfaces() {
  const representative = [
    "/login",
    "/agency/register",
    "/countries",
    "/visas",
    "/admin",
    "/portal",
    "/api/session",
  ];

  for (const path of representative) {
    const { response, body } = await request(path, "manual");
    assert(
      xRobots(response).includes("noindex") || htmlHasNoindex(body),
      `${path} lacks noindex defense`,
    );
    if (["/login", "/agency/register", "/admin", "/portal", "/api/session"].includes(path)) {
      assert(/\bno-store\b/i.test(response.headers.get("cache-control") ?? ""), path + " lacks no-store defense");
    }
    console.log(`PASS noindex ${path} (${response.status})`);
  }

  for (const entry of SEO_NOINDEX_PUBLIC_ENTRIES.filter((item) => !item.path.includes("[token]"))) {
    const { response } = await request(entry.path, "manual");
    assert(xRobots(response).includes("noindex"), `${entry.path} lacks route-level X-Robots-Tag noindex`);
  }
}

async function verify404() {
  const { response, body } = await request("/seo-gate-definitely-missing-404");
  assert(response.status === 404, `missing route returned ${response.status}, expected 404`);
  if (mode === "production-sim") {
    assert(htmlHasNoindex(body), "Production-sim 404 HTML lacks noindex");
  } else {
    assert(xRobots(response).includes("noindex"), "Preview 404 response lacks noindex header");
  }
  console.log("PASS 404");
}

async function main() {
  console.log(`SEO runtime gate: mode=${mode} base=${base.origin}`);
  verifyManifest();
  await verifyPublicPages();
  await verifySitemapAndRobots();
  await verifyNoIndexSurfaces();
  await verify404();
  console.log("SEO_RUNTIME_GATE_PASS");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
