/**
 * Build-time database safety policy.
 *
 * Branches listed here may be built as Vercel Previews, but the build itself
 * must never apply migrations, seed data, or run bootstrap DB verification.
 * Database changes for these branches are handled explicitly outside build.
 */
export const AUTOMATIC_DATABASE_CHANGE_PROTECTED_BRANCHES = [
  "release/essafaria-auth-security-20261112",
  "preprod/essafaria-final-hardening",
  "release/final-rc-consolidation",
  "security/pre-codex-gate-2026-10-03",
  "design/essafaria-northstar",
  "codex/essafaria-premium-redesign",
  "codex/essafaria-product-excellence",
  "release/essafaria-rc-2026-09",
  // Release assembly is intentionally migration-free until explicitly approved.
  "arena/01a107e1-newproject",
  "release/final-assembly-2026-10-04",
  // SEO Preview must never run migrations against a configured Supabase DB.
  "seo/from-live-production-2026-11-09",
  "seo/agency-content-2026-11-09",
  "seo/v1-2-deep-2026-11-09",
  "seo/editorial-evidence-20261112",
  "seo/gsc-verified-lastmod-20261114",
  "seo/legal-metadata-from-gsc-20261114",
  "seo/b2b-algeria-relevance-20261118",
  "design/agency-identity-home-20261118",
  "seo/v2-algeria-20261124",
  "seo/v2-live-production-20261124",
  "seo/v2-resources-20261124",
  "seo/production-recovery-20261126",
  "seo/mobile-performance-20261126",
  // Agency UX branch: no migration or seed even without environment overrides.
  "codex/agency-experience-2-0-preview-20261124",
  "codex/phase2a-intelligent-core-20261126",
  "codex/phase2c-document-intelligence-20261126",
  "codex/smart-agency-activation-20261205",
  "codex/auth-deployment-resilience",
  "codex/growth-os-ultimate-final-20261206",
  "codex/smart-academy-ultimate-20261208",
  // VFS integration and review builds never write to the database.
  "feature/vfs-china-email-import-20261119",
  "fix/vfs-china-mail-round-robin-20261123",
  "codex/vfs-china-production-review-20261221",
  "codex/vfs-china-integrated-38ba43c-20261221",
  "codex/vfs-pilote-controle-20261223",
  "codex/vfs-china-production-20261228",
] as const;

export function automaticDatabaseChangesForbidden(branch: string | null | undefined): boolean {
  // The explicit authentication pause must never cause build-time DB writes,
  // including when Vercel has not exposed the branch's system metadata.
  if (process.env.MFA_ENFORCEMENT_ENABLED === "false") return true;
  if(process.env.ESSAFARIA_READONLY_BUILD==='true')return true;
  const ref = branch ?? "";
  if(ref.startsWith('codex/staff-administration-'))return true;
  if(ref.startsWith('codex/f030-'))return true;
  return ref.startsWith("codex/world-class-final-consolidation-") ||
    ref.startsWith("codex/urgent-hotfix-") ||
    ref.startsWith("codex/preview-mfa-enforcement-") ||
    ref.startsWith("codex/isolated-clean-preview-") ||
    ref.startsWith("codex/legal-readiness-rc-") ||
    ref.startsWith("codex/master-go-live-rc-") ||
    ref.startsWith("codex/phase2a-") ||
    ref.startsWith("codex/phase2d-") ||
    ref.startsWith("codex/essafaria-autonomous-completion-") ||
    ref.startsWith("release/essafaria-prod-candidate-") ||
    (AUTOMATIC_DATABASE_CHANGE_PROTECTED_BRANCHES as readonly string[]).includes(ref);
}
