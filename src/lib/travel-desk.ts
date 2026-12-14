import type { UiLocale } from "./ui-locale-values";

export type Service = { label: string; quantity: string; sale: string; cost: string };
export type TripDates = { arrival: string; departure: string };
export const maxServices = 20;

function latinDigits(value: string) {
  return value.trim().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
}

/** Amounts remain integer centimes. Bounds keep the full 20-line quote within safe integers. */
export function parseDzd(value: string) {
  const raw = latinDigits(value);
  if (!/^(?:\d{1,9}|\d{1,3}(?:[ \u00a0\u202f٬]\d{3}){1,2})(?:[.,٫]\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.replace(/[ \u00a0\u202f٬]/g, "").split(/[.,٫]/);
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function units(value: string) {
  const raw = latinDigits(value);
  return /^\d{1,3}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null;
}

function calendarDay(value: string) {
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return null;
  const timestamp = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0,10) === value ? timestamp : null;
}

export function stayLength(arrival: string, departure: string) {
  const start = calendarDay(arrival), end = calendarDay(departure);
  if (start === null || end === null || start > end) return null;
  const nights = (end - start) / 86_400_000;
  return { nights, days: nights + 1 };
}

export function quote(rows: readonly Service[]) {
  if (!rows.length || rows.length > maxServices) return null;
  const lines: {label: string; quantity: number; sale: number; subtotal: number}[] = [];
  let total = 0, margin: number | null = 0;
  for (const item of rows) {
    const label = item.label.trim();
    const quantity = units(item.quantity), sale = parseDzd(item.sale);
    const cost = item.cost.trim() ? parseDzd(item.cost) : null;
    if (!label || label.length > 90 || /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(label)
        || !quantity || sale === null || (item.cost.trim() && cost === null)) return null;
    const subtotal = quantity * sale;
    total += subtotal;
    margin = cost === null || margin === null ? null : margin + (sale - cost) * quantity;
    lines.push({label, quantity, sale, subtotal});
  }
  return { total, margin, lines };
}

export function priceText(value: number, locale: UiLocale) {
  return (value / 100).toLocaleString(locale === "ar" ? "ar-DZ" : locale, {
    minimumFractionDigits: 2, maximumFractionDigits: 2, numberingSystem: "latn",
  }) + " DZD";
}

export const quoteWords = {
  fr: {heading: "Devis estimatif", total: "Total", days: "Jours", nights: "Nuits", note: "Sous réserve de disponibilité et de confirmation du tarif."},
  en: {heading: "Travel estimate", total: "Total", days: "Days", nights: "Nights", note: "Subject to availability and price confirmation."},
  ar: {heading: "عرض سعر تقديري", total: "المجموع", days: "الأيام", nights: "الليالي", note: "يخضع العرض للتوفر وتأكيد السعر."},
};

export function tripText(locale: UiLocale, dates: TripDates) {
  const stay = stayLength(dates.arrival, dates.departure);
  if (!stay) return "";
  const format = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : locale, { dateStyle: "medium", timeZone: "UTC" });
  const t = quoteWords[locale];
  return format.format(new Date(dates.arrival)) + " – " + format.format(new Date(dates.departure))
    + "\n" + t.days + " " + stay.days + " · " + t.nights + " " + stay.nights;
}

/** Explicit customer fields. Never format the raw form, unit costs or internal margin. */
export function customerText(result: NonNullable<ReturnType<typeof quote>>, locale: UiLocale, dates: TripDates) {
  const t = quoteWords[locale], amount = (value: number) => priceText(value,locale);
  return [t.heading, tripText(locale,dates),
    ...result.lines.map(line => line.label + " · " + line.quantity + " × " + amount(line.sale) + " = " + amount(line.subtotal)),
    t.total + " · " + amount(result.total), t.note].filter(Boolean).join("\n");
}

export const deskTitles = {fr:"Devis et durée de séjour",en:"Quotes and trip length",ar:"عرض السعر ومدة الإقامة"};
const actions = [
  {id:"tools",href:"/portal/tools",title:deskTitles,terms:"marge tarif estimation prix calculateur voyage nuits margin cost travel calculator estimate nights تكلفة حاسبة الهامش ليالي"},
  {id:"academy",href:"/portal/academy",title:{fr:"Academy · Formations",en:"Academy · Training",ar:"الأكاديمية والتكوين"},terms:"cours apprendre atelier training course learn دورة تدريب التعلم التكوين"},
  {id:"groups",href:"/portal/applications/groups",title:{fr:"Dossiers groupes",en:"Group cases",ar:"طلبات المجموعات"},terms:"famille family عائلة"},
  {id:"travellers",href:"/portal/applicants",title:{fr:"Voyageurs",en:"Travellers",ar:"المسافرون"},terms:"profils passeport travelers profile passport جواز السفر المسافرين"},
] as const;

function fold(s:string) {
  return s.normalize("NFD").replace(/[\p{M}ـ]/gu,"").toLowerCase().trim();
}

export function findDeskActions(term:string, locale:UiLocale, visible:{groups:boolean;travellers:boolean}) {
  const terms = fold(term).split(/\s+/);
  return actions.flatMap(({id,href,title,terms:keywords})=>{
    if ((id === "groups" || id === "travellers") && !visible[id]) return [];
    const haystack = fold([...Object.values(title),keywords].join(" "));
    return terms.every(word => haystack.includes(word)) ? [{id,href,title:title[locale]}] : [];
  });
}
