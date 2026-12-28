import { describe, expect, it } from "vitest";
import { pilotProfile, syntheticPilot } from "./helpers/vfs-pilot";
import { requirePilotProfile } from "@/lib/vfs-pilot-profile";

describe("closed Production pilot", () => {
  it("requires a bounded, explicitly confirmed profile and separate activation for the one decision", () => {
    const p = pilotProfile();
    const env = syntheticPilot(p);
    expect(requirePilotProfile(env)).toEqual({ ...p, digest: env.VFS_CHINA_PILOT_APPROVED_SHA256 });
    expect(() => requirePilotProfile({ ...env, VFS_CHINA_AUTO_DECISION_ENABLED: "true" })).toThrow();
    const next = syntheticPilot({ ...p, mode: "one-certificate" });
    expect(requirePilotProfile(next).mode).toBe("one-certificate");
    expect(() => requirePilotProfile({ ...next, VFS_CHINA_PILOT_APPROVED_SHA256: env.VFS_CHINA_PILOT_APPROVED_SHA256 })).toThrow();
    expect(() => requirePilotProfile({ ...next, VFS_CHINA_AUTO_DECISION_ENABLED: "false" })).toThrow();
  });
  it.each([
    { NON_INTERACTIVE_STAFF_IDS: undefined }, { NON_INTERACTIVE_STAFF_IDS: "bad" },
    { NON_INTERACTIVE_STAFF_IDS: "36929cff-c523-44d9-9bbb-facaab4d280e" },
    { VERCEL_GIT_COMMIT_REF: "codex/vfs-pilote-controle-20261223" },
    { VERCEL_ENV: "preview" }, { VERCEL_GIT_COMMIT_REF: "main" }, { VERCEL_GIT_COMMIT_SHA: "1".repeat(40) },
    { DATABASE_SCHEMA: "visa_os_preview" }, { VFS_CHINA_OCR_QUALIFICATION_ENABLED: "true" },
    { VFS_CHINA_OCR_TEST_DOCUMENT_ID: "74e68ef1-aa88-47b5-8256-5e022636c51e" },
    { VFS_CHINA_PILOT_PROFILE: "" }, { VFS_CHINA_PILOT_PROFILE: "{" },
    { VFS_CHINA_PILOT_APPROVED_SHA256: undefined }, { VFS_CHINA_INTEGRATION_ENABLED: "false" },
    { VFS_CHINA_SERVICE_ACTOR_ID: "" }, { ESSAFARIA_READONLY_BUILD: undefined },
    { VFS_CHINA_OCR_HMAC_SECRET: "bad" }, { VFS_CHINA_AUTO_DECISION_ENABLED: undefined },
    { VFS_CHINA_STAFF_BINDING_ENABLED: "false" }, { VFS_CHINA_OCR_ENABLED: "FALSE" },
    { NEXT_PUBLIC_VFS_CHINA_PILOT_PROFILE: "forbidden" },
  ])("closes unsafe deployments %# without echoing values", changes => {
    expect(() => requirePilotProfile({ ...syntheticPilot(), ...changes })).toThrow(/^VFS_PILOT_CLOSED$/);
  });
  it("fails closed for a shared credential, an expired campaign or the Preview fixture", () => {
    const p = pilotProfile(), env = syntheticPilot(p);
    expect(() => requirePilotProfile({ ...env, VFS_CHINA_MAIL_HMAC_SECRET: env.VFS_CHINA_OCR_HMAC_SECRET })).toThrow();
    expect(() => requirePilotProfile(env, p.expiresAt * 1000)).toThrow();
    expect(() => requirePilotProfile(env, p.startsAt * 1000 - 1)).toThrow();
    for (const changes of [
      { documentId: "74e68ef1-aa88-47b5-8256-5e022636c51e" }, { mode: "auto" }, { ocr: "*" },
      { documentSha256: "*" }, { certificateSha256: "" }, { expiresAt: p.startsAt + 86401 },
      { bindingSha256: "" }, { googleSubject: "someone" }, { githubSubject: "repo:someone/public:ref:refs/heads/main" },
      { extra: "bad" }, { googleAudience: "wrong-client" }, { mode: "one-certificate", ocr: "record" },
    ]) expect(() => requirePilotProfile(syntheticPilot({ ...p, ...changes }))).toThrow(/^VFS_PILOT_CLOSED$/);
  });
});
