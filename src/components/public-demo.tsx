"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { UiLocale } from "@/lib/ui-locale-values";

const close = { fr: "Fermer la démo", en: "Close demo", ar: "إغلاق التجربة" };

function focusDemoLink() {
  // Fragment navigation can move focus to the body before showModal runs.
  document.querySelector<HTMLAnchorElement>('.platform-hero a[href="#visa-services"]')?.focus({ preventScroll: true });
}

export function PublicDemo({ locale, children }: { locale: UiLocale; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<{ hash: string; top: number } | null>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    function sync(event?: HashChangeEvent) {
      if (location.hash === "#visa-services") {
        if (!node?.open) {
          origin.current = event ? { hash: new URL(event.oldURL).hash, top: window.scrollY } : null;
          node?.showModal();
        }
      } else {
        if (node?.open) {
          node.querySelector<HTMLDialogElement>("dialog[open]")?.close();
          node.close();
        }
        // Going back to a chapter fragment would otherwise scroll to its
        // heading, even if the visitor scrolled back to the film before opening.
        const previous = origin.current;
        origin.current = null;
        if (previous && location.hash === previous.hash) {
          window.scrollTo({ top: previous.top, behavior: "instant" });
          focusDemoLink();
        }
      }
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  return (
    <dialog id="visa-services" className="demo-stage" ref={dialog} aria-labelledby="chapter-title"
      onClose={event => {
        // A screenshot can open its own dialog inside the demonstration.
        if (event.target !== event.currentTarget || location.hash !== "#visa-services" || event.currentTarget.open) return;
        if (origin.current) history.back();
        else {
          history.replaceState(history.state, "", location.pathname + location.search);
          focusDemoLink();
        }
      }}>
      <div className="demo-nav">
        <bdi dir="ltr">ESSAFARIA Visa OS</bdi>
        <button type="button" onClick={() => dialog.current?.close()}>
          {close[locale]}
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true">
            <path d="M5 5l14 14M5 19 19 5" />
          </svg>
        </button>
        <noscript><a href="#public-main">{close[locale]}</a></noscript>
      </div>
      {children}
    </dialog>
  );
}
