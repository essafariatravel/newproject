import {readFileSync,readdirSync} from "node:fs";
import {assertHardeningTarget} from "../scripts/lib/hardening-policy";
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

it("stops the isolated build on a wrong target or a disconnected database before preparation",()=>{
  const env={VERCEL:"1",VERCEL_ENV:"preview",VERCEL_TARGET_ENV:"preview",VERCEL_GIT_COMMIT_REF:candidate,
    DATABASE_SCHEMA:"visa_os_preview",DATABASE_URL:"postgresql://127.0.0.1:5442/panorama_local_test"};
  expect(()=>assertHardeningTarget(env)).not.toThrow();
  for (const patch of [{VERCEL_TARGET_ENV:"production"},{VERCEL_ENV:"production"},{DATABASE_URL:" "},
    {DATABASE_SCHEMA:"visa_os"},{VERCEL_ENV:"development"}])
    expect(()=>assertHardeningTarget({...env,...patch})).toThrow();
  expect(()=>assertHardeningTarget({})).not.toThrow();
  expect(()=>assertHardeningTarget({...env,VERCEL_GIT_COMMIT_REF:"main",VERCEL_ENV:"production"})).not.toThrow();
});

it("gates the entire browser assembly and the isolated deployment before any database branch",()=>{
  const build=readFileSync("scripts/build.ts","utf8");
  const check=build.indexOf("assertHardeningTarget(process.env)");
  expect(check).toBeGreaterThan(-1);
  expect(check).toBeLessThan(build.indexOf('["scripts/migrate.ts"]'));
  const base="src/app/portal/experience/ui/";
  const disk=readdirSync(base).filter(file=>file.endsWith(".js")).sort();
  const assembly=readFileSync("src/app/portal/experience/script/route.ts","utf8");
  expect(disk.length).toBeGreaterThanOrEqual(15);
  expect([...assembly.matchAll(/experience\/ui\/([a-z0-9-]+\.js)/g)].map(m=>m[1]).sort()).toEqual(disk);
  const config=JSON.parse(readFileSync("tsconfig.panorama.json","utf8"));
  expect(config.compilerOptions).toMatchObject({checkJs:true,noEmit:true});
  expect(config.include).toContain(base+"*.js");
  for(const file of disk)expect(readFileSync(base+file,"utf8")).not.toMatch(/@ts-(?:nocheck|ignore)/);
});
