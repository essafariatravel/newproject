import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { automaticDatabaseChangesForbidden } from "../scripts/lib/build-policy";

const plan = JSON.parse(readFileSync("docs/operations/vfs-china-review.json", "utf8")) as {
  status: string;
  registryNames: string[];
  pendingInOrder: Record<string, string>;
  automaticDecisions: boolean;
  executionAuthorized: boolean;
};
const scripts = (dir: string) => readdirSync(dir).filter(f => f.endsWith(".sql")).sort();

describe("VFS integration against the Production registry snapshot (offline)", () => {
  it("only adds the four pilot scripts to the registered set, in dependency order", () => {
    const pending = scripts("migrations/vfs-china");
    expect(plan.registryNames).toHaveLength(41);
    expect(plan.registryNames.slice(-2)).toEqual([
      "0042_registration_guard_privileges.sql", "0043_staff_decision_uploads.sql",
    ]);
    expect(scripts("migrations").filter(name => !plan.registryNames.includes(name))).toEqual([]);
    expect(pending).toEqual([
      "0036_vfs_china_reference_bindings.sql",
      "0037_passport_mrz_evidence.sql",
      "0038_vfs_china_mail_events.sql",
      "0039_vfs_china_form_number_support.sql",
    ]);
    expect(pending).toEqual(Object.keys(plan.pendingInOrder));
    const available = new Set([...scripts("migrations"), ...scripts("migrations/candidates")]);
    expect(plan.registryNames.filter(name => !available.has(name))).toEqual([]);
    for (const name of pending) {
      const bytes = readFileSync(`migrations/vfs-china/${name}`);
      expect(createHash("sha256").update(bytes).digest("hex")).toEqual(plan.pendingInOrder[name]);
      expect(bytes.includes(13)).toBe(false);
    }
  });

  it("keeps the tables private and the candidate unarmed", () => {
    const sql = Object.keys(plan.pendingInOrder).map(name => readFileSync(`migrations/vfs-china/${name}`, "utf8")).join("\n");
    for (const name of ["vfs_china_bindings", "passport_mrz_evidence", "vfs_china_mail_events"]) {
      expect(sql).toContain(`alter table ${name} enable row level security;`);
      expect(sql).toMatch(new RegExp(`revoke all privileges on (?:table )?${name} from public, anon, authenticated;`));
    }
    expect(plan.status).toBe("REVIEW_ONLY");
    expect(plan.automaticDecisions).toBe(false);
    expect(plan.executionAuthorized).toBe(false);
    const config = JSON.parse(readFileSync("vercel.json", "utf8"));
    expect(config.crons).toEqual([{ path: "/api/visa-os-mail-dispatch", schedule: "*/15 * * * *" }]);
    const gate = readFileSync("essafaria-private-stage-readonly.mjs", "utf8");
    expect(gate).toContain("assertVfsReleaseInert(process.env)");
    expect(gate).toContain("await checkMailAccess(client)");
    expect(gate).toContain("checkMailConfiguration(process.env)");
    for (const ref of [
      "codex/vfs-china-production-review-20261221",
      "codex/vfs-china-integrated-38ba43c-20261221",
      "codex/vfs-pilote-controle-20261223",
      "codex/vfs-china-production-20261228",
    ]) {
      expect(automaticDatabaseChangesForbidden(ref)).toBe(true);
      expect(config.git.deploymentEnabled[ref]).toBe(false);
    }
  });
});
