import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  addDays, addMonths, clampDay, displayDate, draftDate, formatCivilDate, intervalIssue, nextInterval,
} from "@/app/portal/civil-calendar";
import { minimumExpiry } from "@/lib/traveller-hub-policy";

describe("Agency civil dates", () => {
  it("normalises pasted, phone and Arabic input without parsing incomplete text as a real date", () => {
    expect(draftDate("٢٩٠٢٢٠٢٨")).toBe("2028-02-29");
    expect(draftDate("۲۹/۰۲/۲۰۲۸")).toBe("2028-02-29");
    expect(displayDate(draftDate("2028-02-29"))).toBe("29/02/2028");
    expect(draftDate("29/02/2")).toBe("29/02/2");
    expect(formatCivilDate("2026-02-29", "fr")).toBe("—");
    expect(formatCivilDate("2031-05-22", "fr")).toBe("22 mai 2031");
    expect(formatCivilDate("2031-05-22", "en")).toBe("22 May 2031");
    expect(formatCivilDate("2031-05-22", "ar")).toMatch(/\p{Script=Arabic}/u);
  });
  it("preserves civil days across DST, short months and a leap year", () => {
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2028-02-29", 12)).toBe("2029-02-28");
    expect(clampDay("2028-01-31", minimumExpiry("2027-07-31")!, "2100-12-31")).toBe("2028-02-29");
  });
  it("keeps pending and invalid ranges separate from a deliberately cleared range", () => {
    const validate = (from: string, to: string) => intervalIssue({from,to},"2026-01-01","2028-12-31");
    expect(validate("","")).toBeNull();
    expect(validate("2028-02-20","")).toBe("incomplete");
    expect(validate("","2028-02-27")).toBe("invalid");
    expect(validate("2028-02-20","2028-02-30")).toBe("invalid");
    expect(validate("2025-12-31","2026-01-01")).toBe("invalid");
    expect(validate("2028-01-01","2029-01-01")).toBe("invalid");
    expect(validate("2028-02-20","2028-02-19")).toBe("reversed");
    expect(validate("2028-02-29","2028-02-29")).toBeNull();
    const start = nextInterval({from:"",to:""},"2028-02-20");
    expect(nextInterval(start,"2028-02-19")).toEqual({from:"2028-02-19",to:"2028-02-20"});
  });
  it("passes the same inclusive financial filter to the PDF form and keeps today's UTC upper bound", () => {
    const wallet = readFileSync("src/app/portal/wallet/page.tsx","utf8");
    expect(wallet).toContain('from={pdfFrom} to={pdfTo} todayValue={today} max={today} fromName="from" toName="to"');
    const form = readFileSync("src/components/wallet-statement-form.tsx","utf8");
    expect(form).toContain('data.get("from")');
    expect(form).toContain('data.get("to")');
    expect(form).toContain('if (from > to)');
    expect(form).toContain('file.slice(0, 5).text()');
  });
});
