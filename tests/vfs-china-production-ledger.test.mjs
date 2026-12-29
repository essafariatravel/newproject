import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {
  assertVfsLedger45, assertVfsPrivateTables, assertVfsReleaseInert, VFS_PRIVATE_TABLES_SQL,
} from "../scripts/lib/vfs-china-production-ledger.mjs";

const plan = JSON.parse(readFileSync(new URL("../docs/operations/vfs-china-review.json", import.meta.url)));
const before = plan.registryNames;
const after = [...before, ...Object.keys(plan.pendingInOrder)].sort();

test("accepts exactly the 41 retained names and all four VFS scripts in sorted order", () => {
  assert.equal(before.length, 41);
  assert.equal(before.at(-1), "0043_staff_decision_uploads.sql");
  assert.equal(after.length, 45);
  for (const prefix of ["0042_", "0043_"]) {
    const stale = before.filter(n => !n.startsWith(prefix));
    assert.throws(() => assertVfsLedger45([...stale, ...Object.keys(plan.pendingInOrder)].sort(), stale));
    const wrong = before.map(n => n.startsWith(prefix) ? prefix + "replacement.sql" : n);
    assert.throws(() => assertVfsLedger45([...wrong, ...Object.keys(plan.pendingInOrder)].sort(), wrong));
  }
  assert.doesNotThrow(() => assertVfsLedger45(after, before));
  assert.throws(() => assertVfsLedger45(before, before));
  for (const name of after) {
    const missing = after.filter(x => x !== name);
    assert.throws(() => assertVfsLedger45(missing, before));
    assert.throws(() => assertVfsLedger45([...missing,"0036_unknown.sql"].sort(), before));
  }
  assert.throws(() => assertVfsLedger45([...after,after[0]], before));
  assert.throws(() => assertVfsLedger45([...after].reverse(), before));
  assert.throws(() => assertVfsLedger45(after, before.slice(1)));
  assert.throws(() => assertVfsLedger45(after, [...before.slice(1),before[1]]));
});

test("keeps the initial Production release inert, including the Preview OCR qualification switch", () => {
  const safe = { ESSAFARIA_READONLY_BUILD: "true", VERCEL_GIT_COMMIT_REF: "codex/vfs-china-production-20261228" };
  assert.doesNotThrow(() => assertVfsReleaseInert(safe));
  assert.throws(() => assertVfsReleaseInert({}));
  for (const value of [undefined, "TRUE", "1", "", "false"])
    assert.throws(() => assertVfsReleaseInert({ ...safe, ESSAFARIA_READONLY_BUILD: value }));
  for (const value of [undefined, "main", "feature/vfs-china-email-import-20261119"])
    assert.throws(() => assertVfsReleaseInert({ ...safe, VERCEL_GIT_COMMIT_REF: value }));
  for (const key of ["VFS_CHINA_PILOT_APPROVED_SHA256", "VFS_CHINA_PILOT_PROFILE", "NEXT_PUBLIC_VFS_CHINA_MAIL_HMAC_SECRET"]) {
    assert.throws(() => assertVfsReleaseInert({ ...safe, [key]: "synthetic"}));
  }
  for (const flag of ["INTEGRATION", "STAFF_BINDING", "OCR", "OCR_QUALIFICATION", "AUTO_DECISION"]) {
    const key = "VFS_CHINA_" + flag + "_ENABLED";
    assert.doesNotThrow(() => assertVfsReleaseInert({ ...safe, [key]: "false"}));
    for (const value of ["true","TRUE","1",""]) assert.throws(() => assertVfsReleaseInert({ ...safe, [key]: value}));
  }
});

test("rejects missing, exposed or inconsistent VFS tables", () => {
  const rows = ["passport_mrz_evidence","vfs_china_bindings","vfs_china_mail_events"].map((name,i) => ({
    name, rls:true, private:true, primary_key:true, foreign_keys:i === 0 ? 3 : 2, domain_guard:true,
  }));
  assert.doesNotThrow(() => assertVfsPrivateTables(rows));
  assert.throws(() => assertVfsPrivateTables(rows.slice(1)));
  for (const i of rows.keys()) {
    for (const key of ["name","rls","private","primary_key","foreign_keys","domain_guard"]) {
      const bad = structuredClone(rows);
      bad[i][key] = false;
      assert.throws(() => assertVfsPrivateTables(bad));
    }
  }
  assert.match(VFS_PRIVATE_TABLES_SQL, /n\.nspname='visa_os'/);
  assert.doesNotMatch(VFS_PRIVATE_TABLES_SQL, /visa_os_preview|;/);
  for (const check of ["anon","authenticated","service_role","has_any_column_privilege","indisunique","COMPLETED","vfs_china_reference_format"])
    assert.ok(VFS_PRIVATE_TABLES_SQL.includes(check));
});

test("the private stage still enforces its existing guards inside the read-only transaction", () => {
  const gate = readFileSync(new URL("../essafaria-private-stage-readonly.mjs", import.meta.url),"utf8");
  assert.match(gate, /requirePilotProfile\(process.env\)/);
  assert.ok(gate.indexOf("requirePilotProfile(process.env)") < gate.indexOf("MFA_ENFORCEMENT"));
  let prior = -1;
  for (const step of ["assertVfsReleaseInert(process.env)", "MFA_ENFORCEMENT", "TLS_CONNECTION",
    "begin isolation level repeatable read read only","EXACT_LEDGER45", "assertVfsLedger45(ledger,",
    "assertVfsPrivateTables((await client.query(VFS_PRIVATE_TABLES_SQL)).rows)",
    "STAFF_DECISION_UPLOAD_GUARD", "enforce_official_final_decision()", "decisionGuard[0].body",
    "REGISTRATION_EMAIL_UNIQUENESS_GUARD","REGISTRATION_EMAIL_FUNCTION_PRIVILEGES","CANCELLATION_PRIVATE_TABLE_AND_GUARD",
    "WEB_PUSH_PRIVATE_TABLE","OWNER_ACCOUNT","HISTORICAL_ADMINS",'client.query("rollback")']) {
    const position = gate.indexOf(step);
    assert.ok(position > prior, step);
    prior = position;
  }
});
