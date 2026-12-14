import type { Ref } from "react";
import { priceText, quoteWords, tripText, type quote, type TripDates } from "@/lib/travel-desk";
import type { UiLocale } from "@/lib/ui-locale-values";

type EstimateProps = {
  locale: UiLocale;
  dates: TripDates;
  result: NonNullable<ReturnType<typeof quote>>;
  ref?: Ref<HTMLElement>;
};

export function CustomerEstimate({ locale, dates, result: { lines, total }, ref }: EstimateProps) {
  const words = quoteWords[locale], trip = tripText(locale, dates);
  return <article ref={ref} tabIndex={-1} aria-label={words.heading} dir={locale === "ar" ? "rtl" : "ltr"}>
    <header>
      <h3>{words.heading}</h3>
      {trip && <p>{trip}</p>}
    </header>
    <ol>
      {lines.map(({ label, quantity, sale, subtotal }, index) => <li key={index}>
        <div>
          <bdi>{label}</bdi>
          <small dir="ltr">{quantity} × {priceText(sale, locale)}</small>
        </div>
        <strong dir="ltr">{priceText(subtotal, locale)}</strong>
      </li>)}
    </ol>
    <footer>
      <div><span>{words.total}</span><strong dir="ltr">{priceText(total, locale)}</strong></div>
      <p>{words.note}</p>
    </footer>
  </article>;
}
