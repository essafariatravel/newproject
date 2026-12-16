import { describe, expect, it } from "vitest";
import { legacyActionRecovery } from "../src/lib/legacy-action-recovery";

function request(path: string, method = "POST", deployment: string | null = "old", action: string | null = "current-action") {
  const headers = new Headers();
  if (deployment) headers.set("x-deployment-id", deployment);
  if (action) headers.set("next-action", action);
  return new Request("https://visa.essafariavoyages.com" + path, { method, headers });
}
describe("workspace deployment recovery", () => {
  it.each(["/portal", "/portal/applications/new", "/portal/wallet", "/portal/partners", "/admin", "/admin/config/visa-types/123", "/admin/billing", "/admin/applications"])("rejects stale action before execution: %s", path => {
    expect(legacyActionRecovery(request(path), "new")).toMatchObject({ destination: path + "?refresh=deployment", result: "outdated_client" });
  });
  it("leaves current actions alone", () => {
    expect(legacyActionRecovery(request("/portal", "POST", "new"), "new")).toBeNull();
  });
  it("does not intercept ordinary requests or API calls", () => {
    expect(legacyActionRecovery(request("/portal", "GET"), "new")).toBeNull();
    expect(legacyActionRecovery(request("/portal", "POST", "old", null), "new")).toBeNull();
    expect(legacyActionRecovery(request("/api/portal"), "new")).toBeNull();
    expect(legacyActionRecovery(request("/portal-other"), "new")).toBeNull();
  });
  it("does not guess when deployment metadata is absent", () => {
    expect(legacyActionRecovery(request("/admin/billing", "POST", null), "new")).toBeNull();
    expect(legacyActionRecovery(request("/admin/billing"), null)).toBeNull();
  });
  it("keeps known retired partner action recovery", () => {
    expect(legacyActionRecovery(request("/portal/partners", "POST", null, "008b84728daa2a3e50024c4aa1a0152f14695dc310"), "new")).toMatchObject({result:"retired_action"});
  });
});

describe("observed December 16 recurrence", () => {
  const retired = "0004848060607bfb3dc0ee675ff0d9fc69ff327e05";
  it.each(["/portal", "/portal/applications/123", "/admin/applications/123"])("recovers retired action without version on %s", path => {
    const req = request(path, "POST", null, retired);
    expect(legacyActionRecovery(req, "new")).toMatchObject({ result: "retired_action", destination: path + "?refresh=deployment" });
    expect(req.bodyUsed).toBe(false);
  });
  it("does not intercept unrelated endpoints", () => {
    expect(legacyActionRecovery(request("/api/session", "POST", null, retired), "new")).toBeNull();
  });
});
