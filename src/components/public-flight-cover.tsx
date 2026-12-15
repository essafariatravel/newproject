"use client";

import { useState, type ReactNode } from "react";
import type { UiLocale } from "@/lib/ui-locale-values";

const scenes = [
  { src: "/images/essafaria-flight.webp", mobile: "/images/essafaria-flight-mobile.webp", width: 1920, height: 900,
    en: "Over the Mediterranean", fr: "Survol de la Méditerranée", ar: "فوق البحر المتوسط" },
  { src: "/images/travel/dulles-terminal.webp", mobile: "/images/travel/dulles-terminal-small.webp", width: 1680, height: 998,
    en: "Washington Dulles", fr: "Washington-Dulles", ar: "مطار واشنطن دالاس" },
  { src: "/images/travel/alger.webp", mobile: "/images/travel/alger-mobile.webp", width: 1280, height: 960,
    en: "Algiers, West Terminal", fr: "Alger, terminal Ouest", ar: "الجزائر، المحطة الغربية" },
] as const;

const labels = {
  fr: ["Vues de voyage", "Vue précédente", "Vue suivante"],
  en: ["Travel scenes", "Previous view", "Next view"],
  ar: ["مشاهد السفر", "المشهد السابق", "المشهد التالي"],
} as const;

export function PublicFlightCover({ locale, demo, children }: { locale: UiLocale; demo: string; children: ReactNode }) {
  // Keep the current view visible until its replacement has loaded. Only
  // the opening photograph is requested on the initial page load.
  const [requested, setRequested] = useState(0);
  const [active, setActive] = useState(0);
  const [loaded, setLoaded] = useState([0]);
  const [gallery, previous, next] = labels[locale];
  function move(by: number) {
    const index = (requested + by + scenes.length) % scenes.length;
    setRequested(index);
    if (loaded.includes(index)) setActive(index);
  }

  return (
    <section className="platform-hero" aria-labelledby="public-hero-title">
      <div className="hero-airport" aria-hidden="true">
        {scenes.map((scene, i) => loaded.includes(i) || i === requested ? (
          <picture key={scene.src} data-scene={i} data-current={i === active}>
            <source media="(max-width: 680px)" srcSet={scene.mobile} />
            <img data-hero-image={i === 0 ? "" : undefined} src={scene.src}
              alt="" width={scene.width} height={scene.height} fetchPriority={i === 0 ? "high" : "auto"}
              onLoad={() => {
                if (!loaded.includes(i)) setLoaded(current => [...current, i]);
                if (i === requested) setActive(i);
              }}
              onError={() => {
                if (i === requested) setRequested(i === 0 ? 1 : active);
              }} />
          </picture>
        ) : null)}
      </div>
      {children}
      <div className="platform-width hero-horizon">
        <a href="#visa-services" className="hero-demo-link">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M10 3v13m-5-5 5 5 5-5" />
          </svg>
          {demo}
        </a>
        <div className="hero-gallery" role="group" aria-label={gallery}>
          <span className="hero-caption" aria-live="polite" aria-atomic="true">
            <span key={active}>{scenes[active]![locale]}</span>
            <bdi dir="ltr">0{active + 1} <span>/ 0{scenes.length}</span></bdi>
          </span>
          {[previous, next].map((name, i) => (
            <button key={name} type="button" aria-label={name} onClick={() => move(i === 0 ? -1 : 1)}>
              <svg aria-hidden="true" className="directional-arrow" width="20" height="20" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d={i === 0 ? "M20 12H4m7-7-7 7 7 7" : "M4 12h16m-7-7 7 7-7 7"} />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
