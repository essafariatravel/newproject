# ESSAFARIA Academy V1 — release checklist

## Scope and gate
The owner validated the first design review and confirmed the LMS V1 direction. Production activation explicitly approved by owner on 2026-12-13. This release branch is based on verified Production and contains the qualified Academy candidate. Keep hosted Preview read-only, and keep LMS disabled until the target schema is explicitly approved. No new paid resources. Do not promote the design branch. Use a separate production release branch based on verified current production and review the exact diff.

## Educational release
- 8 existing platform modules + 9 professional courses in three tracks.
- 155 minutes estimated professional study; FR/EN/AR; one corrected exercise per course.
- Supplemental lessons do not alter core assessment/certificate requirements. Internal ESSAFARIA achievement is not official accreditation.
- Editorial owner reviews French, English and Arabic translations, all examples and exercise answers before public release. No destination-specific legal guidance without official dated verification.

## Database and activation sequence (operator-approved target only)
1. Inspect actual target identity, schema, migration ledger, existing objects and privileges in read-only mode; verify no partial Academy objects and sufficient quota/backup. Stop on mismatch.
2. Review candidate DDL and seed in one transaction with explicit target search_path; run only against approved isolated target first. Never use public by accident. Verify eight Academy tables, RLS enabled, no anon/authenticated grants, constraints, seed count and content equality. Preserve all existing operational data.
3. Run role/session/tenant tests, assessment draft/concurrency tests, all FR/EN/AR browser routes. Verify no catalogue/wallet/application writes. Recheck the release flag and migration manifest.
4. Prepare separate production migration and release only after explicit approval and transactional additive migration (no existing data mutation), existing restore point inventory and retained prior deployment; no fresh provider snapshot is assumed. Production enablement requires ESSAFARIA_ACADEMY_LMS=true and the exact visa_os production schema; the existing Production build gate verifies all eight private tables, immutable triggers and nine exact published seed bundles. No runtime auto-seed or auto-migration from a design build.
5. Rollback application by disabling LMS flag and restoring last verified deployment; preserve Academy progress and audit data. Never drop populated tables as routine rollback. Keep schema migration additive and verify old app compatibility.

## Operational acceptance
- User sees real course content before activation and a clear non-synchronization notice.
- LMS writes progress only with authenticated active tenant and current published version.
- Studio owner can edit the seeded professional lessons using immutable revisions.
- Content dependencies, privacy, review and assessment maintenance remain as previously qualified.
