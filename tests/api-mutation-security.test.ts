import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { partnerForm } from "@/lib/partner-form-transport";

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
  it("rejects missing and foreign origins before consuming any partner form", async () => {
    for (const operation of ["verify", "create-code", "preference"] as const) {
      for (const origin of [null, "https://other.example.test"]) {
        const request = new Request("https://portal.example.test/api", {
          method: "POST",
          body: new URLSearchParams(),
          headers: origin ? { origin } : {},
        });
        const result = await partnerForm(request, operation);
        expect(result).toBeInstanceOf(Response);
        expect((result as Response).status).toBe(403);
        expect(request.bodyUsed).toBe(false);
      }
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
      // partnerForm enforces the same policy. Both handlers must return the
      // rejection immediately, before entering the authenticated operation.
      if (source.includes('from "@/lib/partner-form-transport"') &&
          /const form = await partnerForm\(request, (?:operation|"verify")\);\s*if \(form instanceof Response\) return form;\s*return withObservabilityContext\(/.test(source)) continue;
      if (!/headers\.get\(["']origin["']\)/.test(source)) {
        failures.push(path.relative(process.cwd(), file));
      }
    }
    expect(failures, `Mutating API routes without explicit Origin policy: ${failures.join(", ")}`).toEqual([]);
  });
});
