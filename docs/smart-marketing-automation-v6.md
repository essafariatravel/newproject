# Smart Marketing Automation V6 — delivery and qualification plan

Baseline: verified Production d1adf59daba86c15df0358b8ce554d12773c9513 (release/production, Vercel dpl_9F9TXmMjD9oUNJ41CjQt2MybuKUv). Work only on codex/essafaria-autonomous-completion-marketing-v6. Prior V6 branch retained for history; never publish it. Compare to the live alias before any release; no divergence or missing integrity tests accepted. No production promotion, database migration, paid service or marketing sends as part of this development. Existing V5.1 template and consent/frequency rules remain authoritative.

## Delivery stages
1. Audit current marketing preferences, suppression audit events, unsubscribe route, source imports and production deployment.
2. Pure suppression preflight: preserve all historical exclusions; reject missing, stale, incomplete or invalid evidence. Current default live-evidence freshness is 15 minutes, a conservative proposed technical threshold, not a consent rule.
3. Gmail read-only transport: authenticate approved account, incremental history with complete pagination, detect 404 gaps. Connect a least-privilege OAuth credential provider through an explicitly authorized setup; never reuse ChatGPT connector credentials. Establish verified initial baseline and durable history cursor, classify actual DSN MIME provenance, detect explicit opt-outs in replies including languages FR/EN/AR, review ambiguous requests, preserve exclusions even if messages are deleted. On history gap, reconcile full available mailbox with durable prior evidence; if coverage of missing events cannot be established, block. No synthetic success.
4. Mailsuite: qualify an official authorized export/API/webhook, including complete unsubscribes and hard bounces and old links that remain usable. Official help documents UI export and suppression; no supported automated API has been established. Do not reverse-engineer private endpoints, scrape authenticated sessions, or treat disabling the extension as removing old obligations. Existing manual fallback remains available. If no official route, request provider support or owner decision on supported migration path, preserving legacy opt-outs indefinitely. A fresh manual import alone does not qualify automatic mode.
5. Central registry: reuse marketing_preferences / MARKETING_EMAIL_SUPPRESSED append-only records and advisory transaction lock. Maintain separate source checkpoints, provenance, complete coverage, idempotency and failed attempts. Never store message bodies, raw addresses or secrets in audit metadata. Do not drop prior suppressions when a snapshot is empty. Confirm storage/retention design before any production write.
6. Sync Center: show manual vs verified provider, missing/stale/partial/failed status, last attempted and last successful observations, counts only; FR/EN/AR and RTL. Initial UI intentionally reports unqualified mode.
7. Campaign orchestration: current automation remains read-only against production and sends only via authorized Gmail connector. Integrate qualified evidence via authorized access, validate current consent/source/date/hash, active/approved role, frequency across known campaigns, destination preferences, historical messages, suppressions, links, V5.1 assets and HTML+text before every lot. Uncertain send must reconcile actual sent folder before retry. Do not add a second sending engine.
8. Quality: unit tests, TypeScript, lint, build, existing marketing preference/onboarding tests, security checks, fixtures only in preview, inspect actual deployment SHA and no production mutation. Test provider errors, wrong account, history gaps, repeated cursor, stale evidence, partial source, duplicate send, concurrent opt-out, permanent bounce, ambiguous reply, tokens and mobile/RTL. Preview read-only; live source qualification only with explicit authorized credentials and no test writes/sends to real recipients.
9. Release gate: all source coverage proven, no unresolved safety defects, verified no-extra-cost constraints, owner approvals for any account connection or change to production write policy, tested rollback plan. Do not publish if either source remains unqualified.

## Intervention policy
Routine development and testing may continue without editorial approval. Escalate only real blockers: required provider authorization, undocumented provider integration, unavailable permission, billable resources, migration or production release scope. Never ask the owner to do daily imports as the target architecture; do not promise autonomy until source coverage is verified.

## Current implementation
- marketing-sync-v6.ts: pure evidence, pagination and fail-closed suppression kernel.
- marketing-gmail-reader-v6.ts: read-only transport and narrow structured DSN classifier; not a qualified live provider.
- marketing page: read-only multilingual diagnostics for existing manual imports.
- Unit tests in tests/marketing-sync-v6.test.ts and tests/marketing-gmail-reader-v6.test.ts.
- Tests/build/deployment status must be verified separately. No new scheduled job or production writes implemented.


### Recovery contract
The pure `marketing-sync-recovery-v6.ts` module preserves historical exclusions, never advances a checkpoint after a failed/partial scan, rejects backwards Gmail history IDs and stale/manual evidence, and distinguishes retry, reconciliation, authorization and review. Tests are required by the build. This is not a persistent provider connection: no live OAuth credential, durable storage, source coverage or delivery authorization has been established. A provider failure makes the current evidence unavailable even if the prior snapshot is still fresh. No automated writes or sends.


Updated baseline 2026-12-06: 3378ef99dbe101fecbfb3cd5ce385223e27862d2 (Growth OS 2027). Preserve all Growth tests and Feature Integrity checks; no promotion authorized for V6.
