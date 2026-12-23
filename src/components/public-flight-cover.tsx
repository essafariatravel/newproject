"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { UiLocale } from "@/lib/ui-locale-values";
import { publicFilms } from "@/lib/public-films";

const labels = {
  fr: { scenes: "Choisir un film", stop: "Mettre le film en pause", play: "Lire le film" },
  en: { scenes: "Choose a film", stop: "Pause film", play: "Play film" },
  ar: { scenes: "اختيار فيلم", stop: "إيقاف الفيلم مؤقتًا", play: "تشغيل الفيلم" },
};

type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };

export function PublicFlightCover({ locale, children }: { locale: UiLocale; children: ReactNode }) {
  const section = useRef<HTMLElement>(null);
  const films = useRef<(HTMLVideoElement | null)[]>([]);
  const meters = useRef<(HTMLSpanElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [posters, setPosters] = useState([0]);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(true);
  const [failed, setFailed] = useState<string[]>([]);
  const copy = labels[locale];
  const scene = publicFilms[active]!;
  const unavailable = failed.includes(scene.id);

  useEffect(() => {
    const node = section.current;
    if (!node) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const network = (navigator as Navigator & { connection?: Connection }).connection;
    let onScreen = !("IntersectionObserver" in window);
    const visibility = () => setVisible(onScreen && !document.hidden);
    const saveMedia = () => motion.matches || !!network?.saveData ||
      ["slow-2g", "2g"].includes(network?.effectiveType ?? "");
    // A connection change must never undo a pause requested by the visitor.
    const preferences = () => { if (saveMedia()) setPaused(true); };
    const observer = onScreen ? null : new IntersectionObserver(entries => {
      onScreen = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= .12);
      visibility();
    }, { threshold: [.12] });
    observer?.observe(node);
    setPaused(saveMedia());
    visibility();
    setReady(true);
    motion.addEventListener("change", preferences);
    network?.addEventListener("change", preferences);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      motion.removeEventListener("change", preferences);
      network?.removeEventListener("change", preferences);
      document.removeEventListener("visibilitychange", visibility);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    const player = films.current[active];
    if (!player || !ready || unavailable || !visible || paused) return;
    let cancelled = false;
    // Only one clip is requested at a time. A first visit with reduced motion
    // or data saving uses only the stills unless the visitor chooses play.
    if (!player.getAttribute("src")) {
      const small = window.matchMedia("(max-width: 680px)").matches;
      player.src = "/films/" + scene.id + (small ? "-sm" : "") + ".mp4";
    }
    player.muted = true;
    const result = player.play();
    result?.catch(() => {
      // A failed file has its own still. Only an autoplay refusal should
      // switch the other, playable scenes to manual mode.
      if (!cancelled && !player.error) setPaused(true);
    });
    return () => { cancelled = true; player.pause(); };
  }, [active, paused, ready, scene, unavailable, visible]);

  function preparePoster(index: number) {
    setPosters(current => current.includes(index) ? current : [...current, index]);
  }

  function choose(index: number) {
    if (index === active) return;
    preparePoster(index);
    const next = films.current[index];
    if (next?.readyState) next.currentTime = 0;
    meters.current[index]?.style.setProperty("--played", "0");
    setActive(index);
  }

  return (
    <section className="platform-hero" ref={section} aria-labelledby="public-hero-title">
      <div className="film-stage" aria-hidden="true">
        {publicFilms.map(({ id }, index) => (
          <div className="film-shot" key={id} data-scene={id} data-current={index === active}>
            {/* One responsive poster shared by initial paint, paused playback and network fallback. */}
            {posters.includes(index) && <picture>
              <source media="(max-width: 680px)" srcSet={"/films/" + id + "-sm.webp"} width="672" height="900" />
              <img width="1600" height="900" alt="" src={"/films/" + id + ".webp"}
                fetchPriority={index === 0 ? "high" : "low"} />
            </picture>}
            <video ref={node => { films.current[index] = node; }} muted playsInline preload="none" disablePictureInPicture tabIndex={-1}
              onPlaying={event => { event.currentTarget.dataset.frame = "true"; }}
              onError={event => {
                event.currentTarget.dataset.frame = "false";
                setFailed(ids => ids.includes(id) ? ids : [...ids, id]);
              }}
              onTimeUpdate={event => {
                const video = event.currentTarget;
                if (Number.isFinite(video.duration) && video.duration > 0) {
                  meters.current[index]?.style.setProperty("--played", String(video.currentTime / video.duration));
                  const nextIndex = (index + 1) % publicFilms.length;
                  if (!video.paused && video.duration - video.currentTime < 2 && !posters.includes(nextIndex)) {
                    preparePoster(nextIndex);
                  }
                }
              }}
              onEnded={() => { if (active === index && !paused && visible) choose((index + 1) % publicFilms.length); }} />
          </div>
        ))}
      </div>
      {children}
      <div className="film-controls">
        <div className="film-place">
          {ready && !unavailable && <button type="button" className="film-toggle" aria-label={paused ? copy.play : copy.stop}
            onClick={() => setPaused(value => !value)}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
              <path d={paused ? "M4 2.6 15 9 4 15.4Z" : "M4.5 3H8v12H4.5z M11 3h3.5v12H11z"} />
            </svg>
          </button>}
          <div className="film-location">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.7" />
            </svg>
            <span>{scene[locale][0]}<span className="film-country">{locale === "ar" ? "، " : ", "}{scene[locale][1]}</span></span>
          </div>
        </div>
        <div className="film-picker" role="group" aria-label={copy.scenes} hidden={!ready}>
          {publicFilms.map((item, index) => (
            <button type="button" key={item.id} className="film-thumb" aria-label={item[locale].join(locale === "ar" ? "، " : ", ")}
              aria-pressed={index === active} onClick={() => choose(index)}>
              <span className="film-name" aria-hidden="true">{item[locale][0]}</span>
              <span className="film-meter" ref={node => { meters.current[index] = node; }} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
