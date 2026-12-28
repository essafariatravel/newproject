import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PushTestButton } from "@/components/push-settings";

function button(locale: "fr" | "en" | "ar", deviceCount: number, busy = false) {
  const onTest = vi.fn();
  const markup = renderToStaticMarkup(createElement(PushTestButton, { locale, deviceCount, busy, onTest }));
  expect(onTest).not.toHaveBeenCalled();
  return markup;
}

describe("account push test destination", () => {
  it.each([0, -1, 0.5, NaN])("offers no action for %s registered devices", count => {
    expect(button("fr", count)).toBe("");
  });
  it.each([
    ["fr", "mon appareil inscrit", "tous mes appareils inscrits"],
    ["en", "my registered device", "all my registered devices"],
    ["ar", "جهازي المسجّل", "جميع أجهزتي المسجّلة"],
  ] as const)("labels one or all existing devices in %s", (locale, one, all) => {
    expect(button(locale, 1)).toContain(one);
    expect(button(locale, 2)).toContain(all);
  });
  it("cannot submit a form or be triggered again while busy", () => {
    expect(button("fr", 1)).toContain('type="button"');
    expect(button("fr", 1)).not.toContain("disabled");
    expect(button("fr", 1, true)).toContain("disabled");
  });
});
