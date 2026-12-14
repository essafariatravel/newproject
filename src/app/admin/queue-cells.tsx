import Link from "next/link";
import { contentT } from "@/lib/i18n-content";
import { formatElapsed, waitingBand, type UiLocale } from "@/lib/time-in-status";
import { intakeCheck, reviewTarget } from "./operations";
import { operationsCopy } from "./operations-copy";
import styles from "./operations.module.css";

type Row = Parameters<typeof reviewTarget>[0] & {
  app: { assignedTo: string | null; reference: string };
  ownerName: string | null;
  applicantCount: number;
  documentCount: number;
};

export function Officer({ row, locale }: { row: Row; locale: UiLocale }) {
  const t = operationsCopy(locale);
  return row.app.assignedTo
    ? <bdi>{row.ownerName || t("unnamed")}</bdi>
    : <span className={styles.attention}>{t("noOwner")}</span>;
}

export function Duration({ ms, terminal, locale }: { ms: number | null; terminal: boolean; locale: UiLocale }) {
  const ct = contentT(locale);
  if (ms === null) return <span className={styles.attention}>{operationsCopy(locale)("unknownTime")}</span>;
  const aging = !terminal && waitingBand(Math.floor(ms / 86_400_000)) === "aging";
  return (
    <span className={aging ? styles.attention : "tabular-nums"} title={terminal ? ct("Processing time") : ct("Time in status")}>
      {aging && <span aria-hidden="true" className={styles.flag} />}
      <bdi>{formatElapsed(ms, locale)}</bdi>
    </span>
  );
}

export function NextStep({ row, locale }: { row: Row; locale: UiLocale }) {
  const target = reviewTarget(row);
  const label = contentT(locale)(target.label);
  const gap = intakeCheck(row);
  const t = operationsCopy(locale);
  return (
    <>
      {gap && <span className={`${styles.note} ${styles.attention}`}>{t(gap)}</span>}
      {target.waiting && <span className={styles.note}>{t("waiting")}</span>}
      <Link href={target.href} className={styles.action} prefetch={false}>
        {label}<span className="sr-only"> <bdi>{row.app.reference}</bdi></span>
      </Link>
    </>
  );
}
