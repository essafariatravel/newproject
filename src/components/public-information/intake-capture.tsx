"use client";

import { useId, useRef, type CSSProperties } from "react";
import type { UiLocale } from "@/lib/ui-locale-values";
import { visaCapture } from "./visa-capture";

const copy = {
  fr: { sample: "Voir le formulaire vierge", close: "Fermer" },
  en: { sample: "View the blank form", close: "Close" },
  ar: { sample: "عرض الاستمارة الفارغة", close: "إغلاق" },
} as const;

export function IntakeCapture({ locale, alt, linkLabel }: {
  locale: UiLocale;
  alt: string;
  linkLabel?: string;
}) {
  const labels = copy[locale];
  const image = visaCapture(locale);
  const ratios = {
    "--proof-wide-ratio": `${image.width} / ${image.height}`,
    "--proof-small-ratio": `${image.smallWidth} / ${image.smallHeight}`,
  } as CSSProperties;
  const title = useId();
  const opener = useRef<HTMLAnchorElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <a className="intake-enlarge" ref={opener} href={image.wide} aria-haspopup="dialog" onClick={event => {
      if (!dialog.current?.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dialog.current.showModal();
    }}>
      {linkLabel ?? labels.sample}
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />
      </svg>
    </a>
    <dialog className="intake-dialog" ref={dialog} aria-labelledby={title}
      onClose={() => opener.current?.focus({ preventScroll: true })}>
      <div><h3 id={title}>{labels.sample}</h3>
        <button type="button" onClick={() => dialog.current?.close()}>{labels.close}</button>
      </div>
      <picture className="proof-screen" style={ratios}>
        <source media="(max-width: 639px)" srcSet={image.small} width={image.smallWidth} height={image.smallHeight} />
        <img src={image.wide} alt={alt} width={image.width} height={image.height} loading="lazy" decoding="async" />
      </picture>
    </dialog>
  </>;
}
