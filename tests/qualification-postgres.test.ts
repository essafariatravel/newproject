import { describe, expect, it } from "vitest";
import { assertUnconfiguredCheckout, localTools, qualificationEnv } from "../scripts/lib/qualification-postgres";
import path from "node:path";

const bin=path.resolve("qualification-tools");
describe("local qualification boundaries",()=>{
  it("builds a fixed loopback server and selects the same toolchain for all operations",()=>{
    const tools=localTools(bin,5441);
    for (const cmd of [tools.initdb,tools.control,tools.dump,tools.restore]) expect(path.dirname(cmd)).toBe(bin);
    expect(tools.options).toBe("-p 5441 -h 127.0.0.1 -c unix_socket_directories=");
    expect(localTools(bin,5442).options).toContain("-p 5442 ");
  });
  it("does not use arbitrary ports or relative paths",()=>{
    expect(()=>localTools("./bin",5442)).toThrow();
    for(const port of [0,5432,5434,5439,5440,56527,NaN])expect(()=>localTools(bin,port)).toThrow();
  });
  it("does not inherit cloud credentials or database redirects",()=>{
    const env=qualificationEnv({PATH:"local-path",PGHOSTADDR:"unsafe",PGSERVICE:"main",
      NODE_OPTIONS:"unsafe",HTTP_PROXY:"unsafe",SECRET:"unsafe"});
    expect(env.PATH).toBe("local-path");
    for(const key of ["PGHOSTADDR","PGSERVICE","NODE_OPTIONS","SECRET","HTTP_PROXY"]) expect(env).not.toHaveProperty(key);
  });
  it.each(["VERCEL","VERCEL_ENV","VERCEL_TARGET_ENV","DATABASE_URL","MIGRATION_DATABASE_URL","PGHOST","PGDATABASE"])("refuses to start inside %s",key=>{
    expect(()=>qualificationEnv({[key]:"configured"})).toThrow();
  });
  it("refuses a production runtime",()=>expect(()=>qualificationEnv({NODE_ENV:"production"})).toThrow());
  it("refuses auto-loaded app configuration before starting local servers",()=>{
    for(const file of [".env",".env.local",".env.development",".env.development.local",
      ".env.production",".env.production.local",".env.test.local",".ENV.LOCAL"]) {
      expect(()=>assertUnconfiguredCheckout(["package.json",file])).toThrow(/unconfigured checkout/i);
    }
    expect(()=>assertUnconfiguredCheckout([".env.example","package.json","README.md"])).not.toThrow();
  });
});
