import { describe, expect, it } from "vitest";
import { acceptsSameOriginForm } from "@/lib/versioned-form";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

function routeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...routeFiles(full));
    else if (entry === "route.ts") out.push(full);
  }
  return out;
}

describe("mutating API request boundaries", () => {
  it("matches the browser origin to the actual Host, including port, without trusting forwarded overrides", () => {
    const local = "127.0.0.1:3474";
    const form = (origin?: string) => new Request("http://localhost:3474/api/agency/travellers", {
      method: "POST",
      headers: { host: local, "x-forwarded-host": "external.example", ...(origin ? { origin } : {}) },
    });
    expect(acceptsSameOriginForm(form("http://" + local))).toBe(true);
    for (const origin of [undefined, "null", "https://" + local, "http://127.0.0.1:3475", "http://external.example", "http://localhost:3474"]) {
      expect(acceptsSameOriginForm(form(origin))).toBe(false);
    }
  });
  it("declares an explicit Origin policy on every mutating API route", () => {
    const root = path.join(process.cwd(), "src", "app", "api");
    const failures: string[] = [];
    for (const file of routeFiles(root)) {
      const source = readFileSync(file, "utf8");
      const mutates = /export\s+(?:async\s+)?function\s+(POST|PUT|PATCH|DELETE)\b/.test(source);
      if (!mutates) continue;
      // The retired Preview bootstrap route is a permanent 404 and performs no mutation.
      const retiredHard404 = source.includes("Retired credential bootstrap") &&
        source.includes("return notFound()") && source.includes("status: 404");
      if (retiredHard404) continue;
      // Both contracts use the same strict guard before parsing or mutation.
      if (source.includes('from "@/lib/versioned-form"') &&
          /if \(!acceptsSameOriginForm\(request\)\) return/.test(source)) continue;
      // Partner endpoints perform the same check in their shared parser.
      if (source.includes('from "@/lib/partner-form-transport"') &&
          /const form = await partnerForm\(request, [^)]+\);\s*if \(form instanceof Response\) return form;/.test(source)) {
        const transport = readFileSync(path.join(process.cwd(), "src/lib/partner-form-transport.ts"), "utf8");
        expect(transport).toMatch(/async function partnerForm\([^)]*\): Promise<FormData \| Response>\s*\{\s*if \(!acceptsSameOriginForm\(request\)\) return partnerEmpty\(403\)/);
        continue;
      }
      if (!/headers\.get\(["']origin["']\)/.test(source)) {
        failures.push(path.relative(process.cwd(), file));
      }
    }
    expect(failures, `Mutating API routes without explicit Origin policy: ${failures.join(", ")}`).toEqual([]);
  });
});
