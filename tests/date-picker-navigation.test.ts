import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { installPickerHarness, picker } from "./date-picker-harness";

installPickerHarness();

describe("date picker accessible navigation", () => {
  it("returns from the year pane to days when the announced back control is activated", () => {
    const calendar = picker();
    calendar.open();
    calendar.press("Choose month / year");
    calendar.press("Choose year");
    calendar.press("Back to days");
    expect(calendar.find("role", "grid")).toBeDefined();
    expect(calendar.find("tabIndex", 0)["data-day"]).toBe(7);
  });

  it.each([
    ["fr", "Choisir le mois et l’année", "Choisir le mois", "Choisir l’année", "Revenir aux jours"],
    ["ar", "اختيار الشهر والسنة", "اختيار الشهر", "اختيار السنة", "العودة إلى الأيام"],
  ] as const)("labels every date navigation pane in %s", (locale, monthYear, month, year, back) => {
    const calendar = picker({ locale });
    calendar.open();
    const days = renderToStaticMarkup(calendar.tree());
    expect(days).toContain(`aria-label="${monthYear}"`);
    calendar.press(monthYear);
    const months = renderToStaticMarkup(calendar.tree());
    expect(months).toContain(`aria-label="${month}"`);
    expect(months).toContain(`aria-label="${year}"`);
    calendar.press(year);
    const years = renderToStaticMarkup(calendar.tree());
    expect(years).toContain(`aria-label="${year}"`);
    expect(years).toContain(`aria-label="${back}"`);
    calendar.press(back);
    expect(calendar.find("role", "grid")).toBeDefined();
  });
});
