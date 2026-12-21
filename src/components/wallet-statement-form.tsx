"use client";

import { useState } from "react";
import { DatePicker } from "@/components/date-picker";

/**
 * Wallet statement PDF — date-range picker (AGENCY_ADMIN only).
 * Submits a plain GET so the browser launches a real file download;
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
}: {
  today: string;
  defaultFrom: string;
  copy: WalletStatementCopy;
  locale?: "en" | "fr" | "ar";
}) {
  const [error, setError] = useState("");
  return (
    <section className="py-4" aria-labelledby="wallet-statement-title">
      <h3 id="wallet-statement-title" className="text-lg font-semibold text-navy-800">{copy.title}</h3>
      <p className="mt-2 text-base text-slate-600">
{copy.body}
      </p>
      <form
        method="get"
        action="/api/agency/wallet/statement"
        className="mt-4 flex flex-wrap items-end gap-4"
        onSubmit={(e) => {
          setError("");
          const fd = new FormData(e.currentTarget);
          const from = String(fd.get("from") ?? "");
          const to = String(fd.get("to") ?? "");
          if (!from || !to) {
            e.preventDefault();
            setError(copy.alertMissing);
            return;
          }
          if (from > to) {
            e.preventDefault();
            setError(copy.alertInverted);
          }
        }}
      >
        <input type="hidden" name="lang" value={locale === "en" ? "en" : "fr"} />
        <div>
          <label htmlFor="wallet-stmt-from" className="label">{copy.from}</label>
          <DatePicker id="wallet-stmt-from" name="from" required defaultValue={defaultFrom} max={today} locale={locale} placeholder="YYYY-MM-DD" />
        </div>
        <div>
          <label htmlFor="wallet-stmt-to" className="label">{copy.to}</label>
          <DatePicker id="wallet-stmt-to" name="to" required defaultValue={today} max={today} locale={locale} placeholder="YYYY-MM-DD" />
        </div>
        <button type="submit" className="btn-primary px-4">{copy.generate}</button>
      </form>
      {locale === "ar" && <p className="mt-2 text-slate-600">يصدر هذا الكشف باللغة الفرنسية.</p>}
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </section>
  );
}
