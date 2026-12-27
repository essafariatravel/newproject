import { expect,it,vi } from "vitest";
import { reportVaultPressure, vaultPressure } from "@/lib/vault-alerts";
import { vaultStorageLimits } from "@/lib/traveller-hub-policy";
import * as observability from "@/lib/observability";

const production={VERCEL_ENV:"production",VERCEL_TARGET_ENV:"production",DATABASE_SCHEMA:"visa_os"};
const preview={VERCEL_ENV:"preview",VERCEL_TARGET_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview"};
const empty={agency:0,global:0,database:0,profile:0};
it.each(["agency","global","database","profile"] as const)("warns at the exact 70 and 85 percent boundaries for %s",key=>{
  const limit=key==="profile"?50:vaultStorageLimits(production)[key]!;
  const check=(used:number)=>vaultPressure({...empty,[key]:used},production);
  expect(check(Math.ceil(limit*.7)-1)?.level).toBe("normal");
  expect(check(Math.ceil(limit*.7))?.level).toBe("warning");
  expect(check(Math.ceil(limit*.85)-1)?.level).toBe("warning");
  expect(check(Math.ceil(limit*.85))?.level).toBe("critical");
  expect(check(limit+1)?.level).toBe("critical");
});
it("does not invent a physical ceiling in Preview or report invalid input as healthy",()=>{
  expect(vaultPressure({...empty,database:1024**4},preview)).toMatchObject({level:"normal",database:null});
  for(const agency of [-1,NaN,Infinity,1.1])expect(vaultPressure({...empty,agency},preview)).toBeNull();
});
it("only emits operational thresholds with no identity or file metadata",()=>{
  const log=vi.spyOn(observability,"logEvent").mockImplementation(()=>{});
  try{
    reportVaultPressure(vaultPressure(empty,production));
    expect(log).not.toHaveBeenCalled();
    reportVaultPressure(vaultPressure({...empty,profile:43},production));
    expect(log).toHaveBeenCalledWith(expect.objectContaining({eventName:"vault.capacity",severity:"critical"}));
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/email|filename|_id|passport|@/i);
  }finally{log.mockRestore()}
});
