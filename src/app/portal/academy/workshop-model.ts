import type { Locale } from "./curriculum";

export type Translation = Record<Locale, string>;
export type WorkshopStep = {
  skill: Translation;
  course?: string;
  brief: Translation;
  prompt: Translation;
  multiple?: boolean;
  options: readonly { text: Translation; feedback: Translation; correct: boolean }[];
};
export type Workshop = {
  id: string;
  title: Translation;
  description: Translation;
  steps: readonly WorkshopStep[];
};
type Result = { missing: number[]; extra: number[]; correct: boolean };
export type Attempt = {
  queue: number[];
  results: (Result | null)[];
};

export function assess(step: WorkshopStep, selected: readonly number[]): Result | null {
  const choices = new Set(selected);
  if (!choices.size || choices.size !== selected.length || (!step.multiple && choices.size > 1)
    || selected.some(i => !Number.isInteger(i) || !step.options[i])) return null;
  const missing = step.options.flatMap((o, i) => o.correct && !choices.has(i) ? [i] : []);
  const extra = selected.filter(i => !step.options[i]!.correct);
  return { missing, extra, correct: missing.length + extra.length === 0 };
}

export function newAttempt(scenario: Workshop): Attempt {
  return { queue: scenario.steps.map((_, i) => i), results: scenario.steps.map(() => null) };
}

export function record(scenario: Workshop, attempt: Attempt, selected: readonly number[]): Attempt {
  const [index, ...queue] = attempt.queue;
  if (index === undefined) return attempt;
  const result = assess(scenario.steps[index]!, selected);
  if (!result) return attempt;
  return { queue, results: attempt.results.map((previous, i) => i === index ? result : previous) };
}

export function reviewQueue(attempt: Attempt) {
  return attempt.results.flatMap((result, i) => result && !result.correct ? [i] : []);
}
