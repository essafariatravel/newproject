import vfsReview from "../docs/operations/vfs-china-review.json";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DR_CRITICAL_TABLES,
  PRODUCTION_PROJECT_REF,
  PRODUCTION_SCHEMA,
  assessBackupManifest,
  assessRestoreTarget,
  backupFreshnessFindings,
  reconcileStorageSnapshot,
  reconcileWalletSnapshot,
  requiredDrTables,
  type BackupManifest,
} from "../scripts/lib/dr-safety";

const CURRENT_MIGRATION_LEDGER = readdirSync(resolve(process.cwd(), "migrations"))
  .filter((name) => name.endsWith(".sql"))
  .sort();

it('preserves the encrypted full recovery snapshot descriptor and rejects unsafe descriptor paths',()=>{
  const manifest=verifiedManifest();
  manifest.database.recoverySnapshot={artifact:'synthetic.snapshot.enc',bytes:1234,sha256:'b'.repeat(64),encrypted:true};
  expect(assessBackupManifest(manifest).manifest?.database.recoverySnapshot).toEqual(manifest.database.recoverySnapshot);
  manifest.database.recoverySnapshot.artifact='../unsafe.snapshot.enc';
  expect(assessBackupManifest(manifest).status).toBe('INVALID');
});

function verifiedManifest(): BackupManifest {
  return {
    version: 1,
    backupId: "SYNTHETIC-DR-TEST-0001",
    createdAt: "2026-10-03T18:00:00.000Z",
    source: {
      environment: "PRODUCTION",
      projectRef: PRODUCTION_PROJECT_REF,
      schema: PRODUCTION_SCHEMA,
      releaseSha: "a".repeat(40),
      migrationLedger: CURRENT_MIGRATION_LEDGER,
    },
    database: {
      artifact: "synthetic-dr-test.dump.enc",
      bytes: 123456,
      sha256: "a".repeat(64),
      encrypted: true,
      rowCounts: Object.fromEntries(DR_CRITICAL_TABLES.map((name) => [name, name === "schema_migrations" ? CURRENT_MIGRATION_LEDGER.length : name === "wallet_transactions" ? 2 : 1])),
      sequences: ["wallet_reference_seq", "wallet_topup_reference_seq"],
    },
    storage: {
      mode: "DATABASE_BLOBS",
      objectCount: 13,
      totalBytes: 654321,
      manifestSha256: "b".repeat(64),
      encrypted: true,
    },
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
      offsiteCopyVerified: true,
      verifiedAt: "2026-10-03T18:35:00.000Z",
      restoreTestedAt: "2026-10-03T18:30:00.000Z",
      restoreEnvironment: "RESTORE_TEST_LOCAL",
      restoredApplicationChecksPassed: true,
      walletReconciliationPassed: true,
      storageReconciliationPassed: true,
      tenantIsolationPassed: true,
      restoreEvidenceSha256: "c".repeat(64),
      offsiteEvidenceRef: "OFFSITE-20261003-0001",
      applicationEvidenceRef: "APPRECOVERY-20261003-0001",
      tenantIsolationEvidenceRef: "TENANTISO-20261003-0001",
    },
  };
}

it("requires only tables actually introduced by a contiguous source ledger, including MFA at 0032",()=>{
  const baseline=CURRENT_MIGRATION_LEDGER.slice(0,19);
  expect(requiredDrTables(baseline)).toContain("session_presence");
  expect(requiredDrTables(baseline)).not.toContain("account_access_tokens");
  expect(requiredDrTables(baseline)).not.toContain("mfa_credentials");
  expect(requiredDrTables(CURRENT_MIGRATION_LEDGER)).toContain("mfa_credentials");
  expect(requiredDrTables(CURRENT_MIGRATION_LEDGER)).toEqual(DR_CRITICAL_TABLES);
  expect(requiredDrTables(CURRENT_MIGRATION_LEDGER.slice(0, 33))).not.toContain("push_subscriptions");
  expect(requiredDrTables(CURRENT_MIGRATION_LEDGER.slice(0, 34))).toContain("push_subscriptions");
  expect(requiredDrTables(CURRENT_MIGRATION_LEDGER.slice(0, 36))).not.toContain("application_cancellation_requests");
  expect(requiredDrTables(CURRENT_MIGRATION_LEDGER.slice(0, 37))).toContain("application_cancellation_requests");
  expect(()=>requiredDrTables([...CURRENT_MIGRATION_LEDGER.slice(0, 33), "0034_document_retention.sql"])).toThrow();
  expect(()=>requiredDrTables(CURRENT_MIGRATION_LEDGER.filter(n => !n.startsWith("0040_")))).toThrow();
  expect(()=>requiredDrTables([...CURRENT_MIGRATION_LEDGER, "0043_unknown.sql"])).toThrow();
  expect(()=>requiredDrTables([...baseline,baseline[0]!])).toThrow();
  expect(()=>requiredDrTables(CURRENT_MIGRATION_LEDGER.slice(1))).toThrow();
});

describe("DR backup manifest", () => {
  it("classifies a complete encrypted and isolated-restore-tested manifest as VERIFIED", () => {
    const result = assessBackupManifest(verifiedManifest(), {
      environment: "PRODUCTION",
      projectRef: PRODUCTION_PROJECT_REF,
      schema: PRODUCTION_SCHEMA,
    });
    expect(result.status).toBe("VERIFIED");
    expect(result.findings).toEqual([]);
    expect(result.manifest?.source.migrationLedger).toEqual(CURRENT_MIGRATION_LEDGER);
    expect(CURRENT_MIGRATION_LEDGER[32]).toBe("0033_rule_provenance_and_bounded_history.sql");
    expect(CURRENT_MIGRATION_LEDGER.at(-1)).toBe("0043_staff_decision_uploads.sql");
  });

  it("does not call a merely-created archive VERIFIED", () => {
    const manifest = verifiedManifest();
    manifest.verification.restoreTestedAt = null;
    manifest.verification.restoreEnvironment = null;
    manifest.verification.walletReconciliationPassed = false;
    const result = assessBackupManifest(manifest, {
      environment: "PRODUCTION",
      projectRef: PRODUCTION_PROJECT_REF,
      schema: PRODUCTION_SCHEMA,
    });
    expect(result.status).toBe("CREATED");
    expect(result.findings.join(" ")).toContain("has not satisfied");
  });

  it("rejects wrong-source, unencrypted and malformed manifests", () => {
    const wrongSource = verifiedManifest();
    wrongSource.source.projectRef = "ridoyedqgiavgcwnpubq";
    expect(assessBackupManifest(wrongSource, {
      environment: "PRODUCTION",
      projectRef: PRODUCTION_PROJECT_REF,
      schema: PRODUCTION_SCHEMA,
    })).toMatchObject({ status: "INVALID" });

    const unencrypted = verifiedManifest();
    unencrypted.database.encrypted = false;
    expect(assessBackupManifest(unencrypted).findings).toContain("database backup is not marked encrypted");

    expect(assessBackupManifest({ version: 1 })).toMatchObject({ status: "INVALID" });
  });

  it("requires both wallet reference sequences when top-up requests are present", () => {
    const manifest = verifiedManifest();
    manifest.database.sequences = ["wallet_reference_seq"];
    const result = assessBackupManifest(manifest);
    expect(result.status).toBe("INVALID");
    expect(result.findings).toContain(
      "database.sequences is missing wallet_topup_reference_seq",
    );
  });

  it("refuses a restore attestation that names Production as the restore environment", () => {
    const manifest = verifiedManifest();
    manifest.verification.restoreEnvironment = "PRODUCTION";
    expect(assessBackupManifest(manifest).status).toBe("CREATED");
  });

  it("rejects impossible verification chronology and exposes reset freshness separately", () => {
    const impossible = verifiedManifest();
    impossible.verification.verifiedAt = "2026-10-03T18:10:00.000Z";
    impossible.verification.restoreTestedAt = "2026-10-03T18:30:00.000Z";
    const assessed = assessBackupManifest(impossible);
    expect(assessed.status).toBe("INVALID");
    expect(assessed.findings.join(" ")).toContain("predates the recorded restore test");

    const fresh = verifiedManifest();
    expect(backupFreshnessFindings(fresh, 24, new Date("2026-10-04T17:59:59.000Z"))).toEqual([]);
    expect(backupFreshnessFindings(fresh, 24, new Date("2026-10-04T18:00:01.000Z")).join(" "))
      .toContain("older than the allowed 24-hour");
  });
});

describe("DR restore target guard", () => {
  it("allows an explicitly named limited recovery pooler role while retaining project boundaries", () => {
    const ref = "vwixmkzgpmzgwbshzxji";
    const role = "essafaria_dr_20261007";
    const env = {
      DR_ENVIRONMENT: "RESTORE_TEST", DR_ALLOW_REMOTE_DISPOSABLE: "true",
      DR_DISPOSABLE_PROJECT_REF: ref, DR_DATABASE_ROLE: role,
      DATABASE_SCHEMA: "visa_os",
      DATABASE_URL: `postgresql://${role}.${ref}:example@aws-0-us-east-1.pooler.supabase.com:5432/postgres`,
    };
    expect(assessRestoreTarget(env)).toMatchObject({safe:true,mode:"REMOTE_DISPOSABLE",findings:[]});
    expect(assessRestoreTarget({...env,DR_DATABASE_ROLE:undefined}).safe).toBe(false);
    expect(assessRestoreTarget({...env,DR_DATABASE_ROLE:"postgres"}).safe).toBe(false);
    expect(assessRestoreTarget({...env,DR_DATABASE_ROLE:`${role}.${ref}`}).safe).toBe(false);
    expect(assessRestoreTarget({...env,DR_DISPOSABLE_PROJECT_REF:PRODUCTION_PROJECT_REF}).safe).toBe(false);
    expect(assessRestoreTarget({...env,DATABASE_URL:`postgresql://${role}.${PRODUCTION_PROJECT_REF}:example@aws-0-us-east-1.pooler.supabase.com:5432/postgres`}).safe).toBe(false);
    expect(assessRestoreTarget({...env,DATABASE_URL:`postgresql://${role}.${ref}:example@pooler.supabase.com.attacker.test:5432/postgres`}).safe).toBe(false);
  });

  it("allows only an explicitly declared local restore-test database", () => {
    expect(assessRestoreTarget({
      DR_ENVIRONMENT: "RESTORE_TEST",
      DATABASE_SCHEMA: "visa_os_restore_test",
      DATABASE_URL: "postgresql://restore:secret@127.0.0.1:5434/restore_test",
    })).toEqual({
      safe: true,
      findings: [],
      schema: "visa_os_restore_test",
      mode: "LOCAL",
    });
  });

  it("fails closed on missing explicit identity or deployed runtime", () => {
    expect(assessRestoreTarget({
      DATABASE_SCHEMA: "visa_os_restore_test",
      DATABASE_URL: "postgresql://restore:secret@127.0.0.1:5434/restore_test",
    }).safe).toBe(false);

    const deployed = assessRestoreTarget({
      DR_ENVIRONMENT: "RESTORE_TEST",
      DATABASE_SCHEMA: "visa_os_restore_test",
      DATABASE_URL: "postgresql://restore:secret@127.0.0.1:5434/restore_test",
      VERCEL_ENV: "production",
    });
    expect(deployed.safe).toBe(false);
    expect(deployed.findings.join(" ")).toContain("forbidden");
  });

  it("refuses remote targets unless explicitly disposable and never accepts the Production project", () => {
    const prodUrl = "postgresql://postgres.xgetzgixalrsmuvfthpf:secret@aws-1-us-east-1.pooler.supabase.com:6543/postgres";
    const noOptIn = assessRestoreTarget({
      DR_ENVIRONMENT: "RESTORE_TEST",
      DATABASE_SCHEMA: "visa_os_restore_test",
      DATABASE_URL: prodUrl,
    });
    expect(noOptIn.safe).toBe(false);
    expect(noOptIn.findings.join(" ")).toContain("DR_ALLOW_REMOTE_DISPOSABLE");

    const prodExplicit = assessRestoreTarget({
      DR_ENVIRONMENT: "RESTORE_TEST",
      DR_ALLOW_REMOTE_DISPOSABLE: "true",
      DR_DISPOSABLE_PROJECT_REF: PRODUCTION_PROJECT_REF,
      DATABASE_SCHEMA: "visa_os_restore_test",
      DATABASE_URL: prodUrl,
    });
    expect(prodExplicit.safe).toBe(false);
    expect(prodExplicit.findings.join(" ")).toContain("Production Supabase project");
  });
});

describe("exact hosted recovery histories", () => {
  const additions = ["0034_document_retention.sql", "0035_legal_document_kinds.sql"];
  const current = [...CURRENT_MIGRATION_LEDGER, ...additions].sort();
  const registration = current.slice(0, -1);
  const before = registration.slice(0, -1);
  const evidence = ["document_retention_policy", "document_retention_case_events", "document_retention_receipts", "legal_acceptances"];

  it("requires all four extra tables and the original set through 0041, 0042 and 0043", () => {
    expect(before).toHaveLength(39);
    expect(registration).toHaveLength(40);
    expect(current).toHaveLength(41);
    for (const history of [before, registration, current]) {
      const required = requiredDrTables(history);
      expect(new Set(required)).toEqual(new Set([...DR_CRITICAL_TABLES, ...evidence]));
      const manifest = verifiedManifest();
      manifest.source.migrationLedger = history;
      manifest.database.rowCounts.schema_migrations = history.length;
      expect(assessBackupManifest(manifest).status).toBe("INVALID");
      for (const table of evidence) manifest.database.rowCounts[table] = 0;
      expect(assessBackupManifest(manifest).status).toBe("VERIFIED");
      delete manifest.database.rowCounts.legal_acceptances;
      expect(assessBackupManifest(manifest).status).toBe("INVALID");
    }
  });

  it("refuses incomplete, substituted, extra and duplicate migrations in these histories", () => {
    for (const n of [...additions, "0034_staff_web_push.sql", "0035_staff_push_access_hardening.sql",
      "0040_agency_registration_email_once.sql", "0041_application_cancellation_requests.sql", "0042_registration_guard_privileges.sql"]) {
      expect(() => requiredDrTables(current.filter(value => value !== n))).toThrow();
    }
    for (const history of [before, registration, current]) {
      expect(() => requiredDrTables([...history, "0036_extra.sql"])).toThrow();
      expect(() => requiredDrTables([...history, "0043_future.sql"])).toThrow();
      expect(() => requiredDrTables([...history, history[0]!])).toThrow();
      expect(() => requiredDrTables(history.map(value => value === additions[0] ? "0034_not_the_same.sql" : value))).toThrow();
    }
  });
});

describe("wallet disaster-recovery reconciliation", () => {
  const agencies = [{ id: "agency-a", balance: "1250.00" }];
  const ledger = [
    {
      id: "tx-1",
      reference: "WLT-2026-000001",
      agencyId: "agency-a",
      applicationId: null,
      type: "CREDIT",
      amount: "1500.00",
      balanceBefore: "0.00",
      balanceAfter: "1500.00",
      createdAt: "2026-10-03T10:00:00.000Z",
    },
    {
      id: "tx-2",
      reference: "WLT-2026-000002",
      agencyId: "agency-a",
      applicationId: "app-1",
      type: "APPLICATION_CHARGE",
      amount: "250.00",
      balanceBefore: "1500.00",
      balanceAfter: "1250.00",
      createdAt: "2026-10-03T10:01:00.000Z",
    },
  ];

  it("accepts a continuous immutable ledger whose tail equals the current balance", () => {
    expect(reconcileWalletSnapshot(agencies, ledger, []).ok).toBe(true);
  });

  it("checks simultaneous entries by immutable wallet reference, independent of UUID or input order", () => {
    const credit = { ...ledger[0]!, id: "tx-z" };
    const charge = { ...ledger[1]!, id: "tx-a", createdAt: credit.createdAt };
    for (const rows of [[charge, credit], [credit, charge]]) {
      expect(reconcileWalletSnapshot(agencies, rows, []).ok).toBe(true);
    }

    // Arithmetic is valid on each row, but the credit never reaches the next opening balance.
    const gap = { ...charge, balanceBefore: "1400.00", balanceAfter: "1150.00" };
    const result = reconcileWalletSnapshot([{ id: "agency-a", balance: "1150.00" }], [gap, credit], []);
    expect(result.ok).toBe(false);
    expect(result.findings.join(" ")).toContain("ledger chain breaks");
  });

  it("keeps timestamps primary even if references arrive out of order", () => {
    const credit = { ...ledger[0]!, reference: ledger[1]!.reference };
    const charge = { ...ledger[1]!, reference: ledger[0]!.reference };
    expect(reconcileWalletSnapshot(agencies, [charge, credit], []).ok).toBe(true);
  });

  it("detects arithmetic, chain and current-balance corruption", () => {
    const broken = ledger.map((row) => ({ ...row }));
    broken[1]!.balanceBefore = "1400.00";
    broken[1]!.balanceAfter = "1150.00";
    const result = reconcileWalletSnapshot(agencies, broken, []);
    expect(result.ok).toBe(false);
    expect(result.findings.some((finding) => finding.includes("ledger chain breaks"))).toBe(true);
    expect(result.findings.some((finding) => finding.includes("current balance differs"))).toBe(true);
  });

  it("detects duplicate application charges and duplicate human references", () => {
    const duplicate = {
      ...ledger[1]!,
      id: "tx-3",
      balanceBefore: "1250.00",
      balanceAfter: "1000.00",
    };
    const result = reconcileWalletSnapshot([{ id: "agency-a", balance: "1000.00" }], [...ledger, duplicate], []);
    expect(result.ok).toBe(false);
    expect(result.findings.some((finding) => finding.includes("duplicate wallet reference"))).toBe(true);
    expect(result.findings.some((finding) => finding.includes("more than one APPLICATION_CHARGE"))).toBe(true);
  });

  it("detects processed top-ups without their linked credit evidence", () => {
    const result = reconcileWalletSnapshot(agencies, ledger, [{
      id: "top-1",
      reference: "TOP-2026-000001",
      agencyId: "agency-a",
      status: "PROCESSED",
      walletTransactionId: "missing-tx",
    }]);
    expect(result.ok).toBe(false);
    expect(result.findings.join(" ")).toContain("no existing linked wallet transaction");
  });
});

describe("database/storage disaster-recovery reconciliation", () => {
  it("accepts matching references and object inventory", () => {
    const result = reconcileStorageSnapshot(
      [
        { id: "doc-1", kind: "DOSSIER_DOCUMENT", key: "visa-documents/app-1/doc-1", expectedSizeBytes: 100 },
        { id: "top-1", kind: "TOPUP_RECEIPT", key: "topup-proofs/a/t/r.pdf", expectedSizeBytes: 50 },
      ],
      [
        { key: "visa-documents/app-1/doc-1", sizeBytes: 100 },
        { key: "topup-proofs/a/t/r.pdf", sizeBytes: 50 },
      ],
    );
    expect(result).toMatchObject({ ok: true, missingObjects: 0, orphanObjects: 0 });
  });

  it("raises a critical finding for missing official decision or receipt evidence", () => {
    const result = reconcileStorageSnapshot(
      [{ id: "decision-1", kind: "OFFICIAL_DECISION", key: "visa-documents/app-1/decision-1", expectedSizeBytes: 42 }],
      [],
    );
    expect(result.ok).toBe(false);
    expect(result.findings).toContain("CRITICAL_DOCUMENT_MISSING: OFFICIAL_DECISION decision-1");
  });

  it("detects size/version mismatch and orphan objects without inventing recovery", () => {
    const result = reconcileStorageSnapshot(
      [{ id: "doc-1", kind: "DOSSIER_DOCUMENT", key: "k1", expectedSizeBytes: 100 }],
      [{ key: "k1", sizeBytes: 90 }, { key: "orphan", sizeBytes: 20 }],
    );
    expect(result.ok).toBe(false);
    expect(result.findings.some((finding) => finding.includes("VERSION_OR_SIZE_MISMATCH"))).toBe(true);
    expect(result.findings).toContain("ORPHAN_BLOB: orphan");
  });

  it("excludes one-hour request staging blobs from durable orphan classification", () => {
    const result = reconcileStorageSnapshot(
      [{ id: "doc-1", kind: "DOSSIER_DOCUMENT", key: "visa-documents/app/doc", expectedSizeBytes: 10 }],
      [
        { key: "visa-documents/app/doc", sizeBytes: 10 },
        { key: "pending-request/agency/user/attempt/type/0", sizeBytes: 1234 },
      ],
    );
    expect(result.ok).toBe(true);
    expect(result.orphanObjects).toBe(0);
    expect(result.ephemeralObjects).toBe(1);
    expect(result.ephemeralBytes).toBe(1234);
    expect(result.objectsChecked).toBe(1);
  });
});

describe("approved VFS registries for disaster recovery", () => {
  const before = vfsReview.registryNames;
  const after = [...before, ...Object.keys(vfsReview.pendingInOrder)];
  it("uses the 41 active names including both 0034/0035 pairs, then the exact 45", () => {
    const root = readdirSync(resolve("migrations")).filter(n => n.endsWith(".sql"));
    const candidates = readdirSync(resolve("migrations/candidates")).filter(n => n.endsWith(".sql"));
    const vfs = readdirSync(resolve("migrations/vfs-china")).filter(n => n.endsWith(".sql"));
    expect(root.sort()).toEqual(CURRENT_MIGRATION_LEDGER);
    expect([...root, ...candidates, ...vfs].sort()).toEqual([...after].sort());
    expect(before).toHaveLength(41);
    expect(before.at(-1)).toBe("0043_staff_decision_uploads.sql");
    expect(after).toHaveLength(45);
    const required = requiredDrTables(before);
    expect(required).toHaveLength(48);
    expect(required).toContain("application_cancellation_requests");
    expect(required).toContain("push_subscriptions");
    expect(required).toContain("document_retention_receipts");
    expect(required).toContain("legal_acceptances");
    expect(required).not.toContain("vfs_china_bindings");
    expect(requiredDrTables([...after].reverse())).toHaveLength(51);
    expect(requiredDrTables(after)).toEqual(expect.arrayContaining([
      "vfs_china_bindings", "vfs_china_mail_events", "passport_mrz_evidence",
    ]));
    expect(requiredDrTables(root)).toEqual(DR_CRITICAL_TABLES);
  });
  it("rejects duplicates, gaps, unapproved scripts and partial VFS lots", () => {
    for (const ledger of [before, after]) {
      for (const entry of ledger) {
        const without = ledger.filter(name => name !== entry);
        // 40 remains a real historical boundary. It must never qualify the VFS release.
        if (ledger === before && entry === "0043_staff_decision_uploads.sql") {
          expect(requiredDrTables(without)).not.toContain("vfs_china_bindings");
        } else {
          expect(() => requiredDrTables(without)).toThrow();
        }
        expect(() => requiredDrTables([...without, entry.slice(0, 5) + "unapproved.sql"])).toThrow();
        expect(() => requiredDrTables([...ledger, entry])).toThrow();
      }
    }
    expect(() => requiredDrTables([...before.slice(0, 18), "0019_other.sql"])).toThrow();
    expect(() => requiredDrTables([...after, "0043_unknown.sql"])).toThrow();
    for (let mask = 1; mask < 15; mask++) {
      const subset = after.slice(before.length).filter((_, i) => mask & (1 << i));
      expect(() => requiredDrTables([...before, ...subset])).toThrow();
    }
  });
  it("requires row counts for every new table at the correct release boundary", () => {
    for (const ledger of [before, after]) {
      const manifest = verifiedManifest();
      manifest.source.migrationLedger = ledger;
      manifest.database.rowCounts = Object.fromEntries(requiredDrTables(ledger).map(key => [key, 1]));
      manifest.database.rowCounts.schema_migrations = ledger.length;
      expect(assessBackupManifest(manifest).status).toBe("VERIFIED");
      const wrongSize = structuredClone(manifest);
      wrongSize.database.rowCounts.schema_migrations = ledger.length - 1;
      expect(assessBackupManifest(wrongSize).status).toBe("INVALID");
      for (const key of requiredDrTables(ledger)) {
        const changed = structuredClone(manifest);
        delete changed.database.rowCounts[key];
        expect(assessBackupManifest(changed).status).toBe("INVALID");
      }
    }
  });
});
