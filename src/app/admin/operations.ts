/** Presentation only. Keep the query vocabulary shared by the list and its exports. */
export const shortcuts = {
  mine: ["assigned", "me"],
  unassigned: ["assigned", "unassigned"],
  "docs-requested": ["documents", "requested"],
  "docs-missing": ["documents", "missing"],
  "in-process": ["status", "IN_PROCESS"],
  embassy: ["status", "EMBASSY_SENT"],
  urgent: ["priority", "URGENT"],
  aging: ["aging", "7"],
} as const;

export type Shortcut = keyof typeof shortcuts;
const filterKeys = ["q", "agency", "visa", "status", "priority", "from", "to", "assigned", "documents", "aging", "per"];
type Query = Record<string, string | undefined>;

export function queueFilters(query: Query): Record<string, string> {
  const filters: Record<string, string> = {};
  for (const key of filterKeys) {
    const value = query[key];
    if (value) filters[key] = value;
  }
  if (query.view && Object.hasOwn(shortcuts, query.view)) {
    const [key, value] = shortcuts[query.view as Shortcut];
    if (query[key] === undefined) filters[key] = value;
  }
  return filters;
}

export function queueLink(filters: Record<string, string>, shortcut: Shortcut) {
  const [key, value] = shortcuts[shortcut];
  const query = new URLSearchParams(filters);
  if (query.get(key) === value) query.delete(key);
  else query.set(key, value);
  return "/admin/applications" + (query.size ? "?" + query : "");
}

// The server checks both the terminal flag and historical codes in parseBulkIds.
const closedCodes = new Set(["APPROVED", "REJECTED", "COMPLETED", "CANCELLED", "REFUSED"]);
type State = { isTerminal: boolean; statusCode: string };

export function canSelectDossier(row: State) {
  return !row.isTerminal && !closedCodes.has(row.statusCode);
}

/** These are raw counts, never a verdict on the checklist or on document quality. */
export function intakeCheck(row: State & { applicantCount: number; documentCount: number }) {
  if (!canSelectDossier(row) || !["SUBMITTED", "DOCUMENTS_CHECKING"].includes(row.statusCode)) return null;
  if (row.applicantCount === 0) return "noApplicant";
  return row.documentCount === 0 ? "noFiles" : null;
}

/** Use the existing staffNextAction projection. Navigation never changes the workflow. */
export function reviewTarget(row: State & { app: { id: string }; staffNextAction: string }) {
  const href = "/admin/applications/" + row.app.id;
  if (!canSelectDossier(row)) return { href, label: "View final dossier", waiting: false };
  const waiting = row.staffNextAction === "Await requested documents";
  if (waiting || row.statusCode === "DOCUMENTS_CHECKING" || row.staffNextAction === "Review submitted documents") {
    return { href: href + "?tab=documents", label: waiting ? "Open documents" : "Review submitted documents", waiting };
  }
  return { href, label: row.staffNextAction === "Process application" ? "Process application" : "Review dossier", waiting };
}

export function workloadSummary(rows: readonly { assigned: number }[]) {
  const total = rows.reduce((sum, row) => sum + Number(row.assigned), 0);
  return { total, staffed: rows.filter(row => row.assigned > 0).length, officers: rows.length };
}
