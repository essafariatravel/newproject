import { expect,it } from "vitest";
import { suiteSetup } from "./helpers/global-state";
import { pool } from "@/lib/db";
import { workspaceQuery } from "../src/app/portal/experience/query";

suiteSetup();

it("runs heavy reads with transaction-local deadlines and releases the client even on failure",async()=>{
  const read=await workspaceQuery<{ro:string;timeout:string;lock:string}>(
    "select current_setting('transaction_read_only') ro, current_setting('statement_timeout') timeout, current_setting('lock_timeout') lock",[]);
  expect(read.rows).toEqual([{ro:"on",timeout:"8s",lock:"1500ms"}]);
  await expect(workspaceQuery("select 1/0",[])).rejects.toMatchObject({code:"22012"});
  expect((await pool.query("select current_setting('transaction_read_only') ro")).rows[0]).toEqual({ro:"off"});
  expect(pool.waitingCount).toBe(0);
  expect(pool.idleCount).toBe(pool.totalCount);
});
