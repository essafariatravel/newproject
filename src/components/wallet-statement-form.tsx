"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { DatePicker } from "@/components/date-picker";

/**
 * Wallet statement PDF — date-range picker (AGENCY_ADMIN only).
 * A failed download leaves the selected interval available for retry.
 * submit is JS-guarded against inverted ranges (server validates too).
 */
export interface WalletStatementCopy {
  title: string;
  body: string;
  from: string;
  to: string;
  generate: string;
  alertMissing: string;
  alertInverted: string;
}

export function WalletStatementForm({
  today,
  defaultFrom,
  copy,
  locale = "en",
  dateRange,
}: {
  today: string;
  defaultFrom: string;
  copy: WalletStatementCopy;
  locale?: "en" | "fr" | "ar";
  dateRange?: ReactNode;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const labels = {
    fr: { period: "Le PDF inclut toutes les opérations de la période choisie en UTC, sans les filtres de la liste.", busy: "Préparation du PDF…", retry: "Le relevé est indisponible. Réessayez dans un instant.", wait: "Veuillez patienter une minute avant de réessayer.", range: "Vérifiez les dates ou choisissez une période plus courte.", login: "Reconnectez-vous pour télécharger ce relevé." },
    en: { period: "All transactions in the selected UTC date range are included, regardless of the list filters.", busy: "Preparing PDF…", retry: "Statement unavailable. Please try again shortly.", wait: "Please wait a minute before trying again.", range: "Check the dates or choose a shorter period.", login: "Sign in again to download this statement." },
    ar: { period: "يشمل الكشف جميع العمليات خلال الفترة المحددة بالتوقيت العالمي دون تطبيق فلاتر القائمة.", busy: "جارٍ إعداد الملف…", retry: "تعذر إعداد الكشف. حاول مجددًا بعد قليل.", wait: "انتظر دقيقة قبل المحاولة مجددًا.", range: "تحقق من التاريخين أو اختر فترة أقصر.", login: "سجّل الدخول مجددًا لتنزيل الكشف." },
  }[locale];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const from = String(data.get("from") ?? ""), to = String(data.get("to") ?? "");
    if (!from || !to) return setError(copy.alertMissing);
    if (from > to) return setError(copy.alertInverted);
    setError("");
    setBusy(true);
    try {
      const query = new URLSearchParams({ from, to, lang: locale === "en" ? "en" : "fr" });
      const response = await fetch(form.action + "?" + query, { cache: "no-store", credentials: "same-origin" });
      if (response.redirected || response.status === 401) return setError(labels.login);
      if (response.status === 429) return setError(labels.wait);
      if (response.status === 400) return setError(labels.range);
      if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) return setError(labels.retry);
      const file = await response.blob();
      if (await file.slice(0, 5).text() !== "%PDF-") return setError(labels.retry);
      const url = URL.createObjectURL(file);
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "ESSAFARIA-" + [from,to].join("_").replace(/[^0-9_-]/g,"") + ".pdf";
        anchor.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
    } catch {
      setError(labels.retry);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="wallet-statement" aria-labelledby="wallet-statement-title">
      <h3 id="wallet-statement-title" className="text-lg font-semibold text-navy-800">{copy.title}</h3>
      <p className="mt-2 text-base text-slate-600">
        {labels.period}
      </p>
      <form
        method="get"
        action="/api/agency/wallet/statement"
        className="mt-4 flex flex-wrap items-end gap-4"
        onSubmit={submit}
        aria-busy={busy}
        onChange={() => setError("")}
      >
        <input type="hidden" name="lang" value={locale === "en" ? "en" : "fr"} />
        {dateRange ?? <>
        <div>
          <label htmlFor="wallet-stmt-from" className="label">{copy.from}</label>
          <DatePicker id="wallet-stmt-from" name="from" required defaultValue={defaultFrom} max={today} locale={locale} placeholder="YYYY-MM-DD" />
        </div>
        <div>
          <label htmlFor="wallet-stmt-to" className="label">{copy.to}</label>
          <DatePicker id="wallet-stmt-to" name="to" required defaultValue={today} max={today} locale={locale} placeholder="YYYY-MM-DD" />
        </div>
        </>}
        <button type="submit" className="btn-primary px-4" disabled={busy}>{busy ? labels.busy : copy.generate}</button>
      </form>
      {locale === "ar" && <p className="mt-2 text-slate-600">يصدر هذا الكشف باللغة الفرنسية.</p>}
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </section>
  );
}
