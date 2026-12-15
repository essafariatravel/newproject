# Smart Application Rules — phase I/II foundation (15 Dec 2026)
Base production commit: 73ceadbfb696c57d04433c0d44f5c5277acf9a03. No production write or migration in this phase.
## Audit findings
- Individual request wizard and group wizard have no date-of-birth field. API agency requests currently does not forward DOB. RequestTraveller and applicants schema already support DOB, but must be wired safely in individual and group payloads.
- requests.ts creates SUBMITTED applications atomically, with no server-side draft row in this flow. A durable, agency-bound draft creation timestamp is needed before using creation date for age; client timestamps are untrusted. Current pending upload staging is not a draft and expires after one hour.
- requests.ts resolves static catalogue requirements and snapshots checklist items on submission; both individual and group commit paths recheck the static catalogue. Extend resolution per applicant and preserve historical snapshots in the existing visa_rule_snapshot field; check all alternative submission/edit paths before enabling.
- request-uploads.ts permits only document types in the static visa requirements. Conditional staging must validate against trusted draft scope and resolved logical slots, not blindly allow extra types. Existing 2 MB limit, max three files per type and tenant isolation must be preserved.
- Production catalogue: five standard requirements verified (passport, photo, criminal record, employment/RC, bank statement). Existing active document codes for birth certificate, family record, financial sponsorship and school certificate can be reused. Five distinct parental ID/authorization slots must be provisioned after schema/config review; logical codes in this phase are not database IDs.
## Foundation
Pure resolver + typed conditional policy for China first application only. Age uses civil date of creation, with March 1 convention for Feb 29 in nonleap years (explicit implementation choice; confirm before activation). Validates facts, owner, school, two authorization modes, family exceptions. Does not trust or validate actual files, implement waivers, or permit submission. No rule activation in production.
## Release gates remaining
1. Design persisted draft/creation anchor and per-applicant fact schema with tenant-bound access, privacy, and backward compatibility. Explicit migration approval before execution. Confirm existing draft and historical paths.
2. Wire applicant DOB and conditional UI/API on both individual/group, trusted staging and atomic validation, snapshot; enforce allowed formats, ownership, expiration, no cross-agency reuse. Confirm new document codes and localization.
3. Implement guardian/family reuse only with explicit confirmation and verified subject/scope, no silent file sharing; preserve uploads on edits.
4. Staff filters, authorized waivers with immutable audit, family exception hard block (not waivable), notifications with deduplication.
5. Admin versioned rule editor with restricted typed operators, schema validation, conflict detection, simulations, role authorization, audit and rollback; templates require ESSAFARIA content approval.
6. Full integration, tenant isolation, pricing, historical integrity, mobile/RTL, authenticated UI qualification before any production promotion.
