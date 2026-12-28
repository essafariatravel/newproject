/**
 * Build entry point (Vercel and local `npm run build`).
 *
 * Guarantees:
 * - `next build` NEVER requires DATABASE_URL. Vercel Preview environment
 *   variables can be missing or scoped to other branches, and every route is
 *   dynamic with graceful database fallbacks — a missing variable must fail
 *   queries at runtime, never the build.
 * - The isolated hardening branch requires a connected Preview target and
 *   disables all database changes. Other protected branches also skip them.
 * - On ordinary Vercel PREVIEW builds only, when DATABASE_URL is present, the
 *   repository's existing idempotent migrations are applied first
 *   (ledger-guarded, advisory-lock serialized, no reset, no data deletion), so
 *   a fresh Supabase project becomes usable without anyone writing SQL.
 * - Optional demo data for Preview: runs only when ALLOW_DEMO_SEED=true, and
 *   the seed script itself still enforces its own production/remote
 *   guardrails (non-default passwords required for non-local databases).
 * - PRODUCTION builds never run migrations or seeding.
 * - Configured Preview database failures fail the deployment, rather than
 *   marking a broken login/catalogue as ready.
 */
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { assertHardeningTarget } from "./lib/hardening-policy";
import { automaticDatabaseChangesForbidden } from "./lib/build-policy";
import { consolidatedProductionEnabled, consolidatedPreviewEnabled } from "../src/lib/traveller-hub-policy";
import { configuredStorageProvider } from "../src/lib/storage-config";

function run(script: string, args: string[]): number {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: "inherit" });
  return result.status ?? 1;
}

function main(): void {
  assertHardeningTarget(process.env);
  if (run("node_modules/tsx/dist/cli.mjs", ["scripts/verify-hardening.ts"]) !== 0) process.exit(1);
  console.log(`[build] Verified storage provider: ${configuredStorageProvider()}`);
  // Dependency-free policy/EN-FR-AR verification in both Preview and Production.
  // No database connection, no session mutations, and no external service calls.
  if (run("node_modules/tsx/dist/cli.mjs", ["scripts/verify-session-inactivity.ts"]) !== 0) process.exit(1);
  if (process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production") {
    if (run("node_modules/tsx/dist/cli.mjs", ["essafaria-private-stage-readonly.mjs"]) !== 0) process.exit(1);
  }
  const isVercelPreview = process.env.VERCEL === "1" && process.env.VERCEL_ENV === "preview";
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);
  const databaseChangesForbidden = automaticDatabaseChangesForbidden(process.env.VERCEL_GIT_COMMIT_REF);

  if (databaseChangesForbidden && isVercelPreview) {
    console.log("[build] Protected Preview branch: database migrations, seeding, and bootstrap verification are disabled.");
  } else if (isVercelPreview && hasDatabaseUrl) {
    console.log("[build] Vercel Preview build with DATABASE_URL: applying migrations if any are outstanding.");
    if (run("node_modules/tsx/dist/cli.mjs", ["scripts/migrate.ts"]) !== 0) {
      console.error("[build] Migration failed. Deployment stopped; no seed will run.");
      process.exit(1);
    }
    if (process.env.ALLOW_DEMO_SEED === "true") {
      console.log("[build] ALLOW_DEMO_SEED=true: running the demo seed for this Preview database.");
      if (run("node_modules/tsx/dist/cli.mjs", ["scripts/seed.ts"]) !== 0) {
        console.error("[build] Demo seed failed. Deployment stopped.");
        process.exit(1);
      }
    }
    console.log("[build] Read-only database verification (result goes to the build log only):");
    if (run("node_modules/tsx/dist/cli.mjs", ["scripts/verify-db.ts"]) !== 0) {
      console.error("[build] Database verification failed. Deployment stopped.");
      process.exit(1);
    }
  } else if (isVercelPreview) {
    console.warn(
      "[build] Vercel Preview build WITHOUT DATABASE_URL: skipping database steps. Login will show " +
        '"Service temporarily unavailable" until DATABASE_URL is available to this branch\'s Preview ' +
        "(Vercel → Settings → Environment Variables, no branch filter), followed by a redeploy.",
    );
  }

  // Mandatory pure release contracts, including local builds and new branch names.
  for (const script of ["verify-agency-ux.ts","verify-phase2c.ts","verify-group.ts","verify-traveller-hub.ts","verify-feature-integrity.ts"]) {
    if (run("node_modules/tsx/dist/cli.mjs", ["scripts/"+script]) !== 0) process.exit(1);
  }
  const hostedProduction = process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production";
  if (hostedProduction && !consolidatedProductionEnabled()) {
    console.error("[build] Production schema/target mismatch: feature integrity gate failed.");
    process.exit(1);
  }
  if (process.env.VERCEL === "1" && (consolidatedProductionEnabled() || consolidatedPreviewEnabled())) {
    for (const script of ["prepare-local-face.mjs","prepare-local-pdf.mjs","prepare-local-analysis.mjs"]) {
      if (run("scripts/"+script, []) !== 0) process.exit(1);
    }
  }
  // The 09 mail journey starts in the staff viewer. Include only its local
  // PDF runtime on this isolated Preview, without the other document tools.
  const staffViewerPreview = process.env.VERCEL_GIT_COMMIT_REF === "codex/urgent-hotfix-staff-document-preview-20261221"
    || process.env.VERCEL_GIT_COMMIT_REF === "codex/isolated-clean-preview-gmail-20261227";
  if (isVercelPreview && staffViewerPreview) {
    if (process.env.DATABASE_SCHEMA !== "visa_os_preview") {
      console.error("[build] Staff viewer preview requires the isolated Preview schema.");
      process.exit(1);
    }
    if (!existsSync("public/document-guard/pdf-v1/bridge.mjs") && run("scripts/prepare-local-pdf.mjs", []) !== 0) process.exit(1);
    for(const file of ["bridge.mjs","build/pdf.mjs","build/pdf.worker.mjs"]) if(!existsSync("public/document-guard/pdf-v1/"+file)) throw Error("Staff PDF asset missing: "+file);
    console.log("[staff-document] Local PDF engine assets verified.");
  }
  if (run("node_modules/tsx/dist/cli.mjs", ["scripts/verify-decision-dialog.ts"]) !== 0) process.exit(1);
  if (run("node_modules/vitest/vitest.mjs", ["run","tests/coming-soon-editorial.test.ts","tests/portal-feature-policy.test.ts","tests/country-flag-assets.test.ts","tests/country-flag-v3.test.ts","tests/agency-growth.test.ts","tests/agency-growth-v2.test.ts","tests/agency-growth-v3.test.ts","tests/marketing-preferences.test.ts","tests/marketing-onboarding.test.ts","tests/marketing-intelligence.test.ts","tests/marketing-studio.test.ts","tests/growth-2027.test.ts","tests/partner-deployment-resilience.test.ts","tests/workspace-deployment-recovery.test.ts","tests/growth-excellence.test.ts","tests/academy-curriculum.test.ts","tests/academy-operational.test.ts","tests/academy-lms.test.ts","tests/academy-assessment.test.ts","tests/academy-final.test.ts","tests/academy-experience.test.ts","tests/academy-v5.test.ts","tests/academy-content.test.ts","tests/academy-resources.test.ts","tests/academy-engine.test.ts","tests/academy-professional.test.ts","tests/growth-v2.test.ts","tests/client-upload-resilience.test.ts","tests/document-preview-blob.test.ts","tests/staff-document-preview.test.ts","tests/staff-document-workspace.test.ts","tests/upload-reliability.test.ts","tests/request-upload-retry.test.ts","tests/upload-validation.test.ts","tests/topup-decision-state.test.ts","tests/marketing-sync-v6.test.ts","tests/marketing-gmail-reader-v6.test.ts","tests/marketing-sync-recovery-v6.test.ts","tests/marketing-campaign-preflight-v6.test.ts","tests/marketing-native-scope-v62.test.ts","tests/marketing-phone-consent-v7.test.ts"]) !== 0) process.exit(1);
  process.exit(run("node_modules/next/dist/bin/next", ["build"]));
}

main();
