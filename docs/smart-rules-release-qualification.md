# Smart Rules — release qualification checklist (candidate only)
Production remains unchanged. The feature flags remain off and schema proposal is not applied. Do not treat unit tests, simulator or a READY build as authenticated transaction qualification.
## Implemented candidate
- China first application only, same catalogue price; original legacy path guarded when isolated submission flag is enabled. Native booking entry links to the conditional draft page only under that flag.
- Immutable server creation date, draft/member revisions, private candidate storage, group and individual transaction, historical companion snapshot, receipt idempotency.
- Explicit reuse of family record and parental IDs within the same draft; no cross-profile reuse or bank/guardian sharing. Authorization and personal documents never shared.
- Staff minor/adult view and audited, revocable complementary document waivers; no core identity waiver or family-exception bypass. Staff permissions enforced in service layer.
- SUPER_ADMIN JSON candidate simulator with finite age/family cases; no database publication or active policy replacement. Templates FR/AR in docs as unapproved drafts.
## Non-negotiable gates
1. Owner explicit migration approval and capacity/privacy review; SQL in migrations/proposals is not auto-applied. Check exact candidate SQL in isolated database; no production DDL from preview.
2. Validate actual configured storage provider. Candidate atomic commit supports DB storage only, never silently changes provider; if Supabase Storage configured, implement storage journal parity and qualify.
3. Run authenticated fixtures: minor/adult, no school, joint/separate authorization, exceptional family block, correction, mixed group, insufficient funds, transaction fault rollback, concurrency/idempotency, inter-agency denial, staff waiver/revoke/audit, family reuse, document review/download. Confirm native UI in FR/EN/AR mobile/RTL.
4. Implement durable expiry cleanup, scoped cross-profile reuse with verified subjects, full policy publication/version migration, approved template download, missing-piece notification preferences and dedup, complete production rollout guard. Preserve existing dossiers.
5. Enable only isolated test flags after approval; qualify then stage production through existing release controls. No production promotion currently permitted.
