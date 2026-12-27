import { afterEach, expect, it, vi } from "vitest";
import { automaticDatabaseChangesForbidden } from "../scripts/lib/build-policy";
import { experienceEnabled } from "../src/app/portal/experience/routing";
import { panoramaPreview } from "../src/app/portal/panorama-03-6/preview";
import { groupEnabled } from "@/lib/group-policy";
import { vaultEnabled } from "@/lib/traveller-hub-policy";

const candidate="codex/isolated-clean-preview-hardening-20261227";
afterEach(()=>vi.unstubAllEnvs());

it("opens only the live workspace on the exact hardening Preview, with no automatic data changes",()=>{
  vi.stubEnv("VERCEL_ENV","preview").stubEnv("VERCEL_TARGET_ENV","preview")
    .stubEnv("DATABASE_SCHEMA","visa_os_preview").stubEnv("VERCEL_GIT_COMMIT_REF",candidate);
  expect(automaticDatabaseChangesForbidden(candidate)).toBe(true);
  expect(panoramaPreview()).toBe(false);
  expect([experienceEnabled(),groupEnabled(),vaultEnabled()]).toEqual([true,true,true]);
  for(const [key,value] of [["VERCEL_GIT_COMMIT_REF",candidate+"-copy"],["DATABASE_SCHEMA","visa_os"],["VERCEL_TARGET_ENV","production"]] as const){
    const before=process.env[key];
    vi.stubEnv(key,value);
    expect(experienceEnabled()).toBe(false);
    vi.stubEnv(key,before);
  }
});
