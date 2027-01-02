import { qualifiedTable } from "./database-schema";

export const FILING_CONFIRMED = "APPLICATION_FILING_CONFIRMED";

function sqlAlias(alias: string) {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(alias)) throw new Error("Invalid application alias.");
  return alias;
}

/** Identify this visit to the current status, even if a dossier returns to IN_PROCESS. */
export function filingHistoryIdSql(alias = "a"): string {
  const a = sqlAlias(alias);
  return `(select cast(fh.id as text) from ${qualifiedTable("application_status_history")} fh
    where fh.application_id=${a}.id and fh.to_status_id=${a}.status_id
    order by fh.created_at desc, fh.id desc limit 1)`;
}

/**
 * Use for IN_PROCESS only. Pass the joined history alias when reading a past step.
 * A VFS number, free-text note or earlier processing cycle never confirms filing.
 * Old dossiers without history need an explicit confirmation too (JSON null).
 */
export function confirmedFilingAtSql(alias = "a", historyAlias?: string): string {
  const a = sqlAlias(alias);
  const historyId = historyAlias ? `cast(${sqlAlias(historyAlias)}.id as text)` : filingHistoryIdSql(a);
  return `(select min(fc.created_at) from ${qualifiedTable("audit_logs")} fc
    where fc.entity='application' and fc.entity_id=cast(${a}.id as text)
      and fc.agency_id=${a}.agency_id and fc.action='${FILING_CONFIRMED}'
      and (fc.metadata->'statusHistoryId') is not null
      and (fc.metadata->>'statusHistoryId') is not distinct from ${historyId})`;
}

export interface FilingState {
  statusCode: string;
  submitted: boolean;
  active: boolean;
  embassy: string;
  pendingCancellation: boolean;
  openRequest: boolean;
  historyId: string | null;
  confirmedAt: Date | string | null;
}

export function filingAction(row: FilingState, expectedHistoryId: string | null) {
  if (row.statusCode !== "IN_PROCESS" || !row.active || !row.submitted ||
      !["OPTIONAL", "NOT_APPLICABLE"].includes(row.embassy) ||
      row.pendingCancellation || row.openRequest || row.historyId !== expectedHistoryId) return "blocked";
  return row.confirmedAt ? "already-confirmed" : "confirm";
}

export const filingCopy = {
  fr: {
    action: "Confirmer le dépôt",
    question: "La demande a-t-elle bien été déposée auprès du service compétent ? L’agence sera informée.",
    confirmed: "Dépôt confirmé",
    pending: "Confirmez uniquement après le dépôt officiel.",
    embassy: "Confirmer le dépôt à l’ambassade",
    changed: "Le dossier a changé. Vérifiez son état avant de confirmer le dépôt.",
  },
  en: {
    action: "Confirm filing",
    question: "Has the application been filed with the relevant authority? The agency will be notified.",
    confirmed: "Filing confirmed",
    pending: "Confirm only after official filing.",
    embassy: "Confirm filing at the embassy",
    changed: "The application has changed. Review its status before confirming filing.",
  },
  ar: {
    action: "تأكيد الإيداع",
    question: "هل أُودع الطلب لدى الجهة المختصة؟ سيتم إبلاغ الوكالة.",
    confirmed: "تم تأكيد الإيداع",
    pending: "لا تؤكدوا الإيداع إلا بعد إتمامه رسميًا.",
    embassy: "تأكيد الإيداع لدى السفارة",
    changed: "تغير الملف. راجعوا حالته قبل تأكيد الإيداع.",
  },
};
