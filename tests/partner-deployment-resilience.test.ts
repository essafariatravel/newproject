import { describe, expect, it } from "vitest";
import { legacyActionRecovery } from "@/lib/legacy-action-recovery";
import { partnerForm, partnerRedirect } from "@/lib/partner-form-transport";

const origin = "https://portal.example.test";
const retired = "008b84728daa2a3e50024c4aa1a0152f14695dc310";
const post = (path: string, body = new URLSearchParams(), headers: Record<string,string> = {}) =>
  new Request(origin + path, { method: "POST", body, headers: { Origin: origin, ...headers } });

describe("Partner deployment resilience", () => {
  it("recovers the observed retired action even without deployment metadata, without reading the body", () => {
    const request = post("/portal/partners?next=https://external.test", new URLSearchParams({enabled:"yes"}), {"Next-Action":retired});
    expect(legacyActionRecovery(request,null)).toEqual({route:"/portal/partners",destination:"/portal/partners?refresh=deployment",result:"retired_action"});
    expect(request.bodyUsed).toBe(false);
  });
  it("recovers version mismatches on both partner pages but leaves current shared actions alone", () => {
    for (const path of ["/portal/partners","/admin/agency-growth/2027/partners"]) {
      expect(legacyActionRecovery(post(path,undefined,{"Next-Action":"shared","X-Deployment-ID":"old"}),"new")?.destination).toBe(path+"?refresh=deployment");
      expect(legacyActionRecovery(post(path,undefined,{"Next-Action":"shared","X-Deployment-ID":"new"}),"new")).toBeNull();
      expect(legacyActionRecovery(post(path),"new")).toBeNull();
    }
    expect(legacyActionRecovery(post("/portal/other",undefined,{"Next-Action":retired}),"new")).toBeNull();
  });
  it("rejects cross-origin, oversized, duplicate, unexpected and unconfirmed inputs", async () => {
    const path="/api/portal/partners/v1/preference";
    for (const [request,status] of [
      [post(path,new URLSearchParams(),{Origin:"https://other.example.test"}),403],
      [post(path,new URLSearchParams({enabled:"x".repeat(5000)})),413],
      [post(path,new URLSearchParams("enabled=yes&enabled=no")),400],
      [post(path,new URLSearchParams({enabled:"yes",agencyId:"other"})),400],
      [post(path,new URLSearchParams({enabled:"yes"})),400],
    ] as const) {
      const result=await partnerForm(request,"preference");
      expect(result).toBeInstanceOf(Response);
      expect((result as Response).status).toBe(status);
    }
  });
  it("accepts explicit opt-in and opt-out, and rejects invalid verification",async()=>{
    const path="/api/portal/partners/v1/preference";
    expect(await partnerForm(post(path,new URLSearchParams({enabled:"yes",confirmed:"on"})),"preference")).toBeInstanceOf(FormData);
    expect(await partnerForm(post(path,new URLSearchParams({enabled:"no"})),"preference")).toBeInstanceOf(FormData);
    expect((await partnerForm(post("/api/admin/partners/v1/verify",new URLSearchParams({id:"test"})),"verify") as Response).status).toBe(400);
    expect(await partnerForm(post("/api/portal/partners/v1/create-code"),"create-code")).toBeInstanceOf(FormData);
  });
  it("uses POST-redirect-GET with no-store",()=>{
    const response=partnerRedirect("/portal/partners?ok=saved");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/portal/partners?ok=saved");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
