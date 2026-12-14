"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Locale } from "./curriculum";
import type { Supplement } from "./content-model";
import { professionalPreview } from "./professional-curriculum";
import { workshops } from "./workshop-cases";
import { newAttempt, record, reviewQueue, type Attempt, type Workshop } from "./workshop-model";
import styles from "./workshops.module.css";

// The dynamic chunk can arrive after the list is already visible.
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
const text = {
  fr: {
    title: "Ateliers métier", intro: "Trois décisions par dossier fictif. Vos réponses restent ici jusqu’au rechargement de la page, sans effet sur votre progression de formation.",
    start: "Commencer", resume: "Reprendre", back: "Tous les ateliers", check: "Vérifier ma décision",
    several: "Plusieurs réponses possibles", next: "Décision suivante", finish: "Voir mon bilan",
    right: "Décision juste", adjust: "Décision à revoir", missed: "À retenir", extra: "À écarter", selected: "Choix juste",
    summary: "Bilan de l’atelier", score: "Décisions justes au dernier essai", review: "À retravailler", lesson: "Revoir la méthode",
    retry: "Reprendre mes erreurs", restart: "Refaire l’atelier", step: "Décision", practice: "Révision ciblée",
  },
  en: {
    title: "Agency workshops", intro: "Three decisions per fictional case. Answers stay here until the page reloads and do not count towards course progress.",
    start: "Start", resume: "Resume", back: "All workshops", check: "Check my decision",
    several: "Select all that apply", next: "Next decision", finish: "View my results",
    right: "Correct decision", adjust: "Review this decision", missed: "Include", extra: "Leave out", selected: "Correct choice",
    summary: "Workshop results", score: "Correct decisions on the latest attempt", review: "Needs practice", lesson: "Review the method",
    retry: "Retry missed decisions", restart: "Repeat workshop", step: "Decision", practice: "Targeted review",
  },
  ar: {
    title: "ورشات مهنية", intro: "ثلاثة قرارات لكل حالة افتراضية. تبقى إجاباتك هنا حتى إعادة تحميل الصفحة ولا تؤثر على تقدمك في التكوين.",
    start: "ابدأ", resume: "تابع", back: "كل الورشات", check: "تحقق من قراري",
    several: "اختر كل الإجابات المناسبة", next: "القرار التالي", finish: "عرض النتيجة",
    right: "قرار صحيح", adjust: "قرار يحتاج إلى مراجعة", missed: "ينبغي اختياره", extra: "ينبغي استبعاده", selected: "اختيار صحيح",
    summary: "نتيجة الورشة", score: "القرارات الصحيحة في آخر محاولة", review: "بحاجة إلى تدريب", lesson: "راجع المنهجية",
    retry: "إعادة القرارات الخاطئة", restart: "إعادة الورشة", step: "القرار", practice: "مراجعة مركزة",
  },
};

type Props = {
  locale: Locale;
  // undefined means the LMS is intentionally disabled. null means no course data available.
  courses: Supplement[] | null | undefined;
  attempts: Record<string, Attempt>;
  onRecord: (id: string, attempt: Attempt) => void;
};

export default function Workshops({ locale, courses, attempts, onRecord }: Props) {
  const c = text[locale];
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [scenario, setScenario] = useState<Workshop | null>(null);
  const [choices, setChoices] = useState<number[]>([]);
  const [checked, setChecked] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const attempt = scenario && (attempts[scenario.id] ?? newAttempt(scenario));
  const index = checked ?? attempt?.queue[0];

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [scenario, index, checked]);

  function open(item: Workshop | null) {
    moveFocus.current = true;
    setScenario(item);
    setChecked(null);
    setChoices([]);
  }

  if (!scenario || !attempt) return (
    <section className={styles.desk} data-workshops="list" aria-busy={!ready}>
      <h2 tabIndex={-1} ref={heading}>{c.title}</h2>
      <p className="academy-muted">{c.intro}</p>
      <div className={styles.rows}>
        {workshops.map(item => {
          const run = attempts[item.id];
          const missed = run ? reviewQueue(run) : [];
          return (
            <button className="academy-row" data-case={item.id} type="button" key={item.id} disabled={!ready} onClick={() => open(item)}>
              <span className="academy-row-copy">
                <strong>{item.title[locale]}</strong>
                <small>{item.description[locale]}</small>
                {run && !run.queue.length && <small>{c.score} <bdi dir="ltr">{run.results.length - missed.length}/{run.results.length}</bdi></small>}
                {missed.length > 0 && <small>{c.review} · {missed.map(i => item.steps[i]!.skill[locale]).join(" · ")}</small>}
              </span>
              <span className="academy-row-action">{!run ? c.start : run.queue.length ? c.resume : c.finish}</span>
            </button>
          );
        })}
      </div>
    </section>
  );

  const review = reviewQueue(attempt);
  const step = index === undefined ? null : scenario.steps[index];
  const result = checked === null ? null : attempt.results[checked];
  const related = result && !result.correct && step?.course
    ? (courses === undefined ? professionalPreview(locale) : courses)?.find(item => item.key === step.course)
    : null;

  return (
    <section className={styles.desk} data-workshops={result ? "feedback" : step ? "decision" : "summary"}>
      <button type="button" className="academy-back" onClick={() => open(null)}>{c.back}</button>
      <h2>{scenario.title[locale]}</h2>
      {step && index !== undefined ? (
        <>
          <h3 tabIndex={-1} ref={result ? undefined : heading}>
            {attempt.results[index] && !result ? c.practice : c.step} <bdi dir="ltr">{index + 1}/{scenario.steps.length}</bdi> · {step.skill[locale]}
          </h3>
          <p>{step.brief[locale]}</p>
          {result ? (
            <>
              <h3 tabIndex={-1} ref={heading} data-correct={result.correct}>{result.correct ? c.right : c.adjust}</h3>
              <ul className={styles.rows}>
                {step.options.map((option, i) => {
                  if (!option.correct && !result.extra.includes(i)) return null;
                  return <li key={i}>
                    <strong>{result.missing.includes(i) ? c.missed : option.correct ? c.selected : c.extra}</strong>
                    <p>{option.text[locale]}</p>
                    <p className={styles.note}>{option.feedback[locale]}</p>
                  </li>;
                })}
              </ul>
              {related && (
                <details className="academy-resource">
                  <summary>{c.lesson} · {related.lesson.title}</summary>
                  <ol>{related.lesson.steps.map((line, i) => <li key={i}>{line}</li>)}</ol>
                </details>
              )}
              <div className="academy-actions">
                <button type="button" className="btn-primary" onClick={() => open(scenario)}>
                  {attempt.queue.length ? c.next : c.finish}
                </button>
              </div>
            </>
          ) : (
            <form className={styles.decision} onSubmit={event => {
              event.preventDefault();
              const updated = record(scenario, attempt, choices);
              if (updated === attempt) return;
              moveFocus.current = true;
              onRecord(scenario.id, updated);
              setChecked(index);
            }}>
              <fieldset>
                <legend>{step.prompt[locale]}{step.multiple && <small>{c.several}</small>}</legend>
                {step.options.map((option, i) => (
                  <label key={i} className="academy-choice" data-selected={choices.includes(i)}>
                    <input
                      type={step.multiple ? "checkbox" : "radio"}
                      name="workshop-decision"
                      checked={choices.includes(i)}
                      onChange={event => setChoices(!step.multiple ? [i] : event.target.checked
                        ? [...choices, i] : choices.filter(value => value !== i))}
                    />
                    <span>{option.text[locale]}</span>
                  </label>
                ))}
              </fieldset>
              <div className="academy-actions"><button type="submit" className="btn-primary" disabled={!choices.length}>{c.check}</button></div>
            </form>
          )}
        </>
      ) : (
        <>
          <h3 ref={heading} tabIndex={-1}>{c.summary}</h3>
          <p>{c.score} <bdi dir="ltr">{scenario.steps.length - review.length}/{scenario.steps.length}</bdi></p>
          <ul className={styles.rows}>
            {scenario.steps.map((item, i) =>
              <li key={i}>
                <strong>{item.skill[locale]}</strong> · {review.includes(i) ? c.review : c.right}
                {review.includes(i) && item.options.map((option, j) =>
                  option.correct && <p key={j} className={styles.note}>{option.feedback[locale]}</p>)}
              </li>
            )}
          </ul>
          <div className="academy-actions">
            <button className="btn-primary" type="button" onClick={() => {
              onRecord(scenario.id, review.length ? { ...attempt, queue: review } : newAttempt(scenario));
              open(scenario);
            }}>{review.length ? c.retry : c.restart}</button>
            <button type="button" className="btn-secondary" onClick={() => open(null)}>{c.back}</button>
          </div>
        </>
      )}
    </section>
  );
}
