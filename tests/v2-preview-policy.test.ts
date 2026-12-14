import {describe, expect, it} from "vitest";
import {automaticDatabaseChangesForbidden} from "../scripts/lib/build-policy";
import {databaseSchema} from "@/lib/database-schema";
import {consolidatedPreviewEnabled,hubEnabled} from "@/lib/traveller-hub-policy";
import {groupEnabled} from "@/lib/group-policy";
import {readFileSync} from "node:fs";

describe("V2 isolated build", () => {
  it("includes the existing traveller, group and pinned asset paths only on the dedicated Preview", () => {
    const env = {VERCEL_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview",VERCEL_GIT_COMMIT_REF:"codex/essafaria-v2-worldclass"};
    for (const enabled of [consolidatedPreviewEnabled,hubEnabled,groupEnabled]) {
      expect(enabled(env)).toBe(true);
      expect(enabled({...env,DATABASE_SCHEMA:"visa_os"})).toBe(false);
      expect(enabled({...env,VERCEL_GIT_COMMIT_REF:env.VERCEL_GIT_COMMIT_REF+"-other"})).toBe(false);
      expect(enabled({...env,VERCEL_TARGET_ENV:"production"})).toBe(false);
    }
    for(const asset of ["face","pdf","analysis"]){
      const source=readFileSync("scripts/prepare-local-"+asset+".mjs","utf8");
      expect(source).toContain('"'+env.VERCEL_GIT_COMMIT_REF+'"');
      expect(source).toContain('process.env.DATABASE_SCHEMA==="visa_os_preview"');
    }
  });
  it("disallows automatic migrations, seed and bootstrap on the V2 branch", () => {
    expect(automaticDatabaseChangesForbidden("codex/essafaria-v2-worldclass")).toBe(true);
  });
  it("rejects production schema in configured Preview", () => {
    expect(() => databaseSchema({VERCEL_ENV:"preview", DATABASE_URL:"synthetic", DATABASE_SCHEMA:"visa_os"})).toThrow(/boundary mismatch/);
  });
});
