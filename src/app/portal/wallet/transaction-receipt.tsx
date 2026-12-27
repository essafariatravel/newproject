"use client";

import { useState, type MouseEvent } from "react";

const copy = {
  fr: {
    label: "Télécharger le reçu de l’opération (PDF)", busy: "Création du reçu…",
    wait: "Patientez une minute avant de réessayer.", error: "Reçu indisponible. Réessayez dans un instant.",
    auth: "Reconnectez-vous pour télécharger ce reçu.",
  },
  en: {
    label: "Download transaction receipt (PDF)", busy: "Preparing receipt…",
    wait: "Wait one minute before trying again.", error: "Receipt unavailable. Try again shortly.",
    auth: "Sign in again to download this receipt.",
  },
  ar: {
    label: "تنزيل إيصال العملية بالفرنسية · PDF", busy: "جارٍ إعداد الإيصال…",
    wait: "انتظر دقيقة قبل المحاولة مجددًا.", error: "الإيصال غير متاح. حاول مرة أخرى بعد قليل.",
    auth: "سجّل الدخول مجددًا لتنزيل هذا الإيصال.",
  },
};

export function TransactionReceipt({ transactionId, reference, locale, compact=false }: {
  transactionId: string; reference: string; locale: keyof typeof copy; compact?:boolean;
}) {
  const labels = copy[locale];
  const href = "/api/agency/wallet/receipt?" + new URLSearchParams({ id: transactionId, lang: locale === "en" ? "en" : "fr" });
  const [state, setState] = useState<"idle" | "busy" | "wait" | "error" | "auth">("idle");

  async function download(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.altKey || event.shiftKey || event.ctrlKey) return;
    event.preventDefault();
    if (state === "busy") return;
    setState("busy");
    try {
      const response = await fetch(href, { cache: "no-store", credentials: "same-origin" });
      if (response.status === 429) return setState("wait");
      if (response.status === 401 || response.redirected) return setState("auth");
      if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) return setState("error");
      const file = await response.blob();
      if (await file.slice(0, 5).text() !== "%PDF-") return setState("error");
      const url = URL.createObjectURL(file);
      try {
        const anchor = document.createElement("a");
        anchor.download = "ESSAFARIA-" + reference.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80) + ".pdf";
        anchor.href = url;
        anchor.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return (
    <div className={compact?"p36-receipt":"grid gap-2"}>
      <a title={compact?labels.label+" · "+reference:undefined} className={compact?undefined:"btn-secondary whitespace-normal text-balance text-center py-1.5"} download href={href} onClick={download}
         aria-disabled={state === "busy"} aria-busy={state === "busy"}>
        {compact?<><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M6 2h8l5 5v15H5V2h1Zm8 0v6h5m-7 3v7m-3-3 3 3 3-3"/></svg>
          <span className="sr-only">{state==="busy"?labels.busy:labels.label} · <bdi>{reference}</bdi></span></>:state==="busy"?labels.busy:labels.label}
      </a>
      {state !== "idle" && state !== "busy" ? <small role="status">{labels[state]}</small> : null}
    </div>
  );
}
