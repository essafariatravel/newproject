import assert from "node:assert/strict";
import review from "../../docs/operations/vfs-china-review.json" with { type: "json" };

// This candidate is for the inert release AFTER a separately authorized migration.
// Never discover additions by globbing the migration directory or accept both states.
const additions = Object.freeze([
  "0036_vfs_china_reference_bindings.sql",
  "0037_passport_mrz_evidence.sql",
  "0038_vfs_china_mail_events.sql",
  "0039_vfs_china_form_number_support.sql",
]);

export function assertVfsLedger44(actual, approvedLedger40) {
  assert.equal(approvedLedger40.length, 40);
  assert.deepEqual(approvedLedger40, review.registryNames, "Unexpected pre-VFS registry.");
  assert.deepEqual(Object.keys(review.pendingInOrder), additions, "Unexpected VFS batch.");
  const expected = [...approvedLedger40, ...additions].sort();
  assert.equal(new Set(expected).size, 44);
  assert.deepEqual(actual, expected, "Unexpected post-migration ledger.");
}

export function assertVfsReleaseInert(env) {
  assert.equal(env.ESSAFARIA_READONLY_BUILD, "true", "A read-only build is required for the VFS release.");
  assert.equal(env.VERCEL_GIT_COMMIT_REF, "codex/vfs-china-production-20261228", "Wrong VFS release branch.");
  assert.ok(!Object.keys(env).some(k => k.startsWith("NEXT_PUBLIC_VFS_CHINA_") ||
    k.startsWith("VFS_CHINA_PILOT_")), "Unexpected pilot configuration in the inert release.");
  for (const feature of ["INTEGRATION", "STAFF_BINDING", "OCR", "OCR_QUALIFICATION", "AUTO_DECISION"]) {
    const flag = env["VFS_CHINA_" + feature + "_ENABLED"];
    assert.ok(flag === undefined || flag === "false", "The VFS review release must remain inert.");
  }
}

// Metadata only, in the existing TLS, repeatable read, read-only transaction.
export const VFS_PRIVATE_TABLES_SQL = `
select c.relname as name, c.relrowsecurity as rls,
  not exists (
    select 1 from (values ('anon'), ('authenticated'), ('service_role')) as r(role_name)
    where has_table_privilege(r.role_name::name, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_any_column_privilege(r.role_name::name, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
  ) as private,
  exists (
    select 1 from pg_index i where i.indrelid=c.oid and i.indisprimary and i.indisvalid
      and i.indnkeyatts=1 and pg_get_indexdef(i.indexrelid, 1, true)=
        case c.relname when 'vfs_china_mail_events' then 'gmail_message_id' else 'application_id' end
  ) as primary_key,
  (select count(*)::int from pg_constraint k
   where k.conrelid=c.oid and k.contype='f' and k.convalidated) as foreign_keys,
  case c.relname
    when 'passport_mrz_evidence' then exists (
      select 1 from pg_constraint k where k.conrelid=c.oid and k.contype='c'
        and k.convalidated and k.conname='passport_mrz_extractor_check'
    )
    when 'vfs_china_bindings' then exists (
      select 1 from pg_index i where i.indrelid=c.oid and i.indisunique and i.indisvalid
        and i.indnkeyatts=1 and pg_get_indexdef(i.indexrelid, 1, true)='vfs_reference' and i.indpred is null
    ) and exists (
      select 1 from pg_constraint k where k.conrelid=c.oid and k.contype='c'
        and k.convalidated and k.conname='vfs_china_reference_format'
        and pg_get_constraintdef(k.oid) = $format$CHECK (((vfs_reference ~ '^ALG[A-Z0-9]{10,26}$'::text) OR (vfs_reference ~ '^[0-9]{12,24}$'::text)))$format$
    )
    when 'vfs_china_mail_events' then exists (
      select 1 from pg_index i where i.indrelid=c.oid and i.indisunique and i.indisvalid
        and i.indnkeyatts=1 and pg_get_indexdef(i.indexrelid, 1, true)='certificate_reference'
        and pg_get_expr(i.indpred,i.indrelid) = $predicate$(status = 'COMPLETED'::text)$predicate$
    )
  end as domain_guard
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='visa_os' and c.relkind='r'
  and c.relname in ('passport_mrz_evidence','vfs_china_bindings','vfs_china_mail_events')
order by c.relname collate "C"
`;

export function assertVfsPrivateTables(rows) {
  const expected = ["passport_mrz_evidence", "vfs_china_bindings", "vfs_china_mail_events"];
  assert.deepEqual(rows.map(row => row.name), expected);
  for (const row of rows) {
    assert.equal(row.rls, true);
    assert.equal(row.private, true);
    assert.equal(row.primary_key, true);
    assert.equal(row.foreign_keys, row.name === "passport_mrz_evidence" ? 3 : 2);
    assert.equal(row.domain_guard, true);
  }
}
