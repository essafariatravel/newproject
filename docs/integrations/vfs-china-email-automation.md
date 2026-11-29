# ESSAFARIA VISA OS — VFS China Gmail integration (staged design)

## Business decision agreed

ESSAFARIA treats the **official VFS China "Online review completed" certificate**
as a completed B2B service. For a **correctly matched VISA OS application only**:
attach the PDF as the official approval document, transition through the
existing canonical APPROVED workflow, close/freeze processing time, and notify
**only** the owning agency. This is an internal business convention and must not
be described as evidence of a consular visa sticker.

## Mailbox source

- `visa@essafariavoyages.com` is an alias delivered to the connected Gmail
  account `info@essafariavoyages.com`. **Do not create a second mailbox or OAuth
  connection**. Search the connected Gmail account using the recipient alias.
- Source example: `service@visaforchina.org`,
  subject `Online review completed / 线上审核完成`, one PDF certificate attachment.
- Read-only Gmail inspection found genuine-looking messages in that connected
  mailbox. This is not by itself cryptographic authentication.
- A server-side intake adapter must verify Gmail's trusted SPF/DKIM/DMARC
  result, require the exact sender/recipient/subject and validate the PDF's
  actual text, not just its filename.

## Current Production blocker (19 November 2026)

The simple agency new-request form captures only Full Name and Nationality.
In Production, no applicant has a structured passport number; in particular
none of the 20 China requests (10 open) has it. The VFS reference/form number
is also not a structured field. The certificate's *Contact Name* is a contact,
not necessarily the traveler. **Never auto-match by contact name**.

Consequently there is currently NO safe basis to approve existing requests
from inbound certificates. Do not enable the ingestion cron or production API.

## Safe sequence to implement

1. A Staff user enters ONLY the VFS China reference on the China dossier.
   The write-once binding is unique across agencies, audited, and private.
   Migration 0036 adds the binding table; the Staff panel is gated by
   VFS_CHINA_STAFF_BINDING_ENABLED, default false.
2. The PASSPORT document (current China document type `COD-PASS`) is read
   automatically by a **locally controlled OCR worker**. Its OCR text is
   validated as ICAO 9303 TD3 MRZ: passport-number, birth-date, expiry-date
   and composite check digits. Strict parser and audited persistence sink are
   implemented; migration 0037 stores immutable OCR provenance.
   OCR providers, PDF rasterization and the ingestion worker are **not yet
   installed or activated**. No external charged OCR API was authorized.
   On any unreadable, inconsistent, or ambiguous scan, leave the dossier
   unchanged for Staff review. Never ask agency users to type a passport number.
   Reprocess existing China PASSPORT uploads in the background when the OCR
   engine is qualified; do not alter their original PDFs.
3. Backfill only matched, MRZ-verified online China requests. Unlinked
   or offline VFS mails remain untouched; no new dossier is created.
4. Keep the existing hourly Apps Script trigger for the connected mailbox. Search:
   `to:visa@essafariavoyages.com from:service@visaforchina.org subject:"Online review completed" has:attachment`.
   Read Gmail without changing labels or read state. Process at most one PDF
   per execution and keep the scan and cooldown state in Script Properties.
5. Authenticate the source with Gmail's header result. Require one PDF up to
   2 MiB and compare the reference in its name, the mail and the extracted
   certificate text. Apps Script extracts the text from a temporary Drive
   conversion and signs the complete request. Synthetic tests exercise the
   signed mail route with in-memory database and decision fixtures.
6. Resolve matching **only** against the exact Staff-bound reference AND
   OCR-verified passport in a single, non-terminal eligible China application. If missing,
   duplicate or conflicting, return `IGNORED_OFFLINE` or `REVIEW_REQUIRED`.
7. Finalize using a purpose-limited service actor with a complete audit trail
   and the existing decision transaction/transition and approved-document
   policy. Preserve document integrity, notification agency scoping and
   processing-duration freeze. The ledger has a unique Gmail message ID and
   a unique completed certificate reference. The handler checks the PDF
   SHA-256 and uses the application lock in the decision workflow.
8. Qualify Preview with `VFS_CHINA_AUTO_DECISION_ENABLED=false`. A match
   returns `MATCHED_DRY_RUN` without a decision, attachment, notification or
   ledger write. The integration and Staff controls have separate flags.

## Platform boundaries

- Gmail connector in ChatGPT does **not** automatically give Vercel server code
  a Gmail OAuth token. A separate, authorized server-side Gmail integration or
  Apps Script install must be configured by an account owner.
- Do not accept `gmailDmarcVerified` supplied by an external JSON client
  without independent authentication; it is a private trusted-input fact only.
- Do not store raw PDF text, full passport numbers, email content, or secrets in
  logs; retain only necessary audit hashes/IDs and secured official PDF.
- The two VFS Preview branch builds skip database migrations and seeding.
- See [the owner runbook](vfs-china-runbook-fr.md) for the installed script,
  authorization and Preview verification steps.

## Work implemented (Preview only)
- `src/lib/passport-mrz.ts`: ICAO checksum-verified MRZ parser.
- `src/lib/passport-ocr-evidence.ts`: server-private persistence sink; it does
  not itself perform OCR or accept public OCR text.
- `src/lib/vfs-china-bindings.ts`: Staff-only audited, unique, write-once
  VFS reference registration.
- `src/app/actions/vfs-china.ts` and Staff China dossier panel, disabled
  until the Preview/Production migration and feature flag are approved.
- `src/lib/vfs-china-certificate.ts`: matching now refuses cases where
  OCR provenance has not been established.
- Preview-only migrations 0036 and 0037 verified. Production remains on 0035.

## Activation gate
Do NOT activate auto-decisions, OCR, Gmail polling or the Staff panel in
Production until a supported OCR engine can process JPEG/PNG and scanned PDF
passport photos in the deployed environment, with no third-party transfer
unless authorized. OCR results must be tested against real redacted samples
and MRZ checks, plus idempotent recovery and workflow tests.
