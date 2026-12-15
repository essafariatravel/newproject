"use client";
import { useEffect, useRef, useState } from "react";
import { academyBegin, academySubmit, academySaveAssessmentDraft } from "@/app/actions/academy";
import { moduleIds } from "./curriculum";
import {
  AchievementLink, AssessmentGuide, AssessmentRecords, ReviewNotes,
  type AssessmentHistory, type Preparation,
} from "./assessment-guide";

type Challenge = {
  id: string;
  expiresAt: string;
  questions: { prompt: string; choices: string[] }[];
  draftAnswers: (number | null)[];
  draftRevision: number;
};
type Result = { score: number; total: number; passed: boolean; reference: string | null };

const labels = {
  fr: {
    title: "Évaluation finale", begin: "Commencer ou reprendre", retry: "Nouvelle tentative", submit: "Envoyer mes réponses",
    resume: "Une tentative encore valide dans cette langue reprend avec vos réponses enregistrées. Sinon, une nouvelle tentative démarre.",
    question: "Question", answered: "Réponses", missing: "Sans réponse", previous: "Précédente", next: "Suivante",
    check: "Relire mes réponses", review: "Relecture avant envoi", edit: "Modifier", complete: "Répondre",
    time: "Temps restant", expired: "Le délai est écoulé. Cette tentative ne peut plus être envoyée.", back: "Revenir à la préparation",
    pass: "Évaluation réussie", fail: "Seuil non atteint", advice: "Il faut 7 bonnes réponses sur 8. Revoyez les situations métier avant votre prochaine tentative.",
    saved: "Réponses synchronisées", save: "Réessayer l’enregistrement", busy: "Enregistrement en cours…", opening: "Ouverture de l’évaluation…",
    syncError: "Réponses non synchronisées. Réessayez avant d’envoyer.", error: "Évaluation indisponible. Vérifiez vos modules et la limite de trois tentatives sur 24 h, puis actualisez la page.",
    changed: "Vos 8 modules doivent rester validés pour envoyer vos réponses. Le temps continue de s’écouler.",
  },
  en: {
    title: "Final assessment", begin: "Start or resume", retry: "New attempt", submit: "Submit answers",
    resume: "If you have a valid attempt in this language, you’ll resume with your saved answers. Otherwise a new attempt will start.",
    question: "Question", answered: "Answered", missing: "Unanswered", previous: "Previous", next: "Next",
    check: "Review answers", review: "Review before submitting", edit: "Change", complete: "Answer",
    time: "Time remaining", expired: "Time is up. This attempt can no longer be submitted.", back: "Back to preparation",
    pass: "Assessment passed", fail: "Below pass mark", advice: "You need 7 correct answers out of 8. Review the work scenarios before trying again.",
    saved: "Answers synced", save: "Retry saving", busy: "Saving…", opening: "Opening assessment…",
    syncError: "Answers not synced. Retry before submitting.", error: "Assessment unavailable. Check your modules and the limit of three attempts per 24 hours, then refresh.",
    changed: "All 8 modules must remain complete to submit your answers. The timer is still running.",
  },
  ar: {
    title: "التقييم النهائي", begin: "ابدأ أو استأنف", retry: "محاولة جديدة", submit: "أرسل الإجابات",
    resume: "إذا كانت لديك محاولة سارية بهذه اللغة، فستستأنفها بإجاباتك المحفوظة. وإلا فستبدأ محاولة جديدة.",
    question: "السؤال", answered: "الإجابات", missing: "دون إجابة", previous: "السابق", next: "التالي",
    check: "راجع إجاباتك", review: "المراجعة قبل الإرسال", edit: "تعديل", complete: "أجب",
    time: "الوقت المتبقي", expired: "انتهى الوقت. لم يعد إرسال هذه المحاولة ممكنًا.", back: "العودة إلى التحضير",
    pass: "نجحت في التقييم", fail: "لم تبلغ درجة النجاح", advice: "تحتاج إلى 7 إجابات صحيحة من أصل 8. راجع المواقف المهنية قبل المحاولة التالية.",
    saved: "تمت مزامنة الإجابات", save: "أعد محاولة الحفظ", busy: "جارٍ الحفظ…", opening: "جارٍ فتح التقييم…",
    syncError: "لم تتم مزامنة الإجابات. أعد محاولة الحفظ قبل الإرسال.", error: "التقييم غير متاح. تحقق من وحداتك ومن حدّ ثلاث محاولات خلال 24 ساعة، ثم حدّث الصفحة.",
    changed: "يجب أن تظل الوحدات الثماني مكتملة لإرسال إجاباتك. يستمر العد التنازلي.",
  },
};

type Props = Preparation & { history: AssessmentHistory | null; visible: boolean };
export function Assessment({ history, visible, ...prep }: Props) {
  const { locale, bank, due, completed } = prep;
  const c = labels[locale];
  const eligible = moduleIds.every(id => completed.includes(id));
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [draftRevision, setDraftRevision] = useState(0);
  const [draftError, setDraftError] = useState(false);
  const [now, setNow] = useState(0);
  const [index, setIndex] = useState(0);
  const focusTarget = useRef<HTMLElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [challenge]);
  useEffect(() => {
    if (!moveFocus.current || !visible) return;
    moveFocus.current = false;
    focusTarget.current?.focus();
  }, [index, challenge, result, visible]);

  const remaining = challenge ? Math.max(0, Math.ceil((Date.parse(challenge.expiresAt) - now) / 1000)) : 0;
  const answered = answers.filter(a => a !== null).length;
  const question = challenge?.questions[index];
  const locked = !eligible || remaining === 0;

  function goTo(i: number) {
    if (i === index) return focusTarget.current?.focus();
    moveFocus.current = true;
    setIndex(i);
  }

  async function begin() {
    if (busy || !eligible) return;
    setBusy(true);
    setError(false);
    try {
      const r = await academyBegin(locale);
      if (!r.ok) return setError(true);
      const draft = r.challenge.draftAnswers;
      const next = draft.findIndex(v => v === null);
      moveFocus.current = true;
      setNow(Date.now());
      setChallenge(r.challenge);
      setAnswers(draft);
      setDraftRevision(r.challenge.draftRevision);
      setDraftError(false);
      setIndex(next < 0 ? draft.length : next);
      setResult(null);
    } catch { setError(true); } finally { setBusy(false); }
  }

  async function saveDraft(next: (number | null)[]) {
    if (!challenge || busy || locked) return;
    setAnswers(next);
    setBusy(true);
    setDraftError(false);
    setError(false);
    try {
      const r = await academySaveAssessmentDraft(challenge.id, draftRevision, next);
      if (r.ok) setDraftRevision(r.revision);
      else setDraftError(true);
    } catch { setDraftError(true); } finally { setBusy(false); }
  }

  async function submit() {
    if (!challenge || busy || locked || draftError || question || answered !== challenge.questions.length) return;
    setBusy(true);
    setError(false);
    try {
      const r = await academySubmit(challenge.id, answers, draftRevision);
      if (!r.ok) return setError(true);
      moveFocus.current = true;
      setResult(r.result);
      setChallenge(null);
      setAnswers([]);
    } catch { setError(true); } finally { setBusy(false); }
  }

  // The workspace keeps this component mounted as learners consult other tabs.
  if (!visible) return null;
  const records = !challenge && (
    <AssessmentRecords locale={locale} history={result?.reference && history ? history.filter(r => r.reference !== result.reference) : history} />
  );
  if (!challenge) return (
    <section className="academy-lesson academy-assessment" ref={focusTarget} tabIndex={-1} aria-label={c.title}>
      {result && (
        <section className="academy-result" data-passed={result.passed} role="status">
          <div>
            <h2>{result.passed ? c.pass : c.fail} · <bdi dir="ltr">{result.score}/{result.total}</bdi></h2>
            {!result.passed && <p>{c.advice}</p>}
          </div>
          <AchievementLink result={result} locale={locale} primary />
        </section>
      )}
      <AssessmentGuide {...prep}>{!eligible && records}</AssessmentGuide>
      {eligible && (
        <div className="academy-begin">
          <button type="button" className={result?.passed ? "btn-secondary" : "btn-primary"} disabled={busy} onClick={() => void begin()}>
            {result ? c.retry : c.begin}
          </button>
          <p className="academy-muted">{c.resume}</p>
        </div>
      )}
      {busy && <p role="status">{c.opening}</p>}
      {error && <p role="alert">{c.error}</p>}
      <ReviewNotes locale={locale} bank={bank} due={due} />
      {eligible && records}
    </section>
  );

  return (
    <section className="academy-lesson academy-assessment">
      <div className="academy-assessment-heading">
        <h2>{c.title}</h2>
        <span>{c.time} <bdi dir="ltr" role="timer">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</bdi></span>
      </div>
      {locked ? (
        <div className="academy-feedback">
          <p role="alert">{remaining === 0 ? c.expired : c.changed}</p>
          <button type="button" className="academy-link" onClick={() => { moveFocus.current = true; setChallenge(null); setAnswers([]); setError(false); }}>{c.back}</button>
        </div>
      ) : (
        <>
          <progress max={answers.length} value={answered} aria-label={c.answered} />
          <div className="academy-assessment-heading">
            <h3 ref={element => { focusTarget.current = element; }} tabIndex={-1}>
              {question ? <>{c.question} <bdi dir="ltr">{index + 1}/{answers.length}</bdi></> : c.review}
            </h3>
            <span className="academy-muted">{c.answered} <bdi dir="ltr">{answered}/{answers.length}</bdi></span>
          </div>
          {question ? (
            <fieldset key={index} className="academy-test-question">
              <legend>{question.prompt}</legend>
              {question.choices.map((choice, j) => (
                <label key={j} className="academy-choice" data-selected={answers[index] === j}>
                  <input type="radio" name={"assessment-" + index} checked={answers[index] === j}
                    aria-disabled={busy}
                    onChange={() => void saveDraft(answers.map((v, k) => k === index ? j : v))} />
                  <span>{choice}</span>
                </label>
              ))}
            </fieldset>
          ) : (
            <ol className="academy-answer-review">
              {challenge.questions.map((item, i) => {
                const selected = answers[i];
                return (
                  <li key={i}>
                    <button type="button" className="academy-row" onClick={() => goTo(i)}>
                      <bdi>{i + 1}.</bdi>
                      <span className="academy-row-copy">
                        <strong>{item.prompt}</strong>
                        <small>{selected == null ? c.missing : item.choices[selected]}</small>
                      </span>
                      <span className="academy-answer-action">{selected == null ? c.complete : c.edit}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {draftError && (
            <div role="alert" className="academy-feedback">
              <p>{c.syncError}</p>
              <button className="academy-link" type="button" disabled={busy} onClick={() => void saveDraft(answers)}>{c.save}</button>
            </div>
          )}
          {error && <p role="alert">{c.error}</p>}
          {(error || draftError) && <button className="btn-secondary" type="button" disabled={busy} onClick={() => void begin()}>{c.begin}</button>}
          <div className="academy-actions">
            <button type="button" className="btn-secondary" disabled={index === 0} onClick={() => goTo(index - 1)}>{c.previous}</button>
            {question ? (
              <button className="btn-primary" type="button" onClick={() => goTo(answered === answers.length ? answers.length : index + 1)}>
                {answered === answers.length || index === answers.length - 1 ? c.check : c.next}
              </button>
            ) : (
              <button type="button" className="btn-primary" disabled={busy || draftError || answered !== answers.length} onClick={() => void submit()}>
                {c.submit}
              </button>
            )}
          </div>
          <p role="status" className="academy-muted academy-sync-status">
            {busy ? c.busy : draftRevision > 0 && !draftError && !error ? c.saved : null}
          </p>
          {question && (
            <nav className="academy-question-nav" aria-label={c.check}>
              {answers.map((v, i) => (
                <button type="button" key={i} aria-current={i === index ? "step" : undefined}
                  aria-label={c.question + " " + (i + 1) + " · " + (v !== null ? c.answered : c.missing)}
                  onClick={() => goTo(i)}>
                  <bdi>{i + 1}</bdi>
                  {v !== null && <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="2"><path d="m2 8 4 4 8-8" /></svg>}
                </button>
              ))}
            </nav>
          )}
          <ReviewNotes locale={locale} bank={bank} due={due} />
        </>
      )}
    </section>
  );
}
