import { describe, expect, it, vi } from "vitest";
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

/**
 * The Gmail preview handler delegates Origin validation to begin(). Exercise the
 * real route so moving the guard below a body read or database call fails here.
 */
async function assertMailPostBoundary() {
  const { POST } = await import("@/app/api/visa-os-mail-server/route");
  const { pool } = await import("@/lib/db");
  const host = "newproject-origincheck-essafaria-travel-s-projects.vercel.app";
  const origin = "https://" + host;
  const settings = {
    VERCEL_ENV: "preview", VERCEL_URL: host, DATABASE_SCHEMA: "visa_os_preview",
    VERCEL_GIT_COMMIT_REF: "codex/isolated-clean-preview-gmail-20261227",
    VISA_OS_GMAIL_MODE: "internal-test", VISA_OS_MAIL_PREVIEW_TO: "fixture@example.invalid",
    VISA_OS_MAIL_PREVIEW_SEAL_KEY: "a".repeat(43), VISA_OS_GMAIL_ACCESS: "0",
    VISA_OS_GMAIL_UPDATES: "0", VISA_OS_GMAIL_REGISTRATIONS: "0", VISA_OS_GMAIL_STAFF: "0",
  };
  const query = vi.spyOn(pool, "query").mockImplementation(() => { throw Error("Unexpected mail database access"); });
  try {
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
    for (const [source, site] of [
      [undefined, "same-origin"], ["null", "same-origin"],
      ["https://different.example.invalid", "same-origin"], [origin, "cross-site"],
    ] as const) {
      const headers = new Headers({ host, "sec-fetch-site": site, "content-type": "application/x-www-form-urlencoded" });
      if (source) headers.set("origin", source);
      const request = new Request(origin + "/api/visa-os-mail-server", { method: "POST", headers, body: "action=check" });
      expect((await POST(request)).status).toBe(403);
      expect(request.bodyUsed).toBe(false);
    }
    vi.stubEnv("VERCEL_ENV", "production");
    const live = new Request(origin + "/api/visa-os-mail-server", {
      method: "POST", headers: { host, origin, "sec-fetch-site": "same-origin", "content-type": "application/x-www-form-urlencoded" },
      body: "action=check",
    });
    expect((await POST(live)).status).toBe(404);
    expect(live.bodyUsed).toBe(false);
    expect(query).not.toHaveBeenCalled();
  } finally {
    query.mockRestore();
    vi.unstubAllEnvs();
  }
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
  it("declares an explicit Origin policy on every mutating API route", async () => {
    const root = path.join(process.cwd(), "src", "app", "api");
    const failures: string[] = [];
    for (const file of routeFiles(root)) {
      const source = readFileSync(file, "utf8");
      const mutates = /export\s+(?:async\s+)?function\s+(POST|PUT|PATCH|DELETE)\b/.test(source);
      if (!mutates) continue;
      if (file === path.join(root, "visa-os-mail-server", "route.ts")) {
        // Only the delegated POST is covered by the behavioral checks below.
        expect([...source.matchAll(/export\s+(?:async\s+)?function\s+(POST|PUT|PATCH|DELETE)\b/g)].map(m => m[1])).toEqual(["POST"]);
        await assertMailPostBoundary();
        continue;
      }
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
