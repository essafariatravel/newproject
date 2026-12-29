import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import path from "node:path";
import { Readable } from "node:stream";
import { Pool, type PoolClient } from "pg";
import { expect, it } from "vitest";
import { applyMigrations } from "../scripts/lib/migrations";
import { prepareLocalDrRegistry } from "../scripts/lib/dr-local-registry";
import { privateArtifactPath } from "../scripts/lib/dr-private-path";
import { captureRecoverySnapshot, compareRecoverySnapshots, exportEncryptedSnapshot, readEncryptedArchive } from "../scripts/lib/dr-export";
import { encryptStreamAes256Gcm, sha256File, storageInventorySha256, verifyEncryptedFileAes256Gcm } from "../scripts/lib/dr-backup";
import { assessBackupManifest, PRODUCTION_PROJECT_REF, requiredDrTables, type BackupManifest } from "../scripts/lib/dr-safety";
import type { RestoreEvidence } from "../scripts/lib/dr-finalization";

// For a disposable loopback cluster freshly created for this test only. The
// PRODUCTION manifest label is simulated to exercise the real restore guards.
it.skipIf(!process.env.VFS_LOCAL_NONCE || !process.env.DR_LOCAL_PG_BIN)(
  "restores both reviewed VFS boundaries with the real encrypted archive and verification CLI",
  async ({ annotate }) => {
    const gate = createRequire(import.meta.url)("../scripts/lib/vfs-china-production-ledger.mjs") as {
      VFS_PRIVATE_TABLES_SQL: string;
      assertVfsLedger45: (actual: string[], baseline: string[]) => void;
      assertVfsPrivateTables: (tables: unknown[]) => void;
    };
    const { checkMailAccess } = createRequire(import.meta.url)("../scripts/lib/gmail-release-check.mjs") as {
      checkMailAccess: (client: PoolClient) => Promise<{ hold: boolean; reminders: boolean }>;
    };
    const nonce = process.env.VFS_LOCAL_NONCE!, port = Number(process.env.VFS_LOCAL_PORT);
    const bin = process.env.DR_LOCAL_PG_BIN!, password = process.env.VFS_LOCAL_DB_KEY!;
    expect(path.isAbsolute(bin)).toBe(true);
    expect(nonce).toMatch(/^[a-f0-9]{32}$/);
    expect(Boolean(password && /^[A-Za-z0-9_-]{36,64}$/.test(password))).toBe(true);
    expect(port).toBeGreaterThan(1024);
    expect([5432, 5434, 6543]).not.toContain(port);
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      /^(systemroot|windir|comspec|pathext|temp|tmp|tmpdir|lang|lc_all|node_disable_compile_cache)$/i.test(key)));
    const connect = (database: string) => new Pool({
      host: "127.0.0.1", port, database, user: "postgres", password, max: 1, connectionTimeoutMillis: 5000,
    });
    const pool = connect("vfs_synthetic");
    try {
      const { rows: [check] } = await pool.query(
        "select current_setting('vfs.lab',true)=$1 and inet_server_addr()='127.0.0.1' and current_setting('listen_addresses')='127.0.0.1' and current_database()='vfs_synthetic' and to_regnamespace('visa_os') is null as ok", [nonce]);
      expect(check.ok).toBe(true);
      const scratch = privateArtifactPath(await mkdtemp(path.join(tmpdir(), "synthetic-dr-")), "scratch");
      const reviewed = await prepareLocalDrRegistry(scratch);
      await pool.query("create role anon nologin; create role authenticated nologin; create role service_role nologin");
      // Match the observed provider layout. Extension members do not belong
      // to the application schema and must not receive application ACLs.
      await pool.query("create schema extensions; create extension pgcrypto with schema extensions");
      // Recreate the existing transactional mail schema in this synthetic lab only.
      await pool.query(await readFile("src/lib/visa-os-gmail/limites/proposition.sql", "utf8"));
      await pool.query(`
        with first_case as (
          insert into visa_os_mail.first_submissions(agency_id,application_id)
          values (gen_random_uuid(),gen_random_uuid()) returning agency_id,application_id
        ), intent as (
          insert into visa_os_mail.outbox(event_id,kind,source_id,scope_id,agency_id,recipient_id,
            address_tag,due_at,available_at,state,attempts,reserved)
          select gen_random_uuid(),'APPLICATION_DECISION',application_id,application_id,agency_id,
            gen_random_uuid(),repeat('a',64),now(),now(),'accepted',1,true from first_case returning event_id
        )
        insert into visa_os_mail.portal_send_reservations(event_id) select event_id from intent
      `);
      let previousLedger: string[] = [];
      for (const size of [41, 45]) {
        const delta = size === 45;
        if (delta) {
          await expect(applyMigrations(pool, reviewed.delta, "visa_os", {
            hashes: reviewed.hashes,
            after: async (client, files) => {
              expect(files).toEqual(Object.keys(reviewed.hashes));
              gate.assertVfsPrivateTables((await client.query(gate.VFS_PRIVATE_TABLES_SQL)).rows);
              throw new Error("SYNTHETIC_POSTCHECK_ROLLBACK");
            },
          })).rejects.toThrow("SYNTHETIC_POSTCHECK_ROLLBACK");
          const current = (await pool.query("select name from visa_os.schema_migrations order by name")).rows;
          expect(current.map(r => r.name)).toEqual(previousLedger);
          expect((await pool.query("select to_regclass('visa_os.vfs_china_bindings') absent")).rows[0].absent).toBeNull();
          await annotate("PILOT_STEP exact_batch_forced_abort registry_back_to_41 no_vfs_ddl");
        }
        const applied = await applyMigrations(pool, delta ? reviewed.delta : reviewed.baseline, "visa_os",
          delta ? { hashes: reviewed.hashes } : {});
        expect(applied).toHaveLength(delta ? 4 : 41);
        const ledger = (await pool.query<{name: string}>("select name from visa_os.schema_migrations order by applied_at,name")).rows.map(r => r.name);
        expect(ledger).toHaveLength(size);
        if (delta) {
          gate.assertVfsLedger45([...ledger].sort(), previousLedger);
          expect(await applyMigrations(pool, reviewed.delta, "visa_os", { hashes: reviewed.hashes })).toEqual([]);
          await annotate("PILOT_STEP exact_approved_ledger_45 replay_noop");
        } else {
          previousLedger = [...ledger].sort();
        }
        const required = requiredDrTables(ledger);
        const key = randomBytes(32);
        const id = "SYNTHETIC-REGISTRY-" + size;
        const dump = path.join(scratch, id + ".dump.enc");
        const mailDump = path.join(scratch, id + ".mail.dump.enc");
        const mailKey = randomBytes(32);
        const dbEnv: NodeJS.ProcessEnv = { ...env, NODE_ENV: "test", PGHOST: "127.0.0.1", PGPORT: String(port),
          PGUSER: "postgres", PGSSLMODE: "disable", PGDATABASE: "vfs_synthetic", PGPASSWORD: password };
        const source = await pool.connect();
        const { snapshot, mailSnapshot } = await (async () => {
          try {
            await source.query("begin isolation level repeatable read read only");
            const original = await captureRecoverySnapshot(source, "visa_os");
            const mail = await captureRecoverySnapshot(source, "visa_os_mail");
            const snapshotId = (await source.query("select pg_export_snapshot() as id")).rows[0].id;
            const binary = path.join(bin, process.platform === "win32" ? "pg_dump.exe" : "pg_dump");
            await exportEncryptedSnapshot({
              binary, schema: "visa_os", extensions: original.extensions.map(ext => ext.name), snapshot: snapshotId,
              key, output: dump, env: dbEnv,
            });
            await exportEncryptedSnapshot({
              binary, schema: "visa_os_mail", snapshot: snapshotId, key: mailKey, output: mailDump, env: dbEnv,
            });
            return { snapshot: original, mailSnapshot: mail };
          } finally {
            await source.query("rollback");
            source.release();
          }
        })();
        expect(Object.keys(snapshot.tables).sort()).toEqual([...required].sort());
        expect(snapshot.tables.document_blobs!.rows).toBe(0);
        expect(snapshot.extensions).toContainEqual(expect.objectContaining({ name: "pgcrypto", schema: "extensions" }));
        const identities = (await pool.query<{id: string}>(
          "select c.relname::text||'.'||k.conname::text id from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='visa_os'"
        )).rows.map(r => "constraint:" + r.id);
        expect(identities.some(id => id.length > 74)).toBe(true);
        const keys = Object.keys(snapshot.catalogObjects).filter(id => id.startsWith("constraint:"));
        expect(keys.length).toBe(identities.length);
        expect(keys.sort()).toEqual(identities.sort());
        const descriptor = async (artifact: string) => ({
          artifact: path.basename(artifact), bytes: (await stat(artifact)).size,
          sha256: await sha256File(artifact), encrypted: true as const,
        });
        const metadata = path.join(scratch, id + ".snapshot.enc");
        await encryptStreamAes256Gcm(Readable.from([Buffer.from(JSON.stringify(snapshot))]), metadata, key);
        await verifyEncryptedFileAes256Gcm(metadata, key);
        const manifest: BackupManifest = {
          version: 1, backupId: id, createdAt: new Date().toISOString(),
          source: { environment: "PRODUCTION", projectRef: PRODUCTION_PROJECT_REF, schema: "visa_os",
            releaseSha: "a".repeat(40), migrationLedger: ledger },
          database: {
            ...await descriptor(dump),
            recoverySnapshot: await descriptor(metadata),
            rowCounts: Object.fromEntries(required.map(t => [t, snapshot.tables[t]!.rows])),
            sequences: Object.keys(snapshot.sequences),
          },
          storage: { mode: "DATABASE_BLOBS", objectCount: 0, totalBytes: 0, manifestSha256: storageInventorySha256([]), encrypted: true },
          verification: {
            checksumVerified: true,
            encryptionVerified: true,
            backupParsed: true,
            expectedSchemaPresent: true,
            criticalTablesPresent: true,
            rowCountsCaptured: true,
            sequencesCaptured: true,
            storageInventoryCaptured: true,
            sourceIdentityVerified: true,
            offsiteCopyVerified: false,
            verifiedAt: null,
            restoreTestedAt: null,
            restoreEnvironment: null,
            restoredApplicationChecksPassed: false,
            walletReconciliationPassed: false,
            storageReconciliationPassed: false,
            tenantIsolationPassed: false,
            restoreEvidenceSha256: null,
            offsiteEvidenceRef: null,
            applicationEvidenceRef: null,
            tenantIsolationEvidenceRef: null,
          },
        };
        expect(assessBackupManifest(manifest).findings).toEqual([expect.stringContaining("isolated-restore")]);
        expect(assessBackupManifest(manifest).status).toBe("CREATED");
        const file = path.join(scratch, id + ".json"), receipt = path.join(scratch, id + ".receipt.json");
        await writeFile(file, JSON.stringify(manifest), { mode: 0o600, flag: "wx" });
        const target = "vfs_replay_" + size;
        await pool.query("create database " + target + " template template0");
        const fresh = connect(target);
        try {
          await fresh.query("create schema extensions");
        } finally {
          await fresh.end();
        }
        const child = spawnSync(process.execPath, [
          "node_modules/tsx/dist/cli.mjs", "scripts/dr-restore.ts", "--manifest", file, "--evidence-output", receipt,
        ], { env: { ...env, PATH: bin + path.delimiter + process.env.PATH, DATABASE_SCHEMA: "visa_os",
          DR_ENVIRONMENT: "RESTORE_TEST", NODE_ENV: "test", STORAGE_PROVIDER: "db",
          DATABASE_URL: "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/" + target + "?sslmode=disable",
          DR_BACKUP_KEY_BASE64: key.toString("base64"),
        }, encoding: "utf8", windowsHide: true, timeout: 70000 });
        key.fill(0);
        const codes = (child.stderr + child.stdout).match(/\b(?:SNAPSHOT|MANIFEST|RESTORE|WALLET|DR|STORAGE|CRITICAL)_[A-Z_]+\b/g);
        expect(child.status, "local restore " + size + " " + (codes ?? []).join(",")).toBe(0);
        const evidence = JSON.parse(await readFile(receipt, "utf8")) as RestoreEvidence;
        expect(evidence).toMatchObject({
          backupId: id, target: { mode: "LOCAL", schema: "visa_os" }, sourceManifestSha256: await sha256File(file),
          databaseVerificationPassed: true, walletReconciliationPassed: true, storageReconciliationPassed: true,
        });
        // A verified portal archive by itself says nothing about mail delivery state.
        try {
          await readEncryptedArchive({
            binary: path.join(bin, process.platform === "win32" ? "pg_restore.exe" : "pg_restore"),
            args: ["--no-password", "--single-transaction", "--exit-on-error", "--dbname=" + target],
            env: { ...dbEnv, PGDATABASE: target }, artifact: mailDump, key: mailKey,
          });
        } finally {
          mailKey.fill(0);
        }
        const restored = connect(target);
        try {
          const recorded = await restored.query("select name from visa_os.schema_migrations order by applied_at,name");
          expect(recorded.rows.map(r => r.name)).toEqual(ledger);
          const decisionSource = (await readFile("migrations/0043_staff_decision_uploads.sql", "utf8")).split("$decision$");
          expect(decisionSource).toHaveLength(3);
          const guard = await restored.query(`
            select p.prosrc, p.proconfig,
              has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
              has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_exec,
              exists(select 1 from aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
                     where a.grantee=0 and a.privilege_type='EXECUTE') as public_exec
            from pg_trigger t join pg_proc p on p.oid=t.tgfoid
            where t.tgrelid='visa_os.applications'::regclass and not t.tgisinternal
              and t.tgname='applications_official_final_decision' and t.tgenabled='O'
              and t.tgdeferrable and t.tginitdeferred and t.tgtype=21
              and p.oid='visa_os.enforce_official_final_decision()'::regprocedure and not p.prosecdef
          `);
          expect(guard.rows).toEqual([{
            prosrc: decisionSource[1], proconfig: ["search_path=pg_catalog, visa_os"],
            anon_exec: false, authenticated_exec: false, public_exec: false,
          }]);
          await annotate("PILOT_STEP restored_staff_guard_0043 body_trigger_acl registry=" + size);
          const secured = await restored.query("select count(*)::int as n from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname='visa_os' and c.relrowsecurity and c.relname in ('vfs_china_bindings','passport_mrz_evidence','vfs_china_mail_events')");
          expect(secured.rows[0].n).toBe(delta ? 3 : 0);
          if (delta) gate.assertVfsPrivateTables((await restored.query(gate.VFS_PRIVATE_TABLES_SQL)).rows);
          // pg_dump can canonicalize an owner-only ACL to NULL. Never equate
          // that with extra privileges or a missing RLS rule on a table.
          const fault = await restored.connect();
          try {
            await fault.query("begin read only");
            expect(await checkMailAccess(fault)).toEqual({ hold: true, reminders: false });
            await fault.query("rollback");
            await fault.query("begin");
            const mailTables = ["control", "first_submissions", "outbox", "portal_send_reservations"];
            expect(Object.keys(mailSnapshot.tables).sort()).toEqual(mailTables);
            expect(mailTables.every(t => mailSnapshot.tables[t]?.rows === 1)).toBe(true);
            expect(compareRecoverySnapshots(mailSnapshot, await captureRecoverySnapshot(fault, "visa_os_mail"))).toEqual([]);
            expect((await fault.query("select hold from visa_os_mail.control where singleton")).rows).toEqual([{ hold: true }]);
            expect((await fault.query("select state,attempts from visa_os_mail.outbox")).rows).toEqual([
              { state: "accepted", attempts: 1 },
            ]);
            expect((await fault.query(
              "insert into visa_os_mail.portal_send_reservations(event_id) select event_id from visa_os_mail.outbox on conflict do nothing",
            )).rowCount).toBe(0);
            await fault.query("alter table visa_os_mail.outbox no force row level security");
            const mailDifference = compareRecoverySnapshots(mailSnapshot, await captureRecoverySnapshot(fault, "visa_os_mail"));
            expect(mailDifference.join(",")).toContain("relation:outbox");
            await fault.query("grant usage on schema visa_os to anon");
            await fault.query("grant select on visa_os.applications to anon");
            await fault.query("grant usage on sequence visa_os.wallet_reference_seq to anon");
            if (delta) {
              await fault.query("alter table visa_os.vfs_china_mail_events disable row level security");
              const altered = (await fault.query(gate.VFS_PRIVATE_TABLES_SQL)).rows;
              expect(() => gate.assertVfsPrivateTables(altered)).toThrow();
            }
            const mismatch = compareRecoverySnapshots(snapshot, await captureRecoverySnapshot(fault, "visa_os")).join(",");
            expect(mismatch).toContain("schema:visa_os");
            expect(mismatch).toContain("relation:applications");
            expect(mismatch).toContain("relation:wallet_reference_seq");
            if (delta) expect(mismatch).toContain("relation:vfs_china_mail_events");
            await fault.query("rollback");
            expect(compareRecoverySnapshots(snapshot, await captureRecoverySnapshot(fault, "visa_os"))).toEqual([]);
            expect(compareRecoverySnapshots(mailSnapshot, await captureRecoverySnapshot(fault, "visa_os_mail"))).toEqual([]);
            await annotate("PILOT_STEP same_snapshot_mail_4_tables hold_preserved reservation_not_replayed forced_rls_restored registry=" + size);
          } finally {
            await fault.query("rollback");
            fault.release();
          }
          await annotate("PILOT_STEP rejected_acl_drift rollback_exact registry=" + size + " RLS_fault_test=" + delta);
          await annotate("PILOT_STEP restored=" + size + " verified_tables=" + required.length +
            " distinct_constraints=" + keys.length + " VFS_RLS=" + secured.rows[0].n + " authenticated_dump exact_snapshot ledger wallet storage");
        } finally {
          await restored.end();
        }
      }
    } finally {
      await pool.end();
    }
  }, 180000,
);
