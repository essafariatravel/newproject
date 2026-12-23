import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PublicFlightCover } from "@/components/public-flight-cover";
import HomePage from "@/app/(public)/page";
import { buildPublicMetadata } from "@/lib/seo";
import { request } from "./helpers/request";
import { TravelPhotoCredits } from "@/components/travel-photo-credits";
import { publicFilms } from "@/lib/public-films";
import { SEO_PUBLIC_LOCALES } from "@/lib/seo-manifest";

const file = (name: string) => readFileSync(resolve("public", "films", name));

describe("Public travel scenes", () => {
  it.each(SEO_PUBLIC_LOCALES)("gives %s agencies direct access without an example case", async locale => {
    const original = request.headers;
    request.headers = new Headers({ "x-essafaria-public-locale": locale });
    try {
      const html = renderToStaticMarkup(await HomePage());
      const title = html.match(/<h1 id="public-hero-title">([^<]+)<\/h1>/)?.[1];
      expect(title).toBeTruthy();
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      const opening = html.slice(0, html.indexOf("</section>"));
      expect(opening).toContain('href="/agency/register?lang=' + locale + '"');
      expect(opening).toContain('href="/login?lang=' + locale + '"');
      expect(html.match(/id="visa-services"/g)).toHaveLength(1);
      expect(html).toContain('href="#visa-services"');
      expect(html).toMatch(/<section [^>]*id="visa-services"[^>]*aria-labelledby="departure-title"/);
      expect(html.match(/<details[ >]/g)).toHaveLength(3);
      expect(html).not.toMatch(/<dialog\b|<input\b|<form\b|role="combobox"|visa-tour/i);
      const metadata = buildPublicMetadata("home", locale, { VERCEL: "1", VERCEL_ENV: "production" });
      expect(html + metadata.description).not.toMatch(/d[eé]mo\b|fictif|fictional|sample case|افتراضي|تجريبي/i);
    } finally {
      request.headers = original;
    }
  });

  it.each(SEO_PUBLIC_LOCALES)("serves stills and navigation before hydration in %s", locale => {
    const html = renderToStaticMarkup(createElement(PublicFlightCover, {
      locale, children: createElement("h1", { id: "public-hero-title" }, "Visa OS"),
    }));
    const credits = renderToStaticMarkup(createElement(TravelPhotoCredits, { locale }));
    expect(html).toContain('aria-labelledby="public-hero-title"');
    expect(html.match(/data-current="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    const first = publicFilms[0];
    expect(html).toContain(first[locale][0]);
    expect(html).toContain("/films/" + first.id + "-sm.webp");
    expect(html).toContain("/films/" + first.id + ".webp");
    expect(html.match(/<picture>/g)).toHaveLength(1);
    expect(html).not.toMatch(/-thumb\.webp/);
    expect(html).not.toMatch(/\.mp4|autoplay|<video[^>]*\ssrc=/i);
    for (const film of publicFilms) {
      expect(html).toContain('aria-label="' + film[locale].join(locale === "ar" ? "، " : ", ") + '"');
      if (film !== first) expect(html).not.toContain("/films/" + film.id);
      expect(credits).toContain(film.link);
      expect(credits).toContain(film.author);
    }
    expect(credits).toContain("https://www.pexels.com/license/");
  });

  it.each(publicFilms)("ships local, streaming-ready widescreen and portrait media for $id", ({ id }) => {
    for (const variant of ["", "-sm"]) {
      const mp4 = file(id + variant + ".mp4");
      expect(mp4.length).toBeLessThan(variant ? 950_000 : 2_150_000);
      expect(mp4.toString("ascii", 4, 8)).toBe("ftyp");
      expect(mp4.indexOf("moov")).toBeGreaterThan(0);
      expect(mp4.indexOf("mdat")).toBeGreaterThan(mp4.indexOf("moov"));
      expect(mp4.subarray(0, mp4.indexOf("mdat")).includes("avc1")).toBe(true);
    }
    for (const [suffix, budget] of [["", 180_000], ["-sm", 95_000]] as const) {
      const image = file(id + suffix + ".webp");
      expect(image.toString("ascii", 8, 12)).toBe("WEBP");
      expect(image.length).toBeLessThan(budget);
    }
  });
});
