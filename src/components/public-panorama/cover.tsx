"use client";

import { useEffect, useRef, useState } from "react";
import type { UiLocale } from "@/lib/ui-locale-values";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";
import { editorial, sequences } from "./editorial";

const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7", up: "M5 19 19 5H6m13 0v13", down: "M12 3v17M5 13l7 7 7-7",
  menu: "M2 8h20M2 16h20", close: "M5 5l14 14M19 5 5 19", check: "m5 12 4 4L19 6",
  chevron: "m6 9 6 6 6-6", play: "M7 4 20 12 7 20Z", pause: "M9 5v14M15 5v14",
  globe: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z",
  plus: "M4 12h16M12 4v16",
};

function Mark({ icon }: { icon: keyof typeof paths }) {
  return <svg aria-hidden="true" data-icon={icon} width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[icon]} /></svg>;
}

const locales = [["fr", "Français"], ["en", "English"], ["ar", "العربية"]] as const;

export function Cover({ locale }: { locale: UiLocale }) {
  const copy = editorial[locale];
  const [panel, setPanel] = useState<"menu" | "languages" | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [photoOnly, setPhotoOnly] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const progress = useRef<SVGCircleElement>(null);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const register = "/agency/register?lang=" + locale;
  const login = "/login?lang=" + locale;

  useEffect(() => {
    if (!panel) return;
    function closeOnOutside(e: Event) {
      if (e.target instanceof Node && !nav.current?.contains(e.target)) setPanel(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") { setPanel(null); trigger.current?.focus(); }
    }
    const compact = window.matchMedia("(max-width: 1000px)");
    const close = () => setPanel(null);
    compact.addEventListener("change", close);
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("focusin", closeOnOutside);
    return () => {
      compact.removeEventListener("change", close);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("focusin", closeOnOutside);
    };
  }, [panel]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const network = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
    const lowData = network.connection?.saveData || network.connection?.effectiveType?.includes("2g");
    const stop = () => { if (media.matches) setPlaying(false); };
    if (!videoRefs.current[0]?.canPlayType("video/mp4")) setPhotoOnly(true);
    else if (!media.matches && !lowData) setPlaying(true);
    media.addEventListener("change", stop);
    return () => media.removeEventListener("change", stop);
  }, []);

  useEffect(() => {
    const node = film.current, clip = videoRefs.current[index];
    if (!clip || !node || !playing || photoOnly) return;
    let visible = node.getBoundingClientRect().bottom > 0;
    let stale = false;
    function sync() {
      if (!clip || stale) return;
      if (document.hidden || !visible) { clip.pause(); return; }
      if (!clip.hasAttribute("src")) {
        const compact = window.matchMedia("(max-width: 760px)").matches;
        clip.muted = true;
        clip.src = "/films/" + clip.dataset.film + (compact ? "-sm" : "") + ".mp4";
      }
      if (clip.paused) void clip.play().catch((error: DOMException) => {
        if (stale || error.name === "AbortError") return;
        setPlaying(false);
        if (error.name !== "NotAllowedError") setPhotoOnly(true);
      });
    }
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      visible = Boolean(entries[0]?.isIntersecting);
      sync();
    });
    observer?.observe(node);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      stale = true;
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      clip.pause();
    };
  }, [index, playing, photoOnly]);

  function select(i: number) {
    const target = videoRefs.current[i];
    if (target?.readyState) target.currentTime = 0;
    if (progress.current) progress.current.style.strokeDashoffset = "100";
    setIndex(i);
  }

  const links = <>
    <a href="#partenariat" onClick={() => setPanel(null)}>{copy.service}</a>
    <a href={seoLocalizedPublicPath("about", locale)}>{copy.about}</a>
    <a href={seoLocalizedPublicPath("faq", locale)}>{copy.help}</a>
    <a href={seoLocalizedPublicPath("contact", locale)}>{copy.contact}</a>
  </>;
  const languages = locales.map(([code, label]) => (
    <a key={code} href={seoLocalizedPublicPath("home", code)} lang={code} hrefLang={code}
      aria-current={code === locale ? "page" : undefined}>{label}{code === locale && <Mark icon="check" />}</a>
  ));
  return <div className="ev-home">
    <section ref={film} className="ev-cover" aria-labelledby="ev-title">
      {sequences.map(({name}, i) => (
        <div className="ev-scene" key={name} aria-hidden="true" data-shown={index === i}>
          <picture>
            <source media="(max-width: 760px)" srcSet={"/films/" + name + "-sm.webp"} />
            <img src={"/films/" + name + ".webp"} width="1600" height="900" fetchPriority={i === 0 ? "high" : "low"} alt="" />
          </picture>
          <video ref={el => { videoRefs.current[i] = el; }} data-film={name} muted playsInline preload="none"
            onPlaying={e => { e.currentTarget.dataset.played = "yes"; }}
            onTimeUpdate={e => {
              const el = e.currentTarget;
              if (i === index && progress.current && el.duration)
                progress.current.style.strokeDashoffset = String(100 - 100 * el.currentTime / el.duration);
            }}
            onEnded={() => { if (i === index && playing) select((i + 1) % sequences.length); }} />
        </div>
      ))}
      <nav className="ev-nav" aria-label={copy.menu} ref={nav}>
        <a href={seoLocalizedPublicPath("home", locale)} className="ev-brand" dir="ltr">
          <img src="/brand/visa-os/orbite.png" alt="" width="148" height="101" />
          <span>ESSAFARIA<small>VISA OS</small></span>
        </a>
        <div className="ev-links">{links}</div>
        <div className="ev-access">
          <button className="ev-lang" type="button" aria-expanded={panel === "languages"} aria-label={copy.lang}
            onClick={e => {trigger.current = e.currentTarget; setPanel(panel === "languages" ? null : "languages");}}>
            <Mark icon="globe" />{locale.toUpperCase()}<Mark icon="chevron" />
          </button>
          {panel === "languages" && <div className="ev-dropdown ev-langs">{languages}</div>}
          <a className="ev-login" href={login}>{copy.login}<Mark icon="up" /></a>
          <button type="button" className="ev-menu" aria-expanded={panel === "menu"} aria-label={panel === "menu" ? copy.close : copy.menu}
            onClick={e => {trigger.current = e.currentTarget;setPanel(panel === "menu" ? null : "menu");}}>
            <Mark icon={panel === "menu" ? "close" : "menu"} />
          </button>
        </div>
        {panel === "menu" && <div className="ev-dropdown ev-drawer">{links}<div>{languages}</div></div>}
      </nav>
      <div className="ev-story">
        <h1 id="ev-title"><span>{copy.title}</span><em>{copy.accent}</em></h1>
        <p>{copy.intro}</p>
        <a href={register} className="ev-cta" data-testid="public-register-cta">{copy.partner}<Mark icon="arrow" /></a>
      </div>
      <div className="ev-controls">
        <div className="ev-location">
          {!photoOnly && <button type="button" className="ev-play" aria-label={playing ? copy.pause : copy.play} onClick={() => setPlaying(!playing)}>
            <svg className="ev-dial" aria-hidden="true" viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor">
              <circle cx="24" cy="24" r="22" opacity=".4" />
              <circle ref={progress} cx="24" cy="24" r="22" strokeWidth="2" pathLength="100" strokeDasharray="100" strokeDashoffset="100" />
            </svg><Mark icon={playing ? "pause" : "play"} />
          </button>}
          <span key={index}>{copy.cities[index]}</span>
        </div>
        <a href="#partenariat" className="ev-more">{copy.scroll}<Mark icon="down" /></a>
        <div className="ev-reel" role="group" aria-label={photoOnly ? copy.still : copy.films}>
          {sequences.map(({name}, i) => <button key={name} type="button" onClick={() => select(i)}
            aria-label={copy.cities[i]} aria-pressed={index === i}>
            <img src={"/films/" + name + "-sm.webp"} width="672" height="900" alt="" />
          </button>)}
        </div>
      </div>
    </section>
    <section className="ev-service" id="partenariat" aria-labelledby="ev-service-name">
      <figure>
        <picture>
          <source media="(max-width: 760px)" srcSet="/images/travel/alger-mobile.webp" />
          <img alt="" loading="lazy" src="/images/travel/alger.webp" width="1280" height="960" />
        </picture>
        <figcaption>{copy.airport}<span>{copy.terminal}</span></figcaption>
      </figure>
      <div>
        <h2 id="ev-service-name">{copy.lead} <em>{copy.answer}</em></h2>
        <p>{copy.body}</p>
        {copy.chapters.map(([question, description]) => <details key={question}>
          <summary>{question}<Mark icon="plus" /></summary><p>{description}</p>
        </details>)}
        <a className="ev-text" href={seoLocalizedPublicPath("b2b",locale)}>{copy.more}<Mark icon="arrow" /></a>
      </div>
    </section>
    <section className="ev-end" aria-labelledby="ev-join">
      <picture><source media="(max-width: 760px)" srcSet="/images/travel/dulles-terminal-small.webp" />
        <img src="/images/travel/dulles-terminal.webp" width="1680" height="998" loading="lazy" alt="" />
      </picture>
      <div><h2 id="ev-join">{copy.invitation}<em>{copy.signature}</em></h2>
        <p>{copy.access}</p>
        <div className="ev-actions">
          <a className="ev-cta" href={register}>{copy.register}<Mark icon="arrow" /></a>
          <a className="ev-text" href={seoLocalizedPublicPath("contact",locale)}>{copy.talk}<Mark icon="up" /></a>
        </div>
      </div>
    </section>
    <details className="ev-credits"><summary>{copy.credits}<Mark icon="plus" /></summary>
      {sequences.map((item,i) => <a key={item.name} href={"https://www.pexels.com/video/" + item.source + "/"} rel="noreferrer">
        {copy.cities[i]} · <bdi>{item.author}</bdi></a>)}
    </details>
  </div>;
}
