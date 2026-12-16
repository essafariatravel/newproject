"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const photos = ".journey-image, .info-terminal";
const rows = ".public-guide-index > a, .access-process li, .info-question, .info-lines > *, .partner-guide-steps li";
const chapters = [
  photos, rows, ".tour-heading", ".visa-tour-rail", ".access-layout h2", ".info-desk",
  ".info-row > header", ".agency-readiness-heading", ".info-paths section", ".partner-guide-process h2",
].join(", ");

export function PublicMotion() {
  const pathname = usePathname();
  useEffect(() => {
    const main = document.getElementById("public-main");
    if (!main?.parentElement?.querySelector(":scope > [data-marketing]") ||
        !Element.prototype.animate || !("IntersectionObserver" in window)) return;

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animations = new Set<Animation>();
    const seen = new WeakSet<Element>();
    let observer: IntersectionObserver | undefined;

    function play(target: Element, from: Keyframe, duration: number, delay = 0) {
      const animation = target.animate([from, from.clipPath ? { clipPath: "inset(0)" } : {}], {
        duration, delay, fill: "backwards", easing: "cubic-bezier(.18,.8,.22,1)",
      });
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    }

    function stop() {
      observer?.disconnect();
      for (const animation of animations) animation.cancel();
      animations.clear();
    }

    function sync() {
      stop();
      if (preference.matches || document.hidden) return;
      const current = new IntersectionObserver(entries => {
        if (current !== observer || preference.matches || document.hidden) return;
        let row = 0;
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting || seen.has(target)) continue;
          seen.add(target);
          current.unobserve(target);
          if (target.matches(photos)) {
            play(target, { clipPath: "inset(0 0 65% 0)" }, 980);
            const image = target.querySelector("img");
            if (image) play(image, { transform: "scale(1.13)" }, 1550);
          } else if (target.matches(rows)) {
            play(target, { opacity: .3, transform: "translateY(14px)" }, 540, Math.min(row++, 4) * 58);
          } else {
            play(target, { opacity: .4, transform: "translateY(28px)" }, 780);
          }
        }
      }, { rootMargin: "0px 0px -4% 0px" });
      observer = current;
      main?.querySelectorAll(chapters).forEach(element => {
        if (!seen.has(element)) current.observe(element);
      });
    }

    sync();
    preference.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      stop();
      preference.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [pathname]);
  return null;
}
