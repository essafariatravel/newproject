import { localeTag, type UiLocale } from "@/lib/country-names";
import { caseFocus, caseLink, validCaseDate } from "./case-workspace";

type Query = Record<string, string | undefined>;

export const followUpLabels = {
  fr: {unread:"Messages non lus", cancellation:"Annulations en attente", stale:"Sans activité depuis 7 jours", decision:"Décisions"},
  en: {unread:"Unread messages", cancellation:"Pending cancellations", stale:"No activity for 7 days", decision:"Decisions"},
  ar: {unread:"رسائل غير مقروءة", cancellation:"إلغاءات قيد الانتظار", stale:"دون نشاط منذ 7 أيام", decision:"القرارات"},
};

export function caseFilterDraft(query: Query) {
  return {
    status: query.status ?? "",
    country: query.country ?? "",
    focus: caseFocus(query.focus) ?? "",
    missing: query.missing === "1",
    from: query.from ?? "",
    to: query.to ?? "",
  };
}

/** Match the count preview and the submitted list, including criteria the user just cleared. */
export function caseFilterQuery(query: Query, search: string, draft: ReturnType<typeof caseFilterDraft>) {
  return {
    ...query, ...draft, q: search.trim(), missing: draft.missing ? "1" : undefined,
    page: undefined, work: undefined,
  };
}

export function removeCaseCriterion(query: Query, criterion: "status" | "country" | "period" | "missing" | "focus" | "q") {
  const remove = criterion === "period" ? {from: undefined, to: undefined} : {[criterion]: undefined};
  return caseLink({...query, ...remove, page: undefined, work: undefined});
}

export function creationPeriodLabel(query: Query, locale: UiLocale) {
  const from = validCaseDate(query.from), to = validCaseDate(query.to);
  if (!from && !to) return;
  const date = new Intl.DateTimeFormat(localeTag(locale), {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
  const labels = {
    fr: {from: "À partir du", to: "Jusqu’au"},
    en: {from: "From", to: "Until"},
    ar: {from: "من", to: "إلى"},
  }[locale];
  if (from && to && from <= to) return date.formatRange(new Date(from), new Date(to));
  // A reversed range can come from an edited URL. Keep it removable without throwing.
  return [
    from && labels.from + " " + date.format(new Date(from)),
    to && labels.to + " " + date.format(new Date(to)),
  ].filter(Boolean).join(" · ");
}
