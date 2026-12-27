import { describe, expect, it } from "vitest";
import { vaultStorageFits, vaultStorageLimits } from "@/lib/traveller-hub-policy";

const MiB = 1024 * 1024;
const production = { VERCEL_ENV: "production", VERCEL_TARGET_ENV: "production", DATABASE_SCHEMA: "visa_os" };
const preview = { VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "preview", DATABASE_SCHEMA: "visa_os_preview" };
const usage = { global: MiB, agency: MiB, database: 512 * MiB };

describe("Traveller vault storage admission", () => {
  it("admits an upload on a shared 512 MiB database without increasing file budgets", () => {
    expect(vaultStorageFits(usage, 2 * MiB, production)).toBe(true);
    expect(vaultStorageLimits(production)).toEqual({ global: 100 * MiB, agency: 25 * MiB, database: 768 * MiB });
  });

  it("reserves twice the incoming bytes at the physical database boundary", () => {
    const lastSlot = { ...usage, database: 764 * MiB };
    expect(vaultStorageFits(lastSlot, 2 * MiB, production)).toBe(true);
    expect(vaultStorageFits({ ...lastSlot, database: lastSlot.database + 1 }, 2 * MiB, production)).toBe(false);
    expect(vaultStorageFits({ ...usage, database: 768 * MiB }, 1, production)).toBe(false);
  });

  it("checks the agency and shared vault ceilings independently", () => {
    const agency = { ...usage, global: 30 * MiB, agency: 24 * MiB };
    const shared = { ...usage, global: 99 * MiB };
    for (const current of [agency, shared]) {
      expect(vaultStorageFits(current, MiB, production)).toBe(true);
      expect(vaultStorageFits(current, MiB + 1, production)).toBe(false);
    }
  });

  it("preserves Preview isolation and rejects invalid measurements", () => {
    for (const env of [preview, { ...production, DATABASE_SCHEMA: "visa_os_preview" }, { ...production, VERCEL_TARGET_ENV: "preview" }]) {
      expect(vaultStorageLimits(env)).toEqual({ global: 20 * MiB, agency: 20 * MiB, database: null });
      expect(vaultStorageFits({ ...usage, global: 20 * MiB }, 1, env)).toBe(false);
    }
    for (const bytes of [0, -1, 0.5, NaN, Infinity]) expect(vaultStorageFits(usage, bytes, production)).toBe(false);
    expect(vaultStorageFits({ ...usage, database: NaN }, 1, production)).toBe(false);
  });
});
