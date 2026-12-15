import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { describe, expect, it } from "vitest";
import { lessons, moduleIds, type Locale, type ModuleId } from "../src/app/portal/academy/curriculum";
import { defaultVersions } from "../src/app/portal/academy/lms-model";
import { achievementPath, type AssessmentHistory } from "../src/app/portal/academy/assessment-guide";
import { AcademyWorkspace } from "../src/app/portal/academy/workspace";

const reference = "b5caf517-b30a-4fe5-b4b8-75318485c6e7";
const pass = { reference, date: "2026-01-01T12:30:00Z", score: 7, passed: true };
const fail = { reference: null, date: "2026-02-02T12:30:00Z", score: 6, passed: false };
const sample = "/portal/academy/achievement/sample";
const personal = "/portal/academy/achievement/" + reference;

function render(locale: Locale, completed: ModuleId[] | null, history: AssessmentHistory | null, initialView: "training" | "assessment" = "assessment", unavailable = false) {
  const versions = defaultVersions();
  const workspace = createElement(AcademyWorkspace, {
    locale, initialView, history, initialModule: null, scope: "markup", explicitView: true,
    lms: completed && { curriculum: lessons, versions, state: { versions, completed, review: ["groups"], favourites: [] } },
    lmsUnavailable: unavailable, canCreate: false, canWallet: false, catalogue: null, team: null, signals: null,
    day: "2026-02-03", supplements: null, resources: null, profile: null,
  });
  return renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: {} as AppRouterInstance }, workspace));
}

describe("Academy preparation and private achievement access", () => {
  it.each(["fr", "en", "ar"] as const)("shows only the sample in %s practice, including when sync is unavailable", locale => {
    for (const unavailable of [false, true]) {
      const markup = render(locale, null, [pass], "assessment", unavailable);
      expect(markup).toContain('dir="' + (locale === "ar" ? "rtl" : "ltr") + '"');
      expect(markup).toContain(sample);
      expect(markup).not.toContain(reference);
      expect(markup).not.toContain("academy-begin");
    }
  });

  it.each(["fr", "en", "ar"] as const)("puts real retries first and keeps assessment locked in %s", locale => {
    const markup = render(locale, ["first"], [fail]);
    const pending = markup.split("academy-pending")[1]!.split("academy-review-notes")[0]!;
    expect(pending).not.toContain(lessons[locale].first.title);
    expect(pending.indexOf(lessons[locale].groups.title)).toBeLessThan(pending.indexOf(lessons[locale].documents.title));
    expect(markup).not.toContain("academy-begin");
    expect(markup).toContain(sample);
    expect(markup).not.toContain(personal);
  });

  it("allows preparation after all current modules without inferring a pass", () => {
    const markup = render("fr", [...moduleIds], [fail]);
    expect(markup).toContain("academy-begin");
    expect(markup).toContain("7/8");
    expect(markup).toContain("20 min");
    expect(markup).toContain("3 sur 24 h");
    expect(markup).not.toContain(personal);
    expect(markup.match(/href="\/portal\/academy\/achievement\//g)).toHaveLength(1);
  });

  it("keeps a prior server pass accessible when more modules become required", () => {
    const markup = render("ar", [], [fail, pass]);
    expect(markup).toContain(personal);
    expect(markup.indexOf(personal)).toBeLessThan(markup.indexOf(fail.date));
    expect(markup).not.toContain("academy-begin");
    const overview = render("en", [], [fail, pass], "training");
    expect(overview).toContain("academy-studio.webp");
    expect(overview).toContain(personal);
    expect(render("en", null, [pass], "training")).not.toContain(personal);
  });

  it("does not invent a record from a reference alone or a malformed response", () => {
    expect(achievementPath({ reference, passed: false })).toBeNull();
    expect(achievementPath({ reference: "sample", passed: true })).toBeNull();
    expect(achievementPath({ reference: null, passed: true })).toBeNull();
    expect(render("en", [], null)).toContain("Result history unavailable");
  });
});
