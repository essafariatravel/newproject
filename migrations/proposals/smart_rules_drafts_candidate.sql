-- PROPOSAL ONLY. Not loaded by the root migration runner.
-- Owner approval + isolated SQL/role tests required before application.
-- Run inside a transaction with search_path explicitly set to the intended application schema.
DO $$ BEGIN
 IF current_schema() <> 'visa_os_preview' THEN RAISE EXCEPTION 'Invalid Smart Rules schema'; END IF;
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
 last_reminder_on date,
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
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}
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

-- Five parental slots, not static visa requirements. Never override an existing type.
INSERT INTO document_types(code,name,name_fr,name_ar,description,description_fr,description_ar,active,agency_uploadable,sort_order) VALUES
('DOC-MINOR-FATHER-ID','Father passport or national ID','Passeport ou CNI du père','جواز سفر أو بطاقة هوية الأب',null,null,null,true,true,100),
('DOC-MINOR-MOTHER-ID','Mother passport or national ID','Passeport ou CNI de la mère','جواز سفر أو بطاقة هوية الأم',null,null,null,true,true,101),
('DOC-MINOR-JOINT-AUTH','Joint parental visa submission authorization','Autorisation conjointe de dépôt de visa','ترخيص مشترك لإيداع طلب التأشيرة','Signed by both parents and legalized at APC','Signée par les deux parents et légalisée à l’APC','بتوقيع الوالدين ومصادق عليه بالبلدية',true,true,102),
('DOC-MINOR-FATHER-AUTH','Father visa submission authorization','Autorisation de dépôt du père','ترخيص الأب لإيداع طلب التأشيرة','Signed and legalized at APC','Signée et légalisée à l’APC','موقع ومصادق عليه بالبلدية',true,true,103),
('DOC-MINOR-MOTHER-AUTH','Mother visa submission authorization','Autorisation de dépôt de la mère','ترخيص الأم لإيداع طلب التأشيرة','Signed and legalized at APC','Signée et légalisée à l’APC','موقع ومصادق عليه بالبلدية',true,true,104)
ON CONFLICT(code) DO NOTHING;
DO $$ BEGIN
 IF (SELECT count(*) FROM document_types WHERE code IN ('DOC-MINOR-FATHER-ID','DOC-MINOR-MOTHER-ID','DOC-MINOR-JOINT-AUTH','DOC-MINOR-FATHER-AUTH','DOC-MINOR-MOTHER-AUTH','DOC-BIRTH-CERTIFICATE','DOC-FAMILY-RECORD','DOC-FINANCIAL-SPONSORSHIP','DOC-SCHOOL-CERTIFICATE') AND active AND agency_uploadable) <> 9 THEN
  RAISE EXCEPTION 'Smart Rules document registry incomplete';
 END IF;
END $$;

-- Companion immutable conditional snapshot. Existing application trigger unchanged.
CREATE TABLE smart_application_rule_snapshots (
 application_id uuid PRIMARY KEY,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 policy_version text NOT NULL CHECK(length(policy_version) BETWEEN 1 AND 100),
 created_on date NOT NULL,
 is_minor boolean NOT NULL,
 age_at_creation integer NOT NULL CHECK(age_at_creation>=0),
 requirements jsonb NOT NULL CHECK(jsonb_typeof(requirements)='array' AND octet_length(requirements::text)<=48000),
 guardian_relation text CHECK(guardian_relation IN ('father','mother','tutor')),
 FOREIGN KEY(agency_id,application_id) REFERENCES applications(agency_id,id) ON DELETE CASCADE,
 CHECK(is_minor=(age_at_creation<18))
);
CREATE INDEX smart_application_rule_minors ON smart_application_rule_snapshots(agency_id,is_minor);
CREATE FUNCTION smart_rule_snapshot_no_update() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN
 RAISE EXCEPTION 'Conditional rule snapshot is immutable';
END $$;
CREATE TRIGGER smart_rule_snapshot_immutable BEFORE UPDATE ON smart_application_rule_snapshots FOR EACH ROW EXECUTE FUNCTION smart_rule_snapshot_no_update();
REVOKE ALL ON FUNCTION smart_rule_snapshot_no_update() FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE smart_rule_receipts (
 draft_id uuid PRIMARY KEY,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 revision integer NOT NULL CHECK(revision>=0),
 fee numeric NOT NULL CHECK(fee>0),
 receipt jsonb NOT NULL CHECK(jsonb_typeof(receipt)='array' AND jsonb_array_length(receipt) BETWEEN 1 AND 5),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE smart_application_rule_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_rule_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_application_rule_snapshots,smart_rule_receipts FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE smart_rule_waivers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 draft_id uuid NOT NULL,
 member_id uuid NOT NULL,
 code text NOT NULL CHECK(code ~ '^[A-Z0-9_-]{1,120}$'),
 member_revision integer NOT NULL CHECK(member_revision>=0),
 granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 500),
 granted_at timestamptz NOT NULL DEFAULT now(),
 revoked_by uuid REFERENCES users(id) ON DELETE SET NULL,
 revoked_at timestamptz,
 FOREIGN KEY(draft_id,member_id) REFERENCES smart_rule_members(draft_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX smart_rule_active_waiver ON smart_rule_waivers(draft_id,member_id,code,member_revision) WHERE revoked_at IS NULL;
ALTER TABLE smart_rule_waivers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_rule_waivers FROM PUBLIC,anon,authenticated,service_role;
),
 subject_fingerprint text NOT NULL CHECK(subject_fingerprint ~ '^[a-f0-9]{64}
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

-- Five parental slots, not static visa requirements. Never override an existing type.
INSERT INTO document_types(code,name,name_fr,name_ar,description,description_fr,description_ar,active,agency_uploadable,sort_order) VALUES
('DOC-MINOR-FATHER-ID','Father passport or national ID','Passeport ou CNI du père','جواز سفر أو بطاقة هوية الأب',null,null,null,true,true,100),
('DOC-MINOR-MOTHER-ID','Mother passport or national ID','Passeport ou CNI de la mère','جواز سفر أو بطاقة هوية الأم',null,null,null,true,true,101),
('DOC-MINOR-JOINT-AUTH','Joint parental visa submission authorization','Autorisation conjointe de dépôt de visa','ترخيص مشترك لإيداع طلب التأشيرة','Signed by both parents and legalized at APC','Signée par les deux parents et légalisée à l’APC','بتوقيع الوالدين ومصادق عليه بالبلدية',true,true,102),
('DOC-MINOR-FATHER-AUTH','Father visa submission authorization','Autorisation de dépôt du père','ترخيص الأب لإيداع طلب التأشيرة','Signed and legalized at APC','Signée et légalisée à l’APC','موقع ومصادق عليه بالبلدية',true,true,103),
('DOC-MINOR-MOTHER-AUTH','Mother visa submission authorization','Autorisation de dépôt de la mère','ترخيص الأم لإيداع طلب التأشيرة','Signed and legalized at APC','Signée et légalisée à l’APC','موقع ومصادق عليه بالبلدية',true,true,104)
ON CONFLICT(code) DO NOTHING;
DO $$ BEGIN
 IF (SELECT count(*) FROM document_types WHERE code IN ('DOC-MINOR-FATHER-ID','DOC-MINOR-MOTHER-ID','DOC-MINOR-JOINT-AUTH','DOC-MINOR-FATHER-AUTH','DOC-MINOR-MOTHER-AUTH','DOC-BIRTH-CERTIFICATE','DOC-FAMILY-RECORD','DOC-FINANCIAL-SPONSORSHIP','DOC-SCHOOL-CERTIFICATE') AND active AND agency_uploadable) <> 9 THEN
  RAISE EXCEPTION 'Smart Rules document registry incomplete';
 END IF;
END $$;

-- Companion immutable conditional snapshot. Existing application trigger unchanged.
CREATE TABLE smart_application_rule_snapshots (
 application_id uuid PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 policy_version text NOT NULL CHECK(length(policy_version) BETWEEN 1 AND 100),
 created_on date NOT NULL,
 is_minor boolean NOT NULL,
 age_at_creation integer NOT NULL CHECK(age_at_creation>=0),
 requirements jsonb NOT NULL CHECK(jsonb_typeof(requirements)='array' AND octet_length(requirements::text)<=48000),
 guardian_relation text CHECK(guardian_relation IN ('father','mother','tutor')),
 CHECK(is_minor=(age_at_creation<18))
);
CREATE INDEX smart_application_rule_minors ON smart_application_rule_snapshots(agency_id,is_minor);
CREATE FUNCTION smart_rule_snapshot_no_update() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN
 RAISE EXCEPTION 'Conditional rule snapshot is immutable';
END $$;
CREATE TRIGGER smart_rule_snapshot_immutable BEFORE UPDATE ON smart_application_rule_snapshots FOR EACH ROW EXECUTE FUNCTION smart_rule_snapshot_no_update();
REVOKE ALL ON FUNCTION smart_rule_snapshot_no_update() FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE smart_rule_receipts (
 draft_id uuid PRIMARY KEY,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 revision integer NOT NULL CHECK(revision>=0),
 fee numeric NOT NULL CHECK(fee>=0),
 receipt jsonb NOT NULL CHECK(jsonb_typeof(receipt)='array' AND jsonb_array_length(receipt) BETWEEN 1 AND 5),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE smart_application_rule_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_rule_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_application_rule_snapshots,smart_rule_receipts FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE smart_rule_waivers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 draft_id uuid NOT NULL,
 member_id uuid NOT NULL,
 code text NOT NULL CHECK(code ~ '^[A-Z0-9_-]{1,120}$'),
 member_revision integer NOT NULL CHECK(member_revision>=0),
 granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 500),
 granted_at timestamptz NOT NULL DEFAULT now(),
 revoked_by uuid REFERENCES users(id) ON DELETE SET NULL,
 revoked_at timestamptz,
 FOREIGN KEY(draft_id,member_id) REFERENCES smart_rule_members(draft_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX smart_rule_active_waiver ON smart_rule_waivers(draft_id,member_id,code,member_revision) WHERE revoked_at IS NULL;
ALTER TABLE smart_rule_waivers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_rule_waivers FROM PUBLIC,anon,authenticated,service_role;
),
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

-- Five parental slots, not static visa requirements. Never override an existing type.
INSERT INTO document_types(code,name,name_fr,name_ar,description,description_fr,description_ar,active,agency_uploadable,sort_order) VALUES
('DOC-MINOR-FATHER-ID','Father passport or national ID','Passeport ou CNI du père','جواز سفر أو بطاقة هوية الأب',null,null,null,true,true,100),
('DOC-MINOR-MOTHER-ID','Mother passport or national ID','Passeport ou CNI de la mère','جواز سفر أو بطاقة هوية الأم',null,null,null,true,true,101),
('DOC-MINOR-JOINT-AUTH','Joint parental visa submission authorization','Autorisation conjointe de dépôt de visa','ترخيص مشترك لإيداع طلب التأشيرة','Signed by both parents and legalized at APC','Signée par les deux parents et légalisée à l’APC','بتوقيع الوالدين ومصادق عليه بالبلدية',true,true,102),
('DOC-MINOR-FATHER-AUTH','Father visa submission authorization','Autorisation de dépôt du père','ترخيص الأب لإيداع طلب التأشيرة','Signed and legalized at APC','Signée et légalisée à l’APC','موقع ومصادق عليه بالبلدية',true,true,103),
('DOC-MINOR-MOTHER-AUTH','Mother visa submission authorization','Autorisation de dépôt de la mère','ترخيص الأم لإيداع طلب التأشيرة','Signed and legalized at APC','Signée et légalisée à l’APC','موقع ومصادق عليه بالبلدية',true,true,104)
ON CONFLICT(code) DO NOTHING;
DO $$ BEGIN
 IF (SELECT count(*) FROM document_types WHERE code IN ('DOC-MINOR-FATHER-ID','DOC-MINOR-MOTHER-ID','DOC-MINOR-JOINT-AUTH','DOC-MINOR-FATHER-AUTH','DOC-MINOR-MOTHER-AUTH','DOC-BIRTH-CERTIFICATE','DOC-FAMILY-RECORD','DOC-FINANCIAL-SPONSORSHIP','DOC-SCHOOL-CERTIFICATE') AND active AND agency_uploadable) <> 9 THEN
  RAISE EXCEPTION 'Smart Rules document registry incomplete';
 END IF;
END $$;

-- Companion immutable conditional snapshot. Existing application trigger unchanged.
CREATE TABLE smart_application_rule_snapshots (
 application_id uuid PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 policy_version text NOT NULL CHECK(length(policy_version) BETWEEN 1 AND 100),
 created_on date NOT NULL,
 is_minor boolean NOT NULL,
 age_at_creation integer NOT NULL CHECK(age_at_creation>=0),
 requirements jsonb NOT NULL CHECK(jsonb_typeof(requirements)='array' AND octet_length(requirements::text)<=48000),
 guardian_relation text CHECK(guardian_relation IN ('father','mother','tutor')),
 CHECK(is_minor=(age_at_creation<18))
);
CREATE INDEX smart_application_rule_minors ON smart_application_rule_snapshots(agency_id,is_minor);
CREATE FUNCTION smart_rule_snapshot_no_update() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN
 RAISE EXCEPTION 'Conditional rule snapshot is immutable';
END $$;
CREATE TRIGGER smart_rule_snapshot_immutable BEFORE UPDATE ON smart_application_rule_snapshots FOR EACH ROW EXECUTE FUNCTION smart_rule_snapshot_no_update();
REVOKE ALL ON FUNCTION smart_rule_snapshot_no_update() FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE smart_rule_receipts (
 draft_id uuid PRIMARY KEY,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 revision integer NOT NULL CHECK(revision>=0),
 fee numeric NOT NULL CHECK(fee>=0),
 receipt jsonb NOT NULL CHECK(jsonb_typeof(receipt)='array' AND jsonb_array_length(receipt) BETWEEN 1 AND 5),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE smart_application_rule_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_rule_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_application_rule_snapshots,smart_rule_receipts FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE smart_rule_waivers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 draft_id uuid NOT NULL,
 member_id uuid NOT NULL,
 code text NOT NULL CHECK(code ~ '^[A-Z0-9_-]{1,120}$'),
 member_revision integer NOT NULL CHECK(member_revision>=0),
 granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 500),
 granted_at timestamptz NOT NULL DEFAULT now(),
 revoked_by uuid REFERENCES users(id) ON DELETE SET NULL,
 revoked_at timestamptz,
 FOREIGN KEY(draft_id,member_id) REFERENCES smart_rule_members(draft_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX smart_rule_active_waiver ON smart_rule_waivers(draft_id,member_id,code,member_revision) WHERE revoked_at IS NULL;
ALTER TABLE smart_rule_waivers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_rule_waivers FROM PUBLIC,anon,authenticated,service_role;

-- Immutable draft creation anchor, actor and target programme.
CREATE FUNCTION smart_rule_draft_identity_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN
 IF ROW(NEW.id,NEW.agency_id,NEW.created_by,NEW.visa_type_id,NEW.created_at,NEW.created_on,NEW.expires_at) IS DISTINCT FROM ROW(OLD.id,OLD.agency_id,OLD.created_by,OLD.visa_type_id,OLD.created_at,OLD.created_on,OLD.expires_at) THEN
  RAISE EXCEPTION 'Draft creation identity is immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER smart_rule_draft_identity_immutable BEFORE UPDATE ON smart_rule_drafts FOR EACH ROW EXECUTE FUNCTION smart_rule_draft_identity_guard();
REVOKE ALL ON FUNCTION smart_rule_draft_identity_guard() FROM PUBLIC,anon,authenticated,service_role;
