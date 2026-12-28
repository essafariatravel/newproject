import { exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { vi } from "vitest";
import { branch, origin, pilotProfile, repository, service } from "./vfs-pilot";

const pair = generateKeyPair("RS256");
const other = generateKeyPair("RS256");
const kid = "synthetic-only";

export async function fakeIssuers() {
  const jwk = await exportJWK((await pair).publicKey);
  const request = vi.fn(async (url: string | URL, init: RequestInit) => {
    if (!["https://www.googleapis.com/oauth2/v3/certs", "https://token.actions.githubusercontent.com/.well-known/jwks"].includes(String(url)) ||
        init.redirect !== "error" || new Headers(init.headers).has("authorization")) throw Error("forbidden-network");
    return Response.json({ keys: [{ ...jwk, kid, use: "sig", alg: "RS256" }] });
  });
  vi.stubGlobal("fetch", request);
  return request;
}

export async function tokenFor(channel: "mail" | "ocr", overrides: JWTPayload = {}, badSignature = false) {
  const p = pilotProfile();
  const now = Math.floor(Date.now() / 1000);
  const identity: JWTPayload = channel === "mail" ? {
    aud: p.googleAudience, sub: p.googleSubject, iss: "https://accounts.google.com",
  } : {
    aud: origin + service + "ocr", sub: p.githubSubject, iss: "https://token.actions.githubusercontent.com",
    repository, repository_visibility: "private", repository_id: "1484506524", repository_owner_id: "289167602",
    actor: "essafariatravel", actor_id: "289167602", ref: branch, sha: p.workflowSha, event_name: "workflow_dispatch",
    workflow_ref: repository + "/.github/workflows/ocr-preview.yml@" + branch, workflow_sha: p.workflowSha,
    runner_environment: "self-hosted", run_id: "12345678901", run_attempt: "1",
  };
  return new SignJWT({ iat: now - 1, exp: now + 299, ...identity, ...overrides })
    .setProtectedHeader({ alg: "RS256", kid, typ: "JWT" }).sign((await (badSignature ? other : pair)).privateKey);
}
