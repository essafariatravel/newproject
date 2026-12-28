import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeIssuers, tokenFor } from "./helpers/vfs-identity";
import { digest, origin, pilotProfile, pilotRequest, service, setPilot } from "./helpers/vfs-pilot";
import { requireSignedVfsRequest } from "@/lib/vfs-integration-auth";

vi.mock("server-only", () => ({}));
const check = (request: Request, channel: "mail" | "ocr") =>
  Promise.resolve().then(() => requireSignedVfsRequest(request, new Uint8Array(), channel));
const ready = service + "mail/ready";
const queue = service + "ocr?action=queue";
beforeEach(async () => { setPilot(); await fakeIssuers(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it.each(["mail", "ocr"] as const)("accepts only matching OIDC and scoped HMAC for %s", async channel => {
  const path = channel === "mail" ? ready : queue;
  const bearer = await tokenFor(channel);
  const request = pilotRequest(path, bearer);
  await expect(check(request, channel)).resolves.toMatchObject({ digest: process.env.VFS_CHINA_PILOT_APPROVED_SHA256 });
  for (const name of ["authorization", "x-vfs-signature", "x-vfs-pilot", "x-vfs-timestamp"]) {
    const clone = request.clone();
    clone.headers.delete(name);
    await expect(check(clone, channel)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  }
  const impostor = new Request(origin + ".invalid" + path, { headers: request.headers });
  await expect(check(impostor, channel)).rejects.toBeDefined();
  await expect(check(pilotRequest(path, await tokenFor(channel, {}, true)), channel)).rejects.toBeDefined();
  await expect(check(pilotRequest(path, await tokenFor(channel === "mail" ? "ocr" : "mail")), channel)).rejects.toBeDefined();
  await expect(check(pilotRequest(path, bearer, "", "1".repeat(64)), channel)).rejects.toBeDefined();
  const changed = setPilot({ ...pilotProfile(), mode: "one-certificate" });
  request.headers.set("x-vfs-pilot", changed.VFS_CHINA_PILOT_APPROVED_SHA256);
  await expect(check(request, channel)).rejects.toBeDefined();
});
it.each([
  { iss: "https://untrusted.invalid" }, { aud: "other" }, { sub: "1234567890111" },
  { azp: "different-client" }, { exp: 1 }, { iat: 1 }, { aud: [pilotProfile().googleAudience, "other"] },
])("refuses a signed Google credential outside policy %#", async change => {
  const r = pilotRequest(ready, await tokenFor("mail", change));
  await expect(check(r, "mail")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
});
it.each([
  { repository_visibility: "public" }, { runner_environment: "github-hosted" },
  { actor_id: "1" }, { run_attempt: "2" }, { workflow_ref: "other" }, { sha: "c".repeat(40) },
  { workflow_sha: "d".repeat(40) }, { event_name: "pull_request" }, { ref: "refs/heads/main" },
  { repository_owner_id: "123" }, { repository_id: "123" }, { sub: "other" }, { aud: "preview" },
  { iss: "https://untrusted.invalid" }, { run_id: "" }, { exp: Math.floor(Date.now()/1000) + 7200 },
])("refuses a signed GitHub identity outside the single timer job %#", async change => {
  const r = pilotRequest(queue, await tokenFor("ocr", change));
  await expect(check(r, "ocr")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
});

it("requires authenticated readiness and returns only the confirmed mode, digest and deadline", async () => {
  const health = await import("@/lib/health");
  const readyStatus = vi.spyOn(health, "checkReadiness").mockReturnValue("healthy");
  const dependency = await import("@/lib/vfs-pilot-mail-state");
  const state = vi.spyOn(dependency, "pilotMailState").mockResolvedValue("READY");
  try {
    const { GET } = await import("@/app/api/integrations/vfs-china/mail/ready/route");
    const p = pilotProfile(), env = setPilot(p);
    expect((await GET(new Request(origin + ready))).status).toBe(401);
    const request = pilotRequest(ready, await tokenFor("mail"));
    const answer = await GET(request);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("cache-control")).toBe("no-store");
    expect(await answer.json()).toEqual({
      status: "healthy", environment: "production", mode: "dry-run", automaticDecision: false,
      mailState: "READY", mailPin: digest(p.messageSha256 + ":" + p.certificateSha256),
      pilotDigest: env.VFS_CHINA_PILOT_APPROVED_SHA256, expiresAt: p.expiresAt,
    });
    readyStatus.mockReturnValue("unavailable");
    expect((await GET(request)).status).toBe(503);
  } finally { readyStatus.mockRestore(); state.mockRestore(); }
});
