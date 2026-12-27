-- Installation unique, exclusivement en Preview. Arrêt en cas de schéma préexistant.
-- Utiliser postgres uniquement, hors des migrations automatiques de l'application.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '1500ms';
SET LOCAL statement_timeout = '8s';
DO $guard$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'PREVIEW_MAIL_OWNER_REQUIRED';
  END IF;
END;
$guard$;

CREATE SCHEMA visa_os_mail_preview AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA visa_os_mail_preview FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE visa_os_mail_preview.portal_send_reservations (
  event_id uuid PRIMARY KEY CHECK (event_id <> '00000000-0000-0000-0000-000000000000'::uuid),
  reserved_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX portal_send_reservations_time_idx
  ON visa_os_mail_preview.portal_send_reservations (reserved_at);

CREATE TABLE visa_os_mail_preview.oauth_connection (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  sealed_refresh_token text NOT NULL CHECK (octet_length(sealed_refresh_token) BETWEEN 1 AND 32768),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE visa_os_mail_preview.setup_nonce (
  nonce_hash text PRIMARY KEY CHECK (nonce_hash ~ '^([0-9a-fA-F]{64}|[A-Za-z0-9_-]{43})$'),
  expires_at timestamptz NOT NULL CHECK (isfinite(expires_at))
);
CREATE INDEX setup_nonce_expiry_idx ON visa_os_mail_preview.setup_nonce (expires_at);

REVOKE ALL ON ALL TABLES IN SCHEMA visa_os_mail_preview FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE visa_os_mail_preview.portal_send_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE visa_os_mail_preview.portal_send_reservations FORCE ROW LEVEL SECURITY;
ALTER TABLE visa_os_mail_preview.oauth_connection ENABLE ROW LEVEL SECURITY;
ALTER TABLE visa_os_mail_preview.oauth_connection FORCE ROW LEVEL SECURITY;
ALTER TABLE visa_os_mail_preview.setup_nonce ENABLE ROW LEVEL SECURITY;
ALTER TABLE visa_os_mail_preview.setup_nonce FORCE ROW LEVEL SECURITY;

CREATE POLICY reservation_read ON visa_os_mail_preview.portal_send_reservations
  FOR SELECT TO postgres USING (current_user = 'postgres');
CREATE POLICY reservation_append ON visa_os_mail_preview.portal_send_reservations
  FOR INSERT TO postgres WITH CHECK (current_user = 'postgres');
CREATE POLICY server_connection ON visa_os_mail_preview.oauth_connection
  FOR ALL TO postgres USING (current_user = 'postgres') WITH CHECK (current_user = 'postgres');
CREATE POLICY server_nonce ON visa_os_mail_preview.setup_nonce
  FOR ALL TO postgres USING (current_user = 'postgres') WITH CHECK (current_user = 'postgres');

-- Contrôler aussi les privilèges hérités. Un rôle BYPASSRLS ne doit avoir
-- aucun droit de schéma ou de table, même accordé indirectement.
DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_roles AS r
    CROSS JOIN pg_class AS c
    WHERE c.relnamespace = 'visa_os_mail_preview'::regnamespace AND c.relkind = 'r'
      AND r.rolname IN ('anon', 'authenticated', 'service_role')
      AND (has_schema_privilege(r.oid, c.relnamespace, 'CREATE, USAGE')
        OR has_table_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
        OR has_any_column_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
  ) THEN
    RAISE EXCEPTION 'PREVIEW_MAIL_ACCESS_NOT_PRIVATE';
  END IF;
END;
$verify$;
COMMIT;
