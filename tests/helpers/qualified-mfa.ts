import { randomBytes } from "node:crypto";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { Pool } from "pg";
import { applyMigrations } from "../../scripts/lib/migrations";
import { APPROVED_BASELINE } from "../../scripts/prod-release";
import { QUALIFIED_RELEASE_SCOPE } from "../../scripts/lib/release-safeguards";
import { testConnectionString, testDbReady } from "./pg";

/** Rehearse the exact historical release in a fresh schema. Never trim a live
 * ledger to satisfy an activation guard or mix the two different 0034 files. */
export function mfaRehearsal(stage: "A" | "B") {
  const schema = "mfa_rehearsal_" + randomBytes(6).toString("hex");
  const pool = new Pool({connectionString: testConnectionString(), options: "-c search_path=" + schema});
  let ownsSchema = false;
  beforeAll(async () => {
    await testDbReady();
    const {rows} = await pool.query("select current_database() db, host(inet_server_addr()) host, inet_server_port() port");
    if (rows[0].db !== "essafaria_test" || !["127.0.0.1", "::1"].includes(rows[0].host) || rows[0].port !== 5434) {
      throw Error("LOCAL_REHEARSAL_REQUIRED");
    }
    await pool.query(`create schema "${schema}"`);
    ownsSchema = true;
    const batch = await mkdtemp(path.join(tmpdir(), "mfa-stage-"));
    try {
      for (const name of [...APPROVED_BASELINE.ledger, ...QUALIFIED_RELEASE_SCOPE]) {
        await copyFile(path.join("migrations", name), path.join(batch, name));
      }
      await applyMigrations(pool, batch, schema);
      if (stage === "B") await applyMigrations(pool, path.resolve("migrations/candidates"), schema);
    } finally {
      await rm(batch, {recursive:true,force:true});
    }
  });
  beforeEach(async () => {
    await pool.query(`truncate "${schema}".users, "${schema}".audit_logs cascade`);
    await pool.query(`insert into "${schema}".users(email, password_hash, name, role, must_change_password)
      values('superadmin@test.example','synthetic','Synthetic Admin','SUPER_ADMIN',false)`);
  });
  afterAll(async () => {
    try {
      if (ownsSchema) await pool.query(`drop schema "${schema}" cascade`);
    } finally { await pool.end(); }
  });
  return {pool, schema};
}
