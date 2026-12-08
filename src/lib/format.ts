/** BCP-47 tag per UI locale — dates must never mix languages (§53). */
export function dateLocale(locale: string = "en"): string {
  return locale === "fr" ? "fr-FR" : locale === "ar" ? "ar-DZ" : "en-GB";
}

export function formatDate(d: Date | string | null | undefined, locale: string = "en"): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(dateLocale(locale), { day: "2-digit", month: "short", year: "numeric" });
}

/** Month + year only (legal pages, statements) — localized, no invented dates. */
export function formatMonthYear(d: Date | string | null | undefined, locale: string = "en"): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(dateLocale(locale), { month: "long", year: "numeric" });
}

export function formatDateTime(d: Date | string | null | undefined, locale: string = "en"): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(dateLocale(locale), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * DZD-only formatting — operational currency is always DZD.
 * Locale-aware grouping, consistent suffix.
 * Historical rows may carry legacy currency metadata; we preserve the numeric
 * value but render as DZD to avoid €/$ confusion.
 */
export function formatAmount(amount: string | number, _currency?: string | null, _locale: string = "en"): string {
  const n = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(n)) return "—";
  // One operational notation across the three languages; currency codes and
  // decimal figures remain LTR even inside Arabic records.
  const formatted = new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n).replaceAll(",", " ");
  return `${formatted} DZD`;
}

/** Alias for explicit DZD formatting where currency param is not needed */
export function formatDZD(amount: string | number, locale: string = "en"): string {
  return formatAmount(amount, "DZD", locale);
}

/** Zero denotes an unpublished processing estimate, never an immediate turnaround. */
export function formatProcessingDays(min: number, max: number, locale: "en" | "fr" | "ar" = "en"): string {
  if (min <= 0 || max <= 0) return { en: "On request", fr: "Sur demande", ar: "عند الطلب" }[locale];
  if (min === max) return min === 1 ? { en: "1 working day", fr: "1 jour ouvré", ar: "يوم عمل واحد" }[locale] : { en: `${min} working days`, fr: `${min} jours ouvrés`, ar: `${min} أيام عمل` }[locale];
  return { en: `${min}–${max} working days`, fr: `${min}–${max} jours ouvrés`, ar: `${min}–${max} أيام عمل` }[locale];
}

/** Ghana catalogue offer is explicitly expressed in hours, not working days. */
export function formatVisaProcessingDays(code:string,min:number,max:number,locale:"en"|"fr"|"ar"="en"):string {
  if(code==="GHA-VIS-STD" && min===1 && max===1) return {en:"24 hours",fr:"24 h",ar:"24 ساعة"}[locale];
  return formatProcessingDays(min,max,locale);
}

export function titleize(code: string): string {
  return code
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function personName(p: { firstName: string; middleName?: string | null; lastName: string }) {
  return [p.firstName, p.middleName, p.lastName].filter(Boolean).join(" ");
}

export function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function bytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
