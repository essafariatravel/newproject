import assert from "node:assert/strict";
import { afterEach, it, vi } from "vitest";
import { pool } from "@/lib/db";
import { changedProfiles, type Actor } from "@/lib/traveller-hub";
import { completePassport } from "@/lib/traveller-profile-write";
import * as policy from "@/lib/traveller-hub-policy";

const agencyId="11111111-1111-4111-8111-111111111111";
const actor:Actor={id:"22222222-2222-4222-8222-222222222222",name:"Test",email:"test@example.invalid",
  role:"AGENCY_USER",agencyId,userStatus:"ACTIVE",agencyStatus:"ACTIVE",agencyName:"Test agency"};
const id="33333333-3333-4333-8333-333333333333";
const otherId="44444444-4444-4444-8444-444444444444";
const input={id,version:1,confirmed:true,name:"Test Person",nationality:"DZ",passport:"A1234567",expiry:"2099-01-01"} as const;
const old={id,name:input.name,nationality:input.nationality,passport:"",expiry:""};

function fixture(options:{row?:Partial<policy.TravellerIdentity>;duplicate?:boolean;auditFailure?:boolean}={}){
  vi.spyOn(policy,"hubEnabled").mockReturnValue(true);
  vi.spyOn(policy,"vaultEnabled").mockReturnValue(true);
  const calls:string[]=[];
  const row={...old,...options.row};
  const query=async (sql:string,args:unknown[]=[])=>{
    calls.push(sql);
    if(sql.startsWith("select u.id,"))return {rows:[{...actor,credentialVersion:1}]};
    if(sql.includes("id=any")){
      assert.match(sql,/agency_id=\$1.*archived_at is null and merged_into is null/);
      assert.equal(args[0],agencyId);
      return {rows:[row]};
    }
    if(sql.endsWith("for update")){
      assert.match(sql,/agency_id=\$1 and id=\$2 and version=\$3.*archived_at is null and merged_into is null/);
      return {rows:args[0]===agencyId&&args[1]===id&&args[2]===1?[row]:[]};
    }
    if(sql.startsWith("select 1 from")){
      assert.deepEqual(args,[agencyId,"DZ",input.passport,id]);
      return {rowCount:options.duplicate?1:0};
    }
    if(sql.startsWith("update ")){
      assert.doesNotMatch(sql,/date_of_birth|full_name|nationality/);
      assert.match(sql,/version=version\+1.*\s+where agency_id=\$1 and id=\$2 and version=\$3/);
      assert.deepEqual(args.slice(0,3),[agencyId,id,1]);
      return {rows:[{id,version:2}]};
    }
    if(sql.includes("audit_logs")){
      assert.equal(args[4],"TRAVELLER_PROFILE_UPDATED");
      assert.ok(!String(args[7]).includes(input.passport));
      if(options.auditFailure)throw Error("audit failed");
    }
    return {rows:[]};
  };
  const client={query,release:()=>calls.push("release")};
  // Narrow pg's callback and query-stream overloads to the promise API used here.
  const stub=pool as unknown as {connect:()=>Promise<typeof client>;query:typeof query};
  vi.spyOn(stub,"connect").mockResolvedValue(client);
  vi.spyOn(stub,"query").mockImplementation(query);
  return calls;
}
afterEach(()=>{vi.restoreAllMocks()});

it("checks the selected profiles together and reports only mismatches or missing IDs",async()=>{
  const calls=fixture();
  assert.deepEqual(await changedProfiles(actor,[{...old,name:" TEST  Person "},{...old,id:otherId}]),[otherId]);
  assert.deepEqual(await changedProfiles(actor,[input]),[id]);
  await assert.rejects(changedProfiles(actor,Array(6).fill(old)),{code:"VALIDATION"});
  assert.equal(calls.length,2);
});

it("locks and completes a blank profile with one audit and no application or debit",async()=>{
  const calls=fixture();
  assert.deepEqual(await completePassport(actor,input),{id,version:2});
  assert.equal(calls.filter(x=>x.startsWith("update ")).length,1);
  assert.equal(calls.filter(x=>x.includes("audit_logs")).length,1);
  assert.ok(calls.some(x=>x.includes("pg_advisory_xact_lock(hashtextextended")));
  assert.ok(!calls.some(x=>/applications|wallet_transactions/.test(x)));
  assert.deepEqual(calls.slice(-2),["commit","release"]);
});

it("accepts an expiry without a number for an individual",async()=>{
  fixture();
  assert.deepEqual(await completePassport(actor,{...input,passport:""}),{id,version:2});
});

it("allows adding only a number when the saved expiry is unchanged",async()=>{
  fixture({row:{expiry:input.expiry}});
  assert.deepEqual(await completePassport(actor,input),{id,version:2});
});

it("keeps the version and audit unchanged for an already identical profile",async()=>{
  const calls=fixture({row:input});
  assert.deepEqual(await completePassport(actor,input),{id,version:1});
  assert.ok(!calls.some(x=>x.startsWith("update ")||x.includes("audit_logs")));
});

it("rejects a foreign selection, stale edit, identity replacement or duplicate before writing",async()=>{
  const calls=fixture({duplicate:true});
  for(const change of [{id:otherId},{version:2},{name:"Another Person"},{nationality:"FR"}]){
    await assert.rejects(completePassport(actor,{...input,...change}),{code:"TRAVELLER_CHANGED"});
  }
  await assert.rejects(completePassport(actor,input),{code:"TRAVELLER_DUPLICATE"});
  assert.ok(!calls.some(x=>x.startsWith("update ")||x==="commit"));
  assert.equal(calls.filter(x=>x==="rollback").length,5);
});

it("preserves existing passport data and rejects invalid dates before update",async()=>{
  const calls=fixture({row:input});
  for(const change of [{passport:"Z7654321"},{passport:""},{expiry:"2099-02-01"}]){
    await assert.rejects(completePassport(actor,{...input,...change}),{code:"TRAVELLER_CHANGED"});
  }
  await assert.rejects(completePassport(actor,{...input,expiry:"2000-01-01"}),{code:"PASSPORT_VALIDITY"});
  await assert.rejects(completePassport(actor,{...input,expiry:"2099-02-30"}),{code:"VALIDATION"});
  assert.ok(!calls.some(x=>x.startsWith("update ")||x==="commit"));
});

it("rolls back if the mandatory audit fails",async()=>{
  const calls=fixture({auditFailure:true});
  await assert.rejects(completePassport(actor,input),/audit failed/);
  assert.deepEqual(calls.slice(-2),["rollback","release"]);
});
