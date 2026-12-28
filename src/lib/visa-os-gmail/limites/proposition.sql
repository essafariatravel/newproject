-- Manual release only. This file is deliberately outside automatic migrations.
-- Run twice on disposable PostgreSQL before using the audited production role.
-- No reference or grant to the business schema or to the Preview schema.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '12s';
SELECT pg_advisory_xact_lock(1447646017,20261228);
CREATE SCHEMA IF NOT EXISTS visa_os_mail AUTHORIZATION CURRENT_USER;
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_namespace WHERE nspname='visa_os_mail'
    AND pg_get_userbyid(nspowner)=current_user)
    OR current_user IN ('anon','authenticated','service_role') THEN
    RAISE EXCEPTION 'MAIL_OWNER_REQUIRED';
  END IF;
END $guard$;
REVOKE ALL ON SCHEMA visa_os_mail FROM PUBLIC;

CREATE TABLE IF NOT EXISTS visa_os_mail.portal_send_reservations (
  event_id uuid PRIMARY KEY CHECK (event_id <> '00000000-0000-0000-0000-000000000000'::uuid),
  reserved_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX IF NOT EXISTS portal_send_reservations_time_idx
  ON visa_os_mail.portal_send_reservations (reserved_at);

-- A persistent watermark. A redeploy never scans old registrations or cases.
-- The independent hold is also checked inside the final pre-submit transition.
CREATE TABLE IF NOT EXISTS visa_os_mail.control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  hold boolean NOT NULL DEFAULT true,
  reminders boolean NOT NULL DEFAULT false,
  last_tick_at timestamptz,
  ticks bigint NOT NULL DEFAULT 0
);
INSERT INTO visa_os_mail.control(singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS visa_os_mail.first_submissions (
  agency_id uuid PRIMARY KEY,
  application_id uuid UNIQUE NOT NULL
);

-- Identifiers are opaque. No recipient addresses, message text, attachment,
-- public URLs or plaintext access tokens. An invitation and its reminder
-- have distinct event IDs. A retry retains both the event ID and reservation.
CREATE TABLE IF NOT EXISTS visa_os_mail.outbox (
  event_id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN (
    'REGISTRATION_RECEIVED','REGISTRATION_ACTIVATION','ACTIVATION','PASSWORD_RESET',
    'ACCOUNT_READY','PASSWORD_CHANGED','APPLICATION_SUBMITTED','FIRST_SUBMISSION',
    'MESSAGE_POSTED','APPLICATION_DECISION','DOCUMENT_REQUESTED','CANCELLATION_APPROVED',
    'CANCELLATION_REFUSED','WALLET_TOPUP_DECIDED','TOPUP_REQUESTED','VISA_READY',
    'MISSING_DOCUMENTS','REFUND_CREDITED','ACTIVATION_REMINDER')),
  source_id uuid NOT NULL,
  scope_id uuid,
  agency_id uuid,
  recipient_id uuid NOT NULL,
  address_tag text NOT NULL CHECK (address_tag ~ '^[a-f0-9]{64}$'),
  credential_version integer,
  sealed_link text CHECK (sealed_link ~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{58}\.[A-Za-z0-9_-]{22}$'),
  parent_id uuid REFERENCES visa_os_mail.outbox(event_id),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  due_at timestamptz NOT NULL,
  available_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'ready' CHECK (state IN
    ('ready','leased','submitting','accepted','cancelled','failed','uncertain')),
  attempts int NOT NULL DEFAULT 0 CHECK (attempts>=0),
  bundle_id uuid,
  lease_id uuid,
  lease_until timestamptz,
  reserved boolean NOT NULL DEFAULT false,
  outcome text CHECK (outcome ~ '^[a-z_]{2,40}$'),
  finished_at timestamptz,
  CHECK ((lease_id IS NULL)=(lease_until IS NULL)),
  CHECK ((state IN ('leased','submitting'))=(lease_id IS NOT NULL)),
  CHECK (sealed_link IS NULL OR kind IN ('ACTIVATION','REGISTRATION_ACTIVATION','PASSWORD_RESET','ACTIVATION_REMINDER')),
  CHECK (kind='REGISTRATION_RECEIVED' OR agency_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS outbox_pending ON visa_os_mail.outbox(available_at,event_id) WHERE state='ready';
CREATE INDEX IF NOT EXISTS outbox_expiry ON visa_os_mail.outbox(lease_until) WHERE state IN ('leased','submitting');
CREATE INDEX IF NOT EXISTS outbox_bundle ON visa_os_mail.outbox(bundle_id);
CREATE INDEX IF NOT EXISTS outbox_due_documents ON visa_os_mail.outbox(scope_id,recipient_id,due_at)
  WHERE state='ready' AND kind='MISSING_DOCUMENTS';
CREATE UNIQUE INDEX IF NOT EXISTS outbox_one_receipt ON visa_os_mail.outbox(source_id,recipient_id)
  WHERE kind IN ('FIRST_SUBMISSION','APPLICATION_SUBMITTED');

REVOKE ALL ON ALL TABLES IN SCHEMA visa_os_mail FROM PUBLIC;
DO $acl$
DECLARE
  api_role text;
  rel text;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA visa_os_mail FROM %I',api_role);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA visa_os_mail FROM %I',api_role);
  END LOOP;
  FOREACH rel IN ARRAY ARRAY['portal_send_reservations','first_submissions','control','outbox'] LOOP
    IF NOT EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='visa_os_mail' AND c.relname=rel AND c.relkind='r' AND pg_get_userbyid(c.relowner)=current_user)
    THEN RAISE EXCEPTION 'MAIL_TABLE_OWNER_REQUIRED'; END IF;
    EXECUTE format('ALTER TABLE visa_os_mail.%I ENABLE ROW LEVEL SECURITY',rel);
    EXECUTE format('ALTER TABLE visa_os_mail.%I FORCE ROW LEVEL SECURITY',rel);
    IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='visa_os_mail' AND tablename=rel AND policyname='server_read') THEN
      EXECUTE format('CREATE POLICY server_read ON visa_os_mail.%I FOR SELECT TO CURRENT_USER USING (true)',rel);
      EXECUTE format('CREATE POLICY server_append ON visa_os_mail.%I FOR INSERT TO CURRENT_USER WITH CHECK (true)',rel);
      IF rel IN ('control','outbox') THEN
        EXECUTE format('CREATE POLICY server_progress ON visa_os_mail.%I FOR UPDATE TO CURRENT_USER USING (true) WITH CHECK (true)',rel);
      END IF;
    END IF;
  END LOOP;
END $acl$;
-- Explicit grants document the server's required write subset. The project
-- connects as its owner. Never grant these permissions to a Data API role.
GRANT USAGE ON SCHEMA visa_os_mail TO CURRENT_USER;
GRANT SELECT, INSERT(event_id) ON visa_os_mail.portal_send_reservations TO CURRENT_USER;
GRANT SELECT, INSERT(agency_id,application_id) ON visa_os_mail.first_submissions TO CURRENT_USER;
GRANT SELECT, UPDATE(last_tick_at,ticks) ON visa_os_mail.control TO CURRENT_USER;
GRANT SELECT, INSERT, UPDATE ON visa_os_mail.outbox TO CURRENT_USER;
COMMIT;
