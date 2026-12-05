# Smart Agency Activation

Internal workspace: /admin/agency-growth. Accessible to ADMIN and SUPER_ADMIN without a tenant identity, subject to existing permission checks. No public route, new dependencies, schema changes, cron, SMTP or automatic messages.

## Definitions
- Acquisition: pending, under-review and additional-information partnership registrations, separately from accounts.
- Activation: active agency accounts with zero actually submitted applications. Drafts are excluded. Distinguishes missing users, pending activation, recent accounts and onboarding needs.
- Conversion: exactly one submitted application, last submitted less than 60 elapsed days ago.
- Retention: two or more submitted applications, last submitted less than 60 elapsed days ago.
- Reactivation: one or more submitted applications, latest submission at least 60 elapsed days ago.
- Review: inconsistent submission timestamps or counts. Closed/suspended accounts are excluded.
- Conversion metrics are account-record metrics, not deduplicated commercial entities; cancellations/refusals remain historical submissions.
- Acquisition target: 100 account records. Not evidence of 100 unique commercial partners.

## Manual follow-up
Records use the existing audit table (agency_growth entity, three whitelisted event types, channel only). The agency row is locked for writes; opt-out is sticky and a contact logged within seven days blocks another contact entry. No email is sent. An opt-out in this workspace is not a global Mailsuite suppression list. Confirm external permission and suppression before any actual outreach. External campaign history (including the previously sent campaign) is not imported or attributed. The metrics describe only the manual journal.

## Release checklist
Confirm the exact currently serving Production source and rebase these additive changes onto it if needed. Run existing typecheck/lint/build/tests using isolated test data, verify the new route in FR/EN/AR (including RTL and mobile), deny direct route and action access from agency accounts and non-admin roles, verify pending registration/active agency segmentation, confirm submitted_at-based counts, test duplicate contact and opt-out transactions concurrently, verify audit rows and absence of messages, then use the existing guarded release process. Do not deploy from an unverified base.

## V2
The workspace excludes only high-precision suspected test patterns from headline metrics. Flagged records remain reviewable and are never deleted or suspended. Scores are explainable workload priorities, not credit or revenue predictions and never authorization to contact. Campaign import accepts the 93-record private Gmail export for the 5 December onboarding campaign. Verify without writes on Preview; only SUPER_ADMIN may import on the explicitly identified Production schema. An exact unique email match against all accounts (including suspended accounts) is required; ambiguous, unmatched, test and conflict rows are reported separately. Serializable transactions and campaign/agency locks protect idempotency; original sentAt is separate from audit import time. No mail body or recipient address is persisted in the campaign audit metadata. Do not commit the export to Git. Re-importing the same manifest must not add events. The timeline shows recorded and historical dates. The campaign counters measure first submissions strictly after contact, including provisional 7/30-day observation windows; they do not prove causation, delivery, opening, or consent. Manual journal writes are disabled in Preview. No migrations, SMTP or automatic outreach.

The canonical 93-entry manifest is SHA-256 pinned on the server; altered, incomplete, or substituted exports are rejected. The actual export remains private and separate from the repository. The initial campaign is an intentionally fixed cohort, not a generic email-marketing sender.

## V3
Network, Campaigns and Data Quality have separate URL-addressable views. The network uses compact metrics, actionable/waiting/opt-out queues, stable sorting and a slim table. Narrow gate-timestamp agency fixture detection is used across metrics and imports; no records are deleted. Campaign conversion metrics remain unmeasured until contacts are imported. Account activity (creation, first/last submission, sign-in) is separated from communication history. Preview remains read-only for commercial journal and import. No new migrations or outgoing messages.

## Release qualification follow-up
Fixed contrast against the inherited dark staff table header, flagged the narrow gate-timestamp Conc fixture, and retained existing consolidated release feature gates and local document asset preparation for the exact commercial release branch. No arbitrary branches enabled; Production database schema guard unchanged. Verify the complete build, protected Preview access, and Production environment configuration before promotion.
