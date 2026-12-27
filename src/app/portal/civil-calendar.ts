import { civilDate } from "@/lib/traveller-hub-policy";

export type CalendarLocale = "fr" | "en" | "ar";
export type Interval = { from: string; to: string };
export const utcDate = (day: string) => new Date(day + "T00:00:00Z");
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);
export const monthStart = (day: string) => day.slice(0, 7) + "-01";
export const mondayOffset = (day: string) => (utcDate(day).getUTCDay() + 6) % 7;
export function addDays(day: string, delta: number) {
  const date = utcDate(day);
  date.setUTCDate(date.getUTCDate() + delta);
  return isoDay(date);
}
export function addMonths(day: string, delta: number) {
  const date = utcDate(day);
  const originalDay = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + delta + 1, 0);
  date.setUTCDate(Math.min(originalDay, date.getUTCDate()));
  return isoDay(date);
}

export const clampDay = (day: string, min: string, max: string) =>
  day < min ? min : day > max ? max : day;

export function nextInterval({ from, to }: Interval, day: string): Interval {
  if (!from || to) return { from: day, to: "" };
  return day < from ? { from: day, to: from } : { from, to: day };
}

export const localeName = (locale: CalendarLocale) =>
  ({ fr: "fr-FR", en: "en-GB", ar: "ar-DZ" })[locale];

const formatters = new Map<string, Intl.DateTimeFormat>();
export function formatCivilDate(value: string | null | undefined, locale: CalendarLocale, short = false) {
  if (!civilDate(value)) return "—";
  const key = locale + short;
  let format = formatters.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(localeName(locale), {
      timeZone: "UTC", calendar: "gregory", day: "numeric", month: short ? "short" : "long", year: "numeric",
    });
    formatters.set(key, format);
  }
  return format.format(utcDate(value!));
}

/** Convert pasted ISO dates, slash-separated dates and numeric phone keyboards.
 * Preserve an invalid draft for the owning form's business validation. */
export function draftDate(input: string) {
  const clean = input.trim().replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15));
  const match = /^(\d{2})\/?(\d{2})\/?(\d{4})$/.exec(clean);
  return match ? match[3] + "-" + match[2] + "-" + match[1] : clean;
}
export function displayDate(value: string) {
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}

export function intervalIssue({ from, to }: Interval, min: string, max: string) {
  const bad = (day: string) => day && (!civilDate(day) || day < min || day > max);
  if (bad(from) || bad(to) || (to && !from)) return "invalid";
  if (from && !to) return "incomplete";
  if (to < from) return "reversed";
  return null;
}
