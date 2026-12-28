import "server-only";
import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import { OCR_AUDIENCE, OCR_REF, OCR_REPOSITORY, type Pilot } from "./vfs-pilot-profile";

const google = "https://accounts.google.com";
const github = "https://token.actions.githubusercontent.com";
const options = {
  timeoutDuration: 4500, cooldownDuration: 30_000, cacheMaxAge: 300_000,
  [customFetch]: ((url, init) => fetch(url, {
    ...init, redirect: "error", credentials: "omit", cache: "no-store",
  })) satisfies typeof fetch,
};
const keys = {
  mail: createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"), options),
  ocr: createRemoteJWKSet(new URL(github + "/.well-known/jwks"), options),
};

/** No issuer, JWKS URL, project or workflow is selected by the caller. */
export async function verifyPilotIdentity(req: Request, channel: "mail" | "ocr", pilot: Pilot): Promise<boolean> {
  const bearer = req.headers.get("authorization") ?? "";
  if (bearer.length > 12_000 || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(bearer)) return false;
  const mail = channel === "mail";
  const audience = mail ? pilot.googleAudience : OCR_AUDIENCE;
  const maxTokenAge = mail ? 3600 : 600;
  const { payload: c, protectedHeader } = await jwtVerify(bearer.slice(7), keys[channel], {
    algorithms: ["RS256"], requiredClaims: ["iss", "aud", "sub", "exp", "iat"],
    audience, issuer: mail ? google : github, subject: mail ? pilot.googleSubject : pilot.githubSubject,
    maxTokenAge,
  });
  if (!protectedHeader.kid || c.aud !== audience || !Number.isSafeInteger(c.iat) ||
      !Number.isSafeInteger(c.exp) || c.exp! <= c.iat! || c.exp! - c.iat! > maxTokenAge) return false;
  if (mail) return c.azp === undefined || c.azp === audience;
  return c.repository === OCR_REPOSITORY && c.repository_id === "1484506524" &&
    c.repository_owner_id === "289167602" && c.repository_visibility === "private" &&
    c.actor_id === "289167602" && c.actor === "essafariatravel" &&
    c.ref === OCR_REF && c.workflow_ref === OCR_REPOSITORY + "/.github/workflows/ocr-preview.yml@" + OCR_REF &&
    c.event_name === "workflow_dispatch" && c.runner_environment === "self-hosted" &&
    c.sha === pilot.workflowSha && c.workflow_sha === pilot.workflowSha &&
    typeof c.run_id === "string" && /^[1-9]\d{0,18}$/.test(c.run_id) && c.run_attempt === "1";
}
