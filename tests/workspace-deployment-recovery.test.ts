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
