import { expect,it } from "vitest";
import { readFileSync } from "node:fs";
import { sessionScope,staleWorkspace } from "@/lib/agency-workspace-scope";
import { authorizeOperation,operationRules } from "../src/app/portal/experience/permissions";
import type { Member } from "../src/app/portal/experience/dossiers";

const member:Member={id:"u",sessionId:"s",agencyId:"a",role:"AGENCY_USER",agencyStatus:"ACTIVE",
  userStatus:"ACTIVE",name:"Test",email:"test@test.example",agencyName:"Agency",credentialVersion:3};
const admin:Member={...member,role:"AGENCY_ADMIN"};
it("binds an open tab to the member, role and credential generation",()=>{
  const request=new Request("https://preview.test/portal",{headers:{"x-panorama-scope":sessionScope(member)}});
  expect(staleWorkspace(request,member)).toBe(false);
  for(const current of [admin,{...member,credentialVersion:4},{...member,sessionId:"new"},{...member,agencyId:"new"}])
    expect(staleWorkspace(request,current)).toBe(true);
});
it("requires an explicit policy for every Panorama operation",()=>{
  const route=readFileSync("src/app/portal/experience/operations/route.ts","utf8");
  expect([...route.matchAll(/case "([a-zA-Z]+)":/g)].map(m=>m[1]).sort()).toEqual(Object.keys(operationRules).sort());
  for(const invalid of ["guide","unknown","__proto__","constructor","toString",""])
    expect(()=>authorizeOperation(admin,invalid)).toThrow();
});
it("authorizes only active agency members, with management and funding reserved to an administrator",()=>{
  const restricted=new Set(["bulletin","topup","topupReceipt","contact","logo","removeLogo"]);
  for(const action of Object.keys(operationRules)){
    expect(()=>authorizeOperation(admin,action)).not.toThrow();
    if(restricted.has(action))expect(()=>authorizeOperation(member,action)).toThrow();
    else expect(()=>authorizeOperation(member,action)).not.toThrow();
    for(const stale of [{role:"VISA_AGENT" as const},{mustChangePassword:true},{mfaPending:true},{userStatus:"SUSPENDED"},{agencyStatus:"SUSPENDED"}])
      expect(()=>authorizeOperation({...admin,...stale},action)).toThrow();
  }
});
