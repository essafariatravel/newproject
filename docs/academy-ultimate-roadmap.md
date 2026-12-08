# Academy Ultimate — operational and LMS qualification
Base: live production 855ce405; isolated Academy branch. No database writes, new dependencies or production release.
## Implemented in the isolated branch
- FR/EN/AR training, search, quizzes, local progress and favourites.
- Live active catalogue read and document checklist, using existing service queries; failure state distinct from empty.
- Fictional document decisions and isolated three-step simulation, no upload or submission endpoints.
- Deep link /portal/academy?module=<known module ID> for contextual integrations.
## Phase III and IV data design (proposal only, not executable)
Separate module versions (immutable published snapshots), translations (unique module version + locale), lesson attempts (user and agency from server session), per-user progress, bookmarks, role-gated author drafts, publication audit, certificates bound to version and verified server-side assessment. Do not use device progress as evidence.
Use existing authentication, tenant enforcement and staff authorization; no agency-wide employee reporting until permission design is approved. Store only training IDs and outcomes, no customer passports, photos, messages or dossier payloads. Explicit retention/deletion and tenant isolation tests. No marketing consent coupling.
Content publication: author draft -> reviewer validation -> publish immutable version -> archive old; translations required; no raw HTML or arbitrary URLs. Catalogue remains authoritative. Recommendations first based on incomplete modules; error-based learning requires separately approved tenant-scoped aggregate data, no document content. Certificates internal ESSAFARIA only, not regulatory credentials.
## Release gates
Protected preview, test curriculum and simulation, compile, lint, authenticated browser interaction desktop/mobile and Arabic RTL, verify unavailable catalogue and permissions, ensure no wallet/application mutations, then separate production release authorization. 

## LMS candidate — gated implementation
Candidate SQL is in migrations/proposals/academy_lms_candidate.sql, not auto-run. Runtime only activates with ESSAFARIA_ACADEMY_LMS=true on the isolated Preview schema or expressly enabled local development. Production cannot enable the candidate. User identity and agency derive from the session, writes recheck account and credential generation, module writes serialize, stale versions are rejected, draft identities are replaced on save, publish requires explicit confirmation and audit in one transaction. Published content is immutable. Team summary is aggregate-only and restricted to agency administrators. Current questions are open-book self-assessment: they are not a valid competency certification. No certificate may be issued until a separately qualified server-only assessment bank is implemented. SQL/RLS/tenant tests and visual QA remain release blockers.

## Independent final assessment candidate
Eight scenarios distinct from the lesson quizzes, translations aligned, randomized question/option order, server-owned bank, server scoring, 7/8 pass mark, 20-minute expiry, three attempts per rolling 24 hours, current module versions required and checked again at submission. A private result reference is issued only upon pass. This is an internal open-book assessment, not an accredited certificate. No public verification or employee-level disclosure. The assessment candidate remains disabled until SQL and authenticated tenant-isolation tests pass.

## Ultimate Final RC — hardening
- Serialize curriculum publication against progress/assessment operations; verify a live session again inside mutation transactions. Resume an eligible live challenge without consuming another attempt; retry submitted results idempotently. Enforce deadline at UPDATE with clock_timestamp.
- Private achievement detail and printable internal record (not accreditation). A reference alone never grants access; current owner + tenant required.
- Aggregate Studio metrics, no employee-level data, no fake counters. Local knowledge retrieval across current lessons and live catalogue; no external AI calls and no invented visa rules.
- The assessment bank is in repository source: open-book only, not a confidential exam. Release requires live schema/role/tenant tests and authenticated FR/EN/AR visual QA. No DB activation, production promotion or paid service authorized in this revision.

## RC2 — native product continuity
Agency Academy uses existing --one-* token family, native PageHeader/workspace tabs, shared controls, matching 1600px operational workspace, no second shell or decorative card system. Seven primary tabs consolidated into five with contextual secondary navigation. Duplicate module index collapsed, decorative specimen removed, catalogue expansion inline, focus management and RTL logical layout, one-question-at-a-time assessment. Studio uses inventory/editor and lesson/quiz/preview tabs. Operational recommendation reads aggregate document replacement/open correction counts for the authenticated agency only; not a fault attribution, not based on private document contents. No payment, application, notification, or account mutation. Visual rendered QA remains mandatory.

## RC2 local qualification suite
Run with the existing locked dependency environment: `npx vitest run tests/academy-database-local.test.ts tests/zz-teardown.test.ts`. The suite creates only the proposed tables in the repository's disposable loopback fixture (essafaria_test, port 5434), verifies tenant isolation, revoked session, version invalidation, draft protection, assessment recovery, reference ownership and RLS, then drops its candidate objects. It must not run against Preview or Production. It is intentionally not a hosted build gate until the embedded fixture is available and the suite has actually passed. Local device progress is now namespaced by user and agency; legacy user-only browser records are not silently imported. The published revision trigger permits only removal of author/publisher identifiers, never changes to published content or state.

## Academy 5.0 candidate — learning and visa intelligence
Native workspace remains five primary tabs. Add opt-in device navigation memory, review reminders after seven days for explicitly recorded local reviews, focus mode, daily lesson rotation, objective module completion by path, catalogue comparison, recorded rule provenance, existing catalogue-change history, and an optional commercial toolkit with manual copying only. No generated visa decisions, no passenger data, no marketing sends, no new services or database migration. Local review metadata is not a certification or synced LMS state.
