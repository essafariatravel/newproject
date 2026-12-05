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
