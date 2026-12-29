import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Pool } from "pg";
import { suiteSetup } from "./helpers/global-state";
import { testConnectionString } from "./helpers/pg";
import { applyMigrations } from "../scripts/lib/migrations";
import { readdirSync, readFileSync } from "node:fs";
import { MAX_UPLOAD_BYTES, STAFF_ROLES } from "@/lib/types";

/** Every migration shipped on disk, in ledger order. */
const isolatedSchema = `preview_test_${randomBytes(6).toString("hex")}`;
const legacySchema = `legacy_test_${randomBytes(6).toString("hex")}`;
const MIGRATION_FILES = readdirSync(path.join(__dirname, "..", "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();

suiteSetup();

describe("safe migrations against isolated test PostgreSQL", () => {
  it("rolls back migration DDL, snapshots and ledger when transactional postflight fails", async () => {
    const pool = new Pool({ connectionString: testConnectionString() });
    const schema = `atomic_test_${randomBytes(6).toString("hex")}`;
    const directory = await mkdtemp(path.join(tmpdir(), "essafaria-atomic-test-"));
    try {
      await writeFile(path.join(directory, "0001_probe.sql"), "create table atomic_probe (id integer)");
      await expect(applyMigrations(pool, directory, schema, {
        before: async client => { await client.query("create table restore_probe (id integer)"); },
        after: async () => { throw new Error("postflight rejected"); },
      })).rejects.toThrow("postflight rejected");
      expect((await pool.query("select to_regnamespace($1) as name", [schema])).rows[0].name).toBeNull();
    } finally { await pool.end(); await rm(directory, { recursive: true, force: true }); }
  });
  it("refuses a changed migration digest before running SQL", async () => {
    const pool = new Pool({ connectionString: testConnectionString() });
    const schema = `digest_test_${randomBytes(6).toString("hex")}`;
    const directory = await mkdtemp(path.join(tmpdir(), "essafaria-digest-test-"));
    try {
      await writeFile(path.join(directory, "0001_probe.sql"), "create table digest_probe (id integer)");
      await expect(applyMigrations(pool, directory, schema, { hashes: { "0001_probe.sql": "0".repeat(64) } }))
        .rejects.toThrow("digest");
      expect((await pool.query("select to_regnamespace($1) as name", [schema])).rows[0].name).toBeNull();
    } finally { await pool.end(); await rm(directory, { recursive: true, force: true }); }
  });
  it("creates an isolated application without modifying public tables", async () => {
    const pool = new Pool({ connectionString: testConnectionString() });
    try {
      const before = await pool.query("select id from public.users order by id");
      const directory = path.join(process.cwd(), "migrations");
      expect(await applyMigrations(pool, directory, isolatedSchema)).toEqual(MIGRATION_FILES);
      expect(await applyMigrations(pool, directory, isolatedSchema)).toEqual([]);
      await pool.query(`select password_hash, name, role from ${isolatedSchema}.users limit 0`);
      const guard = await pool.query(`
        select p.prosrc, p.proconfig, has_function_privilege('anon',p.oid,'EXECUTE') as anon_exec,
               has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_exec,
               exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
                      where a.grantee=0 and a.privilege_type='EXECUTE') as public_exec
        from pg_trigger t join pg_proc p on p.oid=t.tgfoid
        where t.tgrelid='${isolatedSchema}.applications'::regclass
          and t.tgname='applications_official_final_decision' and not t.tgisinternal
          and t.tgenabled='O' and t.tgdeferrable and t.tginitdeferred and t.tgtype=21
          and p.oid='${isolatedSchema}.enforce_official_final_decision()'::regprocedure and not p.prosecdef`);
      expect(guard.rows).toEqual([{
        prosrc: readFileSync(path.join(directory, "0043_staff_decision_uploads.sql"), "utf8").split("$decision$")[1],
        proconfig: [`search_path=pg_catalog, ${isolatedSchema}`],
        anon_exec: false, authenticated_exec: false, public_exec: false,
      }]);
      expect((await pool.query("select id from public.users order by id")).rows).toEqual(before.rows);
    } finally {
      await pool.end();
    }
  });

  it("allows large decision proofs only from staff and preserves the deferred decision checks", async () => {
    const pool = new Pool({ connectionString: testConnectionString() });
    const client = await pool.connect();
    const attempt = async (role: string, size: number, withDate = true, docType = "DECISION_VISA_APPROVAL") => {
      await client.query("begin");
      try {
        const app = await client.query(`
          insert into applications(reference, agency_id, country_id, visa_type_id, status_id, priority_id,
            visa_type_name, visa_type_code, category_name, country_name, fee, currency,
            processing_min_days, processing_max_days, decision_at)
          select 'TEST-GUARD', a.id, v.country_id, v.id, s.id, p.id, v.name, v.code, 'Business', 'Japan',
            v.fee, v.currency, v.processing_min_days, v.processing_max_days, case when $1 then now() end
          from agencies a, visa_types v, statuses s, priorities p
          where v.code='JP-BUS' and s.code='APPROVED' and p.code='STANDARD' limit 1 returning id`, [withDate]);
        const proof = await client.query(`
          insert into documents(application_id, document_type_id, original_filename, mime_type, size_bytes,
            storage_key, status, uploaded_by, reviewed_by, reviewed_at)
          select $1, t.id, 'proof.pdf', 'application/pdf', $2, 'test/proof', 'ACCEPTED', u.id, reviewer.id, now()
          from document_types t, users u, users reviewer
          where t.code=$3 and u.role=$4 and reviewer.role='ADMIN' limit 1`, [app.rows[0].id, size, docType, role]);
        expect(proof.rowCount).toBe(1);
        await client.query("set constraints applications_official_final_decision immediate");
      } finally {
        await client.query("rollback");
      }
    };
    try {
      const rejected = /official persisted decision document/;
      for (const role of STAFF_ROLES) await attempt(role, MAX_UPLOAD_BYTES + 1);
      for (const role of ["AGENCY_ADMIN", "AGENCY_USER"]) {
        await expect(attempt(role, MAX_UPLOAD_BYTES + 1)).rejects.toThrow(rejected);
      }
      await expect(attempt("ADMIN", 0)).rejects.toThrow(rejected);
      await expect(attempt("ADMIN", MAX_UPLOAD_BYTES + 1, false)).rejects.toThrow(rejected);
      await expect(attempt("ADMIN", MAX_UPLOAD_BYTES + 1, true, "DECISION_REFUSAL_LETTER")).rejects.toThrow(rejected);
    } finally {
      client.release();
      await pool.end();
    }
  });

  it("refuses an unrelated users table and rolls back its ledger", async () => {
    const pool = new Pool({ connectionString: testConnectionString() });
    try {
      await pool.query(`create schema ${legacySchema}; create table ${legacySchema}.users (id int); insert into ${legacySchema}.users values (1)`);
      await expect(applyMigrations(pool, path.join(process.cwd(), "migrations"), legacySchema))
        .rejects.toThrow("Existing users table");
      expect((await pool.query(`select * from ${legacySchema}.users`)).rows).toEqual([{ id: 1 }]);
      expect((await pool.query(`select to_regclass('${legacySchema}.schema_migrations') as name`)).rows[0].name).toBeNull();
    } finally {
      await pool.end();
    }
  });
  it("repeated and concurrent runs skip applied migrations and preserve user data", async () => {
    const pool = new Pool({ connectionString: testConnectionString() });
    try {
      const before = await pool.query("select id from users order by id");
      const directory = path.join(process.cwd(), "migrations");
      expect(await applyMigrations(pool, directory)).toEqual([]);
      expect(await Promise.all([applyMigrations(pool, directory), applyMigrations(pool, directory)])).toEqual([[], []]);
      expect((await pool.query("select id from users order by id")).rows).toEqual(before.rows);
      expect((await pool.query("select name from schema_migrations order by name")).rows)
        .toEqual(MIGRATION_FILES.map((name) => ({ name })));
    } finally {
      await pool.end();
    }
  });

  it("rolls back DDL and bookkeeping together on failure", async () => {
    const pool = new Pool({ connectionString: testConnectionString() });
    const directory = await mkdtemp(path.join(tmpdir(), "essafaria-migration-test-"));
    try {
      await writeFile(path.join(directory, "9998_probe.sql"), "create table migration_rollback_probe (id integer);");
      await writeFile(path.join(directory, "9999_failure.sql"), "select * from intentionally_missing_migration_table;");
      await expect(applyMigrations(pool, directory)).rejects.toThrow();
      expect((await pool.query("select to_regclass('public.migration_rollback_probe') as name")).rows[0].name).toBeNull();
      expect((await pool.query("select name from schema_migrations where name like '999%'")).rows).toEqual([]);
    } finally {
      await pool.end();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
