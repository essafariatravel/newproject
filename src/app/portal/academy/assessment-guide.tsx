import Link from "next/link";
import type { ReactNode } from "react";
import { moduleIds, type Locale, type ModuleId } from "./curriculum";
import type { Curriculum } from "./lms-model";

export type AssessmentHistory = { reference: string | null; score: number; passed: boolean; date: string }[];
type RecordStatus = Pick<AssessmentHistory[number], "reference" | "passed">;
export type Preparation = {
  locale: Locale;
  bank: Curriculum[Locale];
  completed: readonly ModuleId[];
  retry: readonly ModuleId[];
  due: readonly ModuleId[];
  onOpen: (id: ModuleId) => void;
};

const copy = {
  fr: {
    required: "Modules à terminer", retry: "Reprendre l’exercice", start: "Ouvrir le module",
    review: "Réviser les situations métier", due: "Révision prévue", reviewNote: "Relisez les étapes de chaque module sans modifier votre progression.",
    title: "Évaluation finale", scope: "Validez les 8 modules de base sur votre compte. Les ateliers et les formations métier sont facultatifs.",
    ready: "Vos 8 modules de base sont validés.", conditions: "8 situations métier à livre ouvert", pass: "Seuil de réussite",
    duration: "Durée", attempts: "Tentatives", perDay: "3 sur 24 h",
    note: "La réussite donne accès à une attestation interne ESSAFARIA. Elle ne vaut ni diplôme ni accréditation consulaire.",
    history: "Résultats et attestations", previous: "Autres résultats récents", passed: "Évaluation réussie", failed: "Seuil non atteint",
    record: "Voir mon attestation", unavailable: "Historique indisponible. Actualisez la page pour le consulter.",
  },
  en: {
    required: "Modules to complete", retry: "Retry exercise", start: "Open module",
    review: "Review work scenarios", due: "Review due", reviewNote: "Read through each module’s steps without changing your progress.",
    title: "Final assessment", scope: "Complete all 8 core modules on your account. Workshops and professional courses are optional.",
    ready: "You’ve completed all 8 core modules.", conditions: "8 open-book work scenarios", pass: "Pass mark",
    duration: "Time limit", attempts: "Attempts", perDay: "3 per 24 h",
    note: "Passing earns an internal ESSAFARIA achievement record. It does not confer a diploma or consular accreditation.",
    history: "Results and achievement records", previous: "Other recent results", passed: "Assessment passed", failed: "Below pass mark",
    record: "View my achievement record", unavailable: "Result history unavailable. Refresh the page to try again.",
  },
  ar: {
    required: "الوحدات المتبقية", retry: "أعد التمرين", start: "افتح الوحدة",
    review: "راجع المواقف المهنية", due: "حان موعد المراجعة", reviewNote: "راجع خطوات كل وحدة دون تغيير تقدمك.",
    title: "التقييم النهائي", scope: "أكمل الوحدات الأساسية الثماني في حسابك. الورشات والدورات المهنية اختيارية.",
    ready: "أكملت الوحدات الأساسية الثماني.", conditions: "8 مواقف مهنية مع السماح بالرجوع إلى المراجع", pass: "درجة النجاح",
    duration: "المدة", attempts: "المحاولات", perDay: "3 خلال 24 ساعة",
    note: "عند النجاح تحصل على إثبات نجاح داخلي من ESSAFARIA، ولا يُعدّ شهادة دراسية أو اعتمادًا قنصليًا.",
    history: "النتائج وإثباتات النجاح", previous: "نتائج حديثة أخرى", passed: "نجحت في التقييم", failed: "لم تبلغ درجة النجاح",
    record: "عرض إثبات نجاحي", unavailable: "سجل النتائج غير متاح. حدّث الصفحة للمحاولة مجددًا.",
  },
} as const;

// Links are only for a successful server result. The destination checks ownership again.
export function achievementPath(result: RecordStatus) {
  return result.passed && result.reference && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(result.reference)
    ? "/portal/academy/achievement/" + result.reference
    : null;
}

export function AchievementLink({ locale, result, primary = false }: { locale: Locale; result: RecordStatus; primary?: boolean }) {
  const href = achievementPath(result);
  if (!href) return null;
  return <Link href={href} prefetch={false} className={primary ? "btn-primary" : "academy-link"}>{copy[locale].record}</Link>;
}

export function SampleAchievementLink({ locale }: { locale: Locale }) {
  const label = {
    fr: "Voir un modèle d’attestation",
    en: "View a sample achievement record",
    ar: "عرض نموذج إثبات النجاح",
  }[locale];
  return <Link href="/portal/academy/achievement/sample" className="academy-link" prefetch={false}>{label}</Link>;
}

export function AssessmentRecords({ locale, history }: { locale: Locale; history: AssessmentHistory | null }) {
  const c = copy[locale];
  if (history === null) return <p className="academy-muted" role="status">{c.unavailable}</p>;
  const first = history.find(achievementPath) ?? history[0];
  if (!first) return null;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Algiers" });
  const row = (r: AssessmentHistory[number]) => (
    <div key={r.date} className="academy-record-row">
      <div>
        <strong>{r.passed ? c.passed : c.failed} · <bdi dir="ltr">{r.score}/8</bdi></strong>
        <time className="academy-muted" dateTime={r.date}><bdi>{date.format(new Date(r.date))}</bdi></time>
      </div>
      <AchievementLink result={r} locale={locale} />
    </div>
  );
  return (
    <section className="academy-records">
      <h3>{c.history}</h3>
      {row(first)}
      {history.length > 1 && (
        <details className="academy-resource">
          <summary>{c.previous} · <bdi>{history.length - 1}</bdi></summary>
          {history.filter(r => r !== first).map(row)}
        </details>
      )}
    </section>
  );
}

export function AssessmentGuide({ locale, completed, retry, bank, onOpen, children }: Preparation & { children?: ReactNode }) {
  const c = copy[locale];
  const pending = moduleIds.filter(id => !completed.includes(id))
    .sort((a, b) => Number(retry.includes(b)) - Number(retry.includes(a)));
  return (
    <>
      <h2>{c.title}</h2>
      <p>{c.conditions}</p>
      <dl className="academy-assessment-rules">
        <div><dt>{c.pass}</dt><dd><bdi dir="ltr">7/8</bdi></dd></div>
        <div><dt>{c.duration}</dt><dd>{locale === "ar" ? "20 دقيقة" : "20 min"}</dd></div>
        <div><dt>{c.attempts}</dt><dd>{c.perDay}</dd></div>
      </dl>
      <p className="academy-muted">{c.note}</p>
      <SampleAchievementLink locale={locale} />
      {children}
      {pending.length === 0 ? <p className="academy-ready">{c.ready}</p> : (
        <section>
          <h3>{c.required} · <bdi dir="ltr">{pending.length}/{moduleIds.length}</bdi></h3>
          <p className="academy-muted">{c.scope}</p>
          <div className="academy-pending">
            {pending.map(id => (
              <button type="button" key={id} className="academy-row" onClick={() => onOpen(id)}>
                <span className="academy-row-copy">
                  <strong>{bank[id].title}</strong>
                  <small>{retry.includes(id) ? c.retry : c.start}</small>
                </span>
                <svg aria-hidden="true" className="academy-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export function ReviewNotes({ locale, bank, due }: Pick<Preparation, "locale" | "bank" | "due">) {
  const c = copy[locale];
  const ordered = [...moduleIds].sort((a, b) => Number(due.includes(b)) - Number(due.includes(a)));
  return (
    <details className="academy-resource academy-review-notes">
      <summary>{c.review}</summary>
      <p className="academy-muted">{c.reviewNote}</p>
      {ordered.map(id => (
        <details className="academy-resource" key={id}>
          <summary>{bank[id].title}{due.includes(id) && <span className="academy-muted"> · {c.due}</span>}</summary>
          <ol>{bank[id].steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
        </details>
      ))}
    </details>
  );
}
