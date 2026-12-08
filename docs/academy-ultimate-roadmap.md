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
