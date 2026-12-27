import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { proxy } from "../src/proxy";
import { afterEach, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/page-auth", () => ({ portalPageUser: gate }));
import { GET } from "../src/app/portal/panorama-03-6/route";

const preview = "codex/isolated-clean-preview-agence-v2-20261221";
const unified = "codex/isolated-clean-preview-visa-os-public-agence-20261223";
afterEach(() => { vi.unstubAllEnvs(); gate.mockReset(); });

it.each([
  ["production", preview], ["production", unified], ["development", preview], ["development", unified],
  ["preview", unified], ["preview", "main"], ["preview", ""], ["preview", unified + "-copy"],
])(
  "excludes %s / %s", async (env, ref) => {
    vi.stubEnv("VERCEL_ENV", env).stubEnv("VERCEL_GIT_COMMIT_REF", ref);
    expect((await GET()).status).toBe(404);
    expect(gate).not.toHaveBeenCalled();
  }
);

it.each([
  ["GET", "/portal"], ["HEAD", "/portal/wallet"], ["GET", "/portal/applications/a?tab=documents"],
  ["GET", "/portal/applications?_rsc=sample"], ["POST", "/portal/applications/new"],
])("keeps %s %s on the real portal in the unified Preview", (method, path) => {
  vi.stubEnv("VERCEL_ENV", "preview").stubEnv("VERCEL_GIT_COMMIT_REF", unified);
  const response = proxy(new NextRequest("https://example.test" + path, {
    method, headers: path.includes("_rsc") ? { rsc: "1" } : {},
  }));
  expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  expect(response.headers.get("x-middleware-next")).toBe("1");
});

it.each([preview])("checks the agency session before serving the document on %s", async branch => {
  vi.stubEnv("VERCEL_ENV", "preview").stubEnv("VERCEL_GIT_COMMIT_REF", branch);
  gate.mockRejectedValueOnce(new Error("redirect"));
  await expect(GET()).rejects.toThrow("redirect");
});

it.each([preview])("preserves the offline Panorama 03.6 with scoped styles and no shared cache on %s", async branch => {
  vi.stubEnv("VERCEL_ENV", "preview").stubEnv("VERCEL_GIT_COMMIT_REF", branch);
  gate.mockResolvedValueOnce({ agencyId: "demo" });
  const response = await GET();
  expect(response.status).toBe(200);
  expect(gate).toHaveBeenCalledOnce();
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
  expect(response.headers.get("Content-Security-Policy")).toContain("form-action 'none'");
  expect(response.headers.get("Content-Security-Policy")).toContain("connect-src 'none'");
  const bytes = Buffer.from(await response.arrayBuffer());
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(response.headers.get("X-Panorama-SHA256"));
  const content = bytes.toString("utf8");
  expect(content).toContain("::picker(select)");
  expect(content).toContain(".search3:focus-within");
  const source = content.replace(/<style id="panorama-fields">[\s\S]*?<\/style><script id="panorama-picker-keys">[\s\S]*?<\/script>/, "");
  expect(createHash("sha256").update(source).digest("hex")).toBe("62134f9239e78c271ff8819dddd481d9b5b7e6043bc85b9c61f29d3591dece77");
});
