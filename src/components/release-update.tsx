"use client";

import { useEffect, useRef, useState } from "react";
import { releaseRecoveryCopy } from "@/lib/release-recovery-copy";
import type { UiLocale } from "@/lib/ui-locale-values";

export function ReleaseUpdate({ deployment, locale, className }: {
  deployment: string | null;
  locale: UiLocale;
  className?: string;
}) {
  const [newer, setNewer] = useState(false);
  const lastCheck = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const check = async () => {
      if (!deployment || newer || document.visibilityState !== "visible" || Date.now() - lastCheck.current < 60_000) return;
      lastCheck.current = Date.now();
      try {
        const response = await fetch("/api/runtime/version", { cache: "no-store", signal: controller.signal, redirect: "error" });
        if (!response.ok) return;
        const { deployment: current } = await response.json();
        if (typeof current === "string" && current !== deployment) setNewer(true);
      } catch {
        // A failed health probe leaves the current form usable.
      }
    };
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [deployment, newer]);

  if (!newer) return null;
  const copy = releaseRecoveryCopy(locale);
  return (
    <p role="status" className={className}>
      {copy.updated}{" "}
      <button type="button" className="underline" onClick={() => window.location.reload()}>{copy.reload}</button>
    </p>
  );
}
