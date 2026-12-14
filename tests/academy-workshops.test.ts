import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Workshops from "../src/app/portal/academy/workshops";
import { parseAcademyView, sectionFor } from "../src/app/portal/academy/experience-model";
import { professionalPreview } from "../src/app/portal/academy/professional-curriculum";
import { workshops } from "../src/app/portal/academy/workshop-cases";
import { assess, newAttempt, record, reviewQueue } from "../src/app/portal/academy/workshop-model";

// Markup only. Next's PostCSS plugins run during the app build, outside Vitest.
vi.mock("../src/app/portal/academy/workshops.module.css", () => ({ default: {} }));

describe("Academy professional workshops", () => {
  it("keeps the new view under Practice with a closed list of deep links", () => {
    expect(parseAcademyView("workshops")).toBe("workshops");
    expect(sectionFor("workshops")).toBe("practice");
    expect(parseAcademyView(["workshops"])).toBe("training");
    expect(parseAcademyView("workshops/other")).toBe("training");
  });

  it("provides localized, answer-specific coaching and references real course keys", () => {
    expect(workshops.map(({ id }) => id)).toEqual(["gds", "tour", "campaign"]);
    for (const locale of ["fr", "en", "ar"] as const) {
      const courses = professionalPreview(locale);
      for (const scenario of workshops) {
        expect(scenario.steps).toHaveLength(3);
        for (const step of scenario.steps) {
          if (step.course) expect(courses.some(course => course.key === step.course)).toBe(true);
          const expected = step.options.filter(opt => opt.correct).length;
          expect(expected).toBe(step.multiple ? 2 : 1);
          expect(new Set(step.options.map(opt => opt.feedback[locale])).size).toBe(step.options.length);
          expect(new Set(step.options.map(opt => opt.text[locale])).size).toBe(step.options.length);
          for (const item of [scenario.title, scenario.description, step.skill, step.brief, step.prompt,
            ...step.options.flatMap(o => [o.text, o.feedback])]) {
            expect(item[locale]).toMatch(locale === "ar" ? /\p{Script=Arabic}/u : /[a-z]/i);
          }
        }
      }
    }
  });

  it("isolates missing and unnecessary checks and rejects invalid selections", () => {
    const step = workshops[0]!.steps[0]!;
    expect(assess(step, [0, 1])).toEqual({ missing: [2], extra: [1], correct: false });
    expect(assess(step, [2, 0])).toEqual({ missing: [], extra: [], correct: true });
    for (const invalid of [[], [0, 0], [0, 2, 9], [-1], [1.2]]) expect(assess(step, invalid)).toBeNull();
    expect(assess(workshops[0]!.steps[1]!, [0, 1])).toBeNull();
  });

  it("retains successful decisions and revisits only observed gaps in scenario order", () => {
    const scenario = workshops[0]!;
    const initial = newAttempt(scenario);
    expect(reviewQueue(initial)).toEqual([]);
    expect(record(scenario, initial, [])).toBe(initial);
    const first = record(scenario, initial, [1]);
    const second = record(scenario, first, [1]);
    const done = record(scenario, second, [0]);
    expect(initial.queue).toEqual([0, 1, 2]);
    expect(done.queue).toEqual([]);
    expect(reviewQueue(done)).toEqual([0, 2]);
    expect(record(scenario, done, [2])).toBe(done);
    const retry = { ...done, queue: reviewQueue(done) };
    const fixed = record(scenario, record(scenario, retry, [0, 2]), [2]);
    expect(fixed.queue).toEqual([]);
    expect(reviewQueue(fixed)).toEqual([]);
    expect(fixed.results[1]).toEqual(done.results[1]);
    expect(reviewQueue(done)).toEqual([0, 2]);
  });

  it.each(["fr", "en", "ar"] as const)("renders actual gaps on return in %s without exposing other feedback", locale => {
    const example = workshops[0]!;
    const failed = record(example, newAttempt(example), [1]);
    const render = (attempts: Record<string, typeof failed>) => renderToStaticMarkup(createElement(Workshops, {
      locale, courses: null, attempts, onRecord: () => undefined,
    }));
    expect(render({})).not.toContain(example.steps[0]!.skill[locale]);
    const html = render({ [example.id]: failed });
    expect(html).toContain(example.steps[0]!.skill[locale]);
    expect(html).not.toContain(example.steps[1]!.skill[locale]);
    expect(html).not.toContain(example.steps[0]!.options[0]!.feedback[locale]);
    expect(html.match(/data-case=/g)).toHaveLength(3);
    // Server markup must not offer a Start button before the event handlers exist.
    expect(html.match(/<button[^>]+data-case=[^>]+disabled/g)).toHaveLength(3);
  });

  it("can complete all scenarios without external catalogue or LMS data", () => {
    for (const scenario of workshops) {
      let attempt = newAttempt(scenario);
      for (const step of scenario.steps) {
        const selection = step.options.flatMap((opt, i) => opt.correct ? [i] : []);
        attempt = record(scenario, attempt, selection);
      }
      expect(attempt.queue).toHaveLength(0);
      expect(attempt.results.filter(Boolean)).toHaveLength(scenario.steps.length);
      expect(reviewQueue(attempt)).toHaveLength(0);
    }
  });
});
