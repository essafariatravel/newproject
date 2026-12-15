-- PROPOSAL ONLY. Not loaded by the root migration runner.
-- Owner approval + isolated SQL/role tests required before application.
-- Run inside a transaction with search_path explicitly set to the intended application schema.
DO $$ BEGIN
 IF current_schema() NOT IN ('visa_os_preview','visa_os') THEN RAISE EXCEPTION 'Invalid Smart Rules schema'; END IF;
END $$;
CREATE TABLE smart_rule_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 visa_type_id uuid NOT NULL REFERENCES visa_types(id),
 policy_version text NOT NULL CHECK (length(policy_version) BETWEEN 1 AND 100),
 catalogue_fingerprint text NOT NULL CHECK(catalogue_fingerprint ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 created_on date NOT NULL DEFAULT ((now() AT TIME ZONE 'Africa/Algiers')::date),
 updated_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '7 days'),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '7 days')
);
CREATE INDEX smart_rule_draft_owner ON smart_rule_drafts(agency_id,created_by,expires_at);
CREATE INDEX smart_rule_draft_expiry ON smart_rule_drafts(expires_at);
CREATE TABLE smart_rule_members (
 draft_id uuid NOT NULL REFERENCES smart_rule_drafts(id) ON DELETE CASCADE,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 position integer NOT NULL CHECK(position BETWEEN 0 AND 4),
 facts jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(facts)='object' AND octet_length(facts::text)<=2048),
 PRIMARY KEY(draft_id,id), UNIQUE(draft_id,position)
);
CREATE TABLE smart_rule_files (
 draft_id uuid NOT NULL,
 member_id uuid NOT NULL,
 code text NOT NULL CHECK(code ~ '^[A-Z0-9_-]{1,120}$'),
 slot integer NOT NULL CHECK(slot BETWEEN 0 AND 2),
 member_revision integer NOT NULL CHECK(member_revision>=0),
 owner text NOT NULL CHECK(owner IN ('traveller','guardian','father','mother','parents','family')),
 guardian text CHECK(guardian IN ('father','mother','tutor')),
 filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 200),
 mime text NOT NULL CHECK(mime IN ('application/pdf','image/jpeg','image/png','image/webp','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
 bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 2097152),
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 data bytea NOT NULL CHECK(octet_length(data)=bytes),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(draft_id,member_id,code,slot),
 FOREIGN KEY(draft_id,member_id) REFERENCES smart_rule_members(draft_id,id) ON DELETE CASCADE,
 CHECK(owner<>'guardian' OR guardian IS NOT NULL)
);
ALTER TABLE smart_rule_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_rule_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_rule_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_rule_drafts,smart_rule_members,smart_rule_files FROM PUBLIC,anon,authenticated,service_role;
-- Server DB connection only; no Data API policies.
-- Explicit owner-bound queries are mandatory even for the trusted DB role.
-- No live catalogue requirements are altered; separate approval for provisioning logical slots.
