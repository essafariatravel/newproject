import { describe, expect, it, vi } from "vitest";
import { legacyActionRecovery } from "@/lib/legacy-action-recovery";
import { POST as login } from "@/app/api/auth/password/v1/route";
import { POST as registration } from "@/app/api/admin/registrations/v1/[operation]/route";
import { suiteSetup } from "./helpers/global-state";
import { request } from "./helpers/request";
import { getSessionUser } from "@/lib/auth";

const origin = "https://portal.example.test";
function post(path: string, body: URLSearchParams | string, headers: Record<string, string> = {}) {
  return new Request(origin + path, { method: "POST", body, headers: { Origin: origin, ...headers } });
}

describe("Deployment compatibility", () => {
  it("recovers from stale clients using a safe same-page GET destination", () => {
    const stale = post("/login?lang=fr&next=https://external.test", "", { "Next-Action": "unused", "X-Deployment-ID": "old" });
    expect(legacyActionRecovery(stale, "new")).toEqual({
      route: "/login", destination: "/login?refresh=deployment&lang=fr", result: "outdated_client",
    });
    expect(legacyActionRecovery(stale, "old")).toBeNull();
    expect(legacyActionRecovery(stale, null)).toBeNull();
    expect(legacyActionRecovery(post("/admin/registrations", "", { "Next-Action": "unused" }), "new")).toBeNull();
    expect(legacyActionRecovery(post("/admin/other", "", { "Next-Action": "unused" }), "new")).toBeNull();
  });

  it("recovers retired login and registration actions regardless of deployment metadata", () => {
    const loginAction = "60185488afc3b69aa003f2023dbf4d552d00ffd1d9";
    const registrationAction = "00f3ce4b54c3baafd4c678f63c319e1f812022f3e5";
    for (const server of ["current", null]) {
      for (const client of [undefined, "current", "old"]) {
        const headers: Record<string, string> = { "Next-Action": loginAction };
        if (client) headers["X-Deployment-ID"] = client;
        const request = post("/login?lang=ar&reason=session-expired&next=https://external.test", "password=never-replay", headers);
        expect(legacyActionRecovery(request, server)).toEqual({
          route: "/login", destination: "/login?refresh=deployment&lang=ar&reason=session-expired",
          result: server && client && client !== server ? "outdated_client" : "retired_action",
        });
        expect(request.bodyUsed).toBe(false);
        const registrationRequest = post("/admin/registrations/12345678-1234-1234-1234-123456789abc", "", { ...headers, "Next-Action": registrationAction });
        expect(legacyActionRecovery(registrationRequest, server)?.destination).toBe("/admin/registrations/12345678-1234-1234-1234-123456789abc?refresh=deployment");
        expect(registrationRequest.bodyUsed).toBe(false);
      }
    }
    expect(legacyActionRecovery(post("/login", "", { "Next-Action": "current-locale-action" }), "current")).toBeNull();
    expect(legacyActionRecovery(post("/admin/registrations", "", { "Next-Action": "current-logout-action" }), "current")).toBeNull();
    expect(legacyActionRecovery(post("/admin/other", "", { "Next-Action": registrationAction }), "current")).toBeNull();
    expect(legacyActionRecovery(post("/api/auth/password/v1", "", { "Next-Action": loginAction }), "current")).toBeNull();
    expect(legacyActionRecovery(post("/login", "", { "Next-Action": registrationAction }), "current")).toBeNull();
  });

  it("does not intercept ordinary versioned HTTP requests", () => {
    expect(legacyActionRecovery(post("/api/auth/password/v1", new URLSearchParams()), "new")).toBeNull();
    expect(legacyActionRecovery(new Request(origin + "/login", { headers: { "Next-Action": "unused" } }), "new")).toBeNull();
  });
});

describe("Versioned authentication HTTP contracts", () => {
  suiteSetup();

  it("rejects foreign origins, unsupported encoding, oversized bodies and duplicate fields", async () => {
    const path = "/api/auth/password/v1";
    expect((await login(post(path, "", { Origin: "https://foreign.example.test" }))).status).toBe(403);
    expect((await login(post(path, ""))).status).toBe(415);
    expect((await login(post(path, new URLSearchParams({ password: "x".repeat(17_000) })))).status).toBe(413);
    expect((await login(post(path, new URLSearchParams("password=x&password=y")))).status).toBe(400);
  });

  it("keeps login diagnostics free of credential values and uses the existing MFA session guard", async () => {
    request.cookie = "";
    const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      const response = await login(post("/api/auth/password/v1", new URLSearchParams({
        identifier: "superadmin@test.example",
        password: "Test-Password-123",
        "cf-turnstile-response": "synthetic-challenge-value",
      })));
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(await response.json()).toEqual({ destination: "/mfa" });
      const logs = write.mock.calls.map(([line]) => String(line)).join("");
      expect(logs).toContain('"result":"password_verified"');
      for (const sensitive of ["superadmin@test.example", "Test-Password-123", "synthetic-challenge-value", request.cookie]) {
        expect(logs).not.toContain(sensitive);
      }
      expect(await getSessionUser()).toBeNull();
      expect((await getSessionUser({ allowMfaPending: true }))?.role).toBe("SUPER_ADMIN");
    } finally {
      request.cookie = "";
      write.mockRestore();
    }
  });

  it("preserves authorization and same-origin checks on administrative forms", async () => {
    request.cookie = "";
    const path = "/api/admin/registrations/v1/approve";
    const params = { params: Promise.resolve({ operation: "approve" }) };
    const unauthorized = await registration(post(path, new URLSearchParams()), params);
    expect(unauthorized.status).toBe(303);
    expect(unauthorized.headers.get("location")).toBe("/login?reason=session-expired");
    expect((await registration(post(path, "", { Origin: "https://foreign.example.test" }), params)).status).toBe(403);
  });
});
