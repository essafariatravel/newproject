import { describe, expect, it, vi } from "vitest";
import type { DatePickerProps } from "@/components/date-picker";
import { elements, installPickerHarness, picker } from "./date-picker-harness";

installPickerHarness();

function opened(defaultValue = "2026-10-07", extra: Partial<DatePickerProps> = {}) {
  const calendar = picker({ defaultValue, ...extra });
  calendar.open();
  return calendar;
}

function expectFocusedDay(calendar: ReturnType<typeof picker>, date: string) {
  const days = calendar.nodes().filter(node => node.props.tabIndex === 0 && node.props["data-day"]);
  expect(days).toHaveLength(1);
  const day = days[0]!.props;
  expect(day.disabled).toBe(false);
  expect(day["data-day"]).toBe(Number(date.slice(8)));
  const expected = new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(new Date(date + "T12:00:00"));
  expect(day["aria-label"]).toBe(expected);
}

describe("date picker keyboard and calendar semantics", () => {
  it.each([
    ["2026-01-31", "2026-02-28"],
    ["2024-01-31", "2024-02-29"],
  ])("clamps %s when PageDown enters February", (date, expected) => {
    const calendar = opened(date);
    calendar.key("PageDown");
    expectFocusedDay(calendar, expected);
  });

  it("clamps month movement to the allowed boundary", () => {
    const calendar = opened("2026-01-31", { max: "2026-02-12" });
    calendar.key("PageDown");
    expectFocusedDay(calendar, "2026-02-12");
  });

  it("keeps arrow navigation within date bounds", () => {
    const calendar = opened("2026-10-07", { min: "2026-10-07" });
    calendar.key("ArrowLeft");
    expectFocusedDay(calendar, "2026-10-07");
  });

  it("reverses horizontal movement in Arabic", () => {
    const calendar = opened("2026-10-07", { locale: "ar" });
    calendar.key("ArrowRight");
    expect(calendar.find("tabIndex", 0)["data-day"]).toBe(6);
    calendar.key("ArrowLeft");
    expect(calendar.find("tabIndex", 0)["data-day"]).toBe(7);
  });

  it("moves across the year boundary without losing the day", () => {
    const calendar = opened("2026-12-31");
    calendar.key("PageDown");
    expectFocusedDay(calendar, "2027-01-31");
    calendar.key("PageUp");
    expectFocusedDay(calendar, "2026-12-31");
  });

  it("clamps leap day when returning from year navigation", () => {
    const calendar = opened("2024-02-29");
    calendar.press("Choose month / year");
    calendar.press("Next year");
    calendar.press("Choose year");
    calendar.press("Back to days");
    expectFocusedDay(calendar, "2025-02-28");
  });

  it("returns from an out-of-range year to a valid bounded day grid", () => {
    const calendar = opened("2026-10-31", { max: "2026-10-20" });
    calendar.press("Choose month / year");
    calendar.press("Next year");
    calendar.press("Next year");
    calendar.press("Choose year");
    calendar.press("Back to days");
    expectFocusedDay(calendar, "2026-10-20");
  });

  it.each([["Home", "2026-10-05"], ["End", "2026-10-11"]])("moves %s to the current Monday-based week edge", (key, expected) => {
    const calendar = opened();
    calendar.key(key);
    expectFocusedDay(calendar, expected);
  });

  it("moves browser focus to the new day after an arrow key", () => {
    vi.stubGlobal("document", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const calendar = opened();
    const focus = vi.fn();
    const querySelector = vi.fn(() => ({ focus, dataset: { day: "8" } }));
    (calendar.find("role", "grid").ref as { current: unknown }).current = { querySelector };
    calendar.key("ArrowRight");
    calendar.runEffects();
    expect(querySelector).toHaveBeenCalledWith('[data-day="8"]:not(:disabled)');
    expect(focus).toHaveBeenCalledOnce();
  });

  it("returns focus to the trigger on Escape and selection", () => {
    const calendar = opened();
    const focus = vi.fn();
    (calendar.find("aria-haspopup", "dialog").ref as { current: unknown }).current = { focus };
    calendar.key("Escape");
    expect(calendar.find("aria-haspopup", "dialog")["aria-expanded"]).toBe(false);
    expect(focus).toHaveBeenCalledOnce();
    calendar.open();
    calendar.key("Enter");
    expect(focus).toHaveBeenCalledTimes(2);
    expect(calendar.find("type", "hidden").value).toBe("2026-10-07");
  });

  it("renders seven cells per calendar week and full weekday names", () => {
    const calendar = opened();
    const rows = calendar.nodes().filter(e => e.props.role === "row");
    expect(rows).toHaveLength(6);
    for (const row of rows.slice(1)) {
      expect(elements(row.props.children).filter(e => e.props.role === "gridcell")).toHaveLength(7);
    }
    expect(calendar.find("role", "columnheader")["aria-label"]).toBe("Monday");
  });

  it.each(["months", "years"])("exposes %s as a named group of native buttons", view => {
    const calendar = opened();
    calendar.press("Choose month / year");
    if (view === "years") calendar.press("Choose year");
    const group = calendar.find("role", "group");
    expect(group["aria-label"]).toBe(view === "years" ? "Choose year" : "Choose month");
    expect(elements(group.children).filter(e => e.type === "button")).toHaveLength(12);
    expect(calendar.nodes().some(e => e.props.role === "grid")).toBe(false);
  });

  it("keeps a short allowed interval reachable through both selection panes", () => {
    const calendar = opened("2026-01-31", { min: "2026-02-05", max: "2026-02-12" });
    expectFocusedDay(calendar, "2026-02-05");
    calendar.press("Choose month / year");
    calendar.press("Choose year");
    expect(calendar.find("data-year", 2025).disabled).toBe(true);
    calendar.click("data-year", 2026);
    expect(calendar.find("data-month", 2).disabled).toBe(true);
    calendar.click("data-month", 1);
    expectFocusedDay(calendar, "2026-02-05");
  });

  it("places the tab stop within the selected month's limits", () => {
    const calendar = opened("2026-01-31", { max: "2026-02-12" });
    calendar.press("Choose month / year");
    calendar.click("data-month", 1);
    expectFocusedDay(calendar, "2026-02-12");
    calendar.key(" ");
    expect(calendar.find("type", "hidden").value).toBe("2026-02-12");
  });

  it("keeps day-first entry separate from ISO submission and reports calendar changes", () => {
    const onValueChange = vi.fn();
    const calendar = picker({ displayDayFirst: true, onValueChange, required: true });
    expect(calendar.find("type", "text").value).toBe("07/10/2026");
    calendar.type("01/12/2026");
    expect(calendar.find("type", "hidden").value).toBe("2026-12-01");
    expect(onValueChange).toHaveBeenCalledWith("2026-12-01");
    calendar.open();
    expect(calendar.find("children", "Clear").disabled).toBe(true);
    calendar.key("ArrowUp");
    calendar.key("Enter");
    expect(onValueChange).toHaveBeenLastCalledWith("2026-11-24");
    expect(calendar.find("type", "text").value).toBe("24/11/2026");
  });
});
