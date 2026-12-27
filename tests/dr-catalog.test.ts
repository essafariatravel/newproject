import { expect, it } from "vitest";
import { Pool } from "pg";
import { testDbReady } from "./helpers/pg";
import { captureRecoverySnapshot, compareRecoverySnapshots } from "../scripts/lib/dr-export";

it("compares the restored semantics of CHECK and ACL while preserving long constraint identities",async()=>{
  await testDbReady();
  const pool=new Pool({connectionString:"postgresql://postgres:postgres@localhost:5434/essafaria_test",max:1});
  const client=await pool.connect();
  const schema="dr_catalog_local";
  const snapshot=()=>captureRecoverySnapshot(client,schema);
  try {
    const {rows:[target]}=await client.query("select current_database() db,inet_server_addr() ip,inet_server_port() port");
    expect(target).toMatchObject({db:"essafaria_test",port:5434});
    expect(["127.0.0.1","::1"]).toContain(target.ip);
    await client.query("begin; create schema dr_catalog_local");
    const legacy=await captureRecoverySnapshot(client,schema,1);
    expect(compareRecoverySnapshots(legacy,await captureRecoverySnapshot(client,schema,1))).toEqual([]);
    expect(compareRecoverySnapshots(legacy,await snapshot())).toContain("SNAPSHOT_IDENTITY_MISMATCH");
    await client.query(`
      create table dr_catalog_local.people(id int primary key);
      create table dr_catalog_local.agency_registration_followup_tokens(
        registration_id int references dr_catalog_local.people(id),
        created_by int references dr_catalog_local.people(id));
      create table dr_catalog_local.saved_traveller_groups(profiles uuid[] not null,
        constraint valid_group check(cardinality(profiles) between 2 and 5 and array_position(profiles,null) is null));
      alter table dr_catalog_local.saved_traveller_groups enable row level security`);
    const original=await snapshot();
    await expect(captureRecoverySnapshot(client,schema,1)).rejects.toThrow("AMBIGUOUS_RECOVERY_CATALOG_IDENTITY");
    await client.query("revoke all on schema dr_catalog_local from public");
    expect.soft(compareRecoverySnapshots(original,await snapshot())).toEqual([]);
    // pg_restore can deparse BETWEEN as three AND operands, and an explicit
    // owner-only grant as PostgreSQL's implicit table default.
    await client.query("revoke all on dr_catalog_local.saved_traveller_groups from public");
    expect.soft(compareRecoverySnapshots(original,await snapshot())).toEqual([]);
    await client.query(`alter table dr_catalog_local.saved_traveller_groups drop constraint valid_group,
      add constraint valid_group check(cardinality(profiles)>=2 and cardinality(profiles)<=5 and array_position(profiles,null) is null)`);
    expect.soft(compareRecoverySnapshots(original,await snapshot())).toEqual([]);
    const fk="constraint:agency_registration_followup_tokens.";
    expect.soft(Object.keys(original.catalogObjects).filter(k=>k.startsWith(fk))).toHaveLength(2);
    const drift=async(sql:string,part:string)=>{
      await client.query("savepoint change");
      await client.query(sql);
      expect(compareRecoverySnapshots(original,await snapshot()).join(" ")).toContain(part);
      await client.query("rollback to savepoint change");
    };
    await drift("grant usage on schema dr_catalog_local to public","schema:dr_catalog_local");
    await drift("grant select on dr_catalog_local.saved_traveller_groups to public","relation:saved_traveller_groups");
    await drift("alter table dr_catalog_local.saved_traveller_groups disable row level security","relation:saved_traveller_groups");
    await drift("alter table dr_catalog_local.saved_traveller_groups drop constraint valid_group, add constraint valid_group check(cardinality(profiles) between 2 and 6 and array_position(profiles,null) is null)","constraint:saved_traveller_groups.valid_group");
    for(const key of ["registration_id","created_by"]){
      const name="agency_registration_followup_tokens_"+key+"_fkey";
      await drift("alter table dr_catalog_local.agency_registration_followup_tokens drop constraint "+name,fk+name);
    }
  } finally { await client.query("rollback"); client.release(); await pool.end(); }
});
