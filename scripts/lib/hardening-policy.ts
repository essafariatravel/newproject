import { automaticDatabaseChangesForbidden } from "./build-policy";
import { groupEnabled } from "../../src/lib/group-policy";
import { vaultEnabled } from "../../src/lib/traveller-hub-policy";

export const hardeningBranch="codex/isolated-clean-preview-hardening-20261227";

/** This branch is for review only. Never let it seed, migrate or target Production. */
export function assertHardeningTarget(env:Record<string,string|undefined>) {
  if(env.VERCEL_GIT_COMMIT_REF!==hardeningBranch) return;
  if(!automaticDatabaseChangesForbidden(hardeningBranch)||env.VERCEL_ENV!=="preview"||
    (env.VERCEL_TARGET_ENV && env.VERCEL_TARGET_ENV!=="preview")||
    env.DATABASE_SCHEMA!=="visa_os_preview"||!env.DATABASE_URL?.trim()||
    !groupEnabled(env)||!vaultEnabled(env)) {
    throw new Error("This branch requires the protected, connected Preview target");
  }
}
