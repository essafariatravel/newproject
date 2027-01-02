import { civilDay } from "./travel-deadline";

interface AgencyDelayInput {
  submitted: Date | string | null;
  minDays: number | null;
  maxDays: number | null;
  status: string;
  terminal: boolean;
  cancelPending: boolean;
}

const localDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Algiers", year: "numeric", month: "2-digit", day: "2-digit",
});

function submissionDay(value: AgencyDelayInput["submitted"]): number | null {
  if (!value) return null;
  if (typeof value === "string") {
    const day = civilDay(value.slice(0, 10));
    if (day === null || value.length === 10) return day;
    // A zoneless timestamp would otherwise depend on the server's timezone.
    if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? civilDay(localDate.format(date)) : null;
}

/**
 * Agency advisory only. Use the original submission and the dossier's own
 * estimate, never the live catalogue, latest message or latest status change.
 * Pass the Algeria-local YYYY-MM-DD for this read as today.
 */
export function agencyDelayExceeded(input: AgencyDelayInput, today: string): boolean {
  const { status, terminal, cancelPending, submitted, minDays, maxDays } = input;
  // The projected "replace" status already takes priority for any open request.
  if (terminal || cancelPending || !["sent", "review", "processing", "embassy", "filed"].includes(status)) return false;
  if (minDays === null || maxDays === null || !Number.isSafeInteger(minDays) ||
      !Number.isSafeInteger(maxDays) || minDays < 1 || maxDays < minDays) return false;

  const start = submissionDay(submitted);
  const end = civilDay(today);
  if (start === null || end === null || end <= start) return false;

  // Count fully elapsed Sunday–Thursday days strictly between submission and
  // today. The entire final day remains available, even across a weekend.
  const days = end - start - 1;
  let workingDays = Math.floor(days / 7) * 5;
  const weekday = new Date(start * 86_400_000).getUTCDay();
  for (let i = 1; i <= days % 7; i++) {
    if ((weekday + i) % 7 < 5) workingDays++;
  }
  return workingDays >= maxDays;
}
