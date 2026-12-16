"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const photos = ".journey-image, .info-terminal, .journal picture";
const chapters = [
  photos, ".tour-heading", ".departure-copy", ".journal header", ".agency-finale > div", ".info-desk", ".info-row > header",
  ".agency-readiness-heading", ".partner-guide-process h2",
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

    function play(target: Element, from: Keyframe, duration: number) {
      const animation = target.animate([from, from.clipPath ? { clipPath: "inset(0)" } : {}], {
        duration, easing: "cubic-bezier(.18,.8,.22,1)",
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
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting || seen.has(target)) continue;
          seen.add(target);
          current.unobserve(target);
          if (target.matches(photos)) {
            play(target, { clipPath: "inset(0 0 65% 0)" }, 980);
            const image = target.querySelector("img");
            if (image) play(image, { transform: "scale(1.13)" }, 1550);
          } else {
            play(target, { opacity: .55, transform: "translateY(18px)" }, 610);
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
