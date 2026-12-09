-- PROPOSAL ONLY: not discovered by the repository's root migration runner.
-- Apply only after owner approval, local SQL/role tests and Preview isolation verification.
CREATE TABLE academy_module_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 module_id text NOT NULL CHECK(module_id IN ('first','documents','tracking','wallet','marketing','travellers','groups','corrections')),
 version integer NOT NULL CHECK(version>0),
 content jsonb NOT NULL CHECK(jsonb_typeof(content)='object' AND content ?& ARRAY['fr','en','ar'] AND octet_length(content::text)<=48000),
 state text NOT NULL CHECK(state IN ('DRAFT','PUBLISHED','DISCARDED')),
 author_id uuid REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz,
 published_by uuid REFERENCES users(id) ON DELETE SET NULL,
 UNIQUE(module_id,version),
 CHECK ((state='PUBLISHED')=(published_at IS NOT NULL))
);
CREATE UNIQUE INDEX academy_one_draft ON academy_module_revisions(module_id) WHERE state='DRAFT';
CREATE INDEX academy_published_versions ON academy_module_revisions(module_id,version DESC) WHERE state='PUBLISHED';
CREATE TABLE academy_learning (
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 module_id text NOT NULL CHECK(module_id IN ('first','documents','tracking','wallet','marketing','travellers','groups','corrections')),
 version integer NOT NULL CHECK(version>=0),
 completed boolean NOT NULL DEFAULT false,
 needs_review boolean NOT NULL DEFAULT false,
 favourite boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,agency_id,module_id),
 CHECK(NOT(completed AND needs_review))
);
CREATE INDEX academy_learning_agency ON academy_learning(agency_id,module_id,version);
ALTER TABLE academy_module_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academy_learning ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON academy_module_revisions,academy_learning FROM PUBLIC,anon,authenticated;
-- No Data API policies: all access through the existing trusted application server.
-- Published content is immutable, including against accidental application UPDATE.
CREATE FUNCTION academy_immutable_published() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.state='PUBLISHED' THEN
  IF TG_OP='UPDATE' THEN
   IF (to_jsonb(NEW)-'author_id'-'published_by')=(to_jsonb(OLD)-'author_id'-'published_by')
    AND (NEW.author_id IS NOT DISTINCT FROM OLD.author_id OR NEW.author_id IS NULL)
    AND (NEW.published_by IS NOT DISTINCT FROM OLD.published_by OR NEW.published_by IS NULL)
   THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Published Academy revision is immutable' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION academy_immutable_published() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER academy_immutable_published BEFORE UPDATE OR DELETE ON academy_module_revisions FOR EACH ROW EXECUTE FUNCTION academy_immutable_published();

CREATE TABLE academy_assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 bank_version integer NOT NULL CHECK(bank_version>0),
 locale text NOT NULL CHECK(locale IN ('fr','en','ar')),
 module_versions jsonb NOT NULL CHECK(jsonb_typeof(module_versions)='object'),
 challenge jsonb NOT NULL CHECK(jsonb_typeof(challenge)='array'),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 submitted_at timestamptz,
 score integer CHECK(score BETWEEN 0 AND 8),
 passed boolean,
 CHECK(expires_at>created_at),
 CHECK(submitted_at IS NULL OR (submitted_at>=created_at AND submitted_at<=expires_at)),
 CHECK((submitted_at IS NULL AND score IS NULL AND passed IS NULL) OR (submitted_at IS NOT NULL AND score IS NOT NULL AND passed IS NOT NULL AND passed=(score>=7)))
);
CREATE INDEX academy_assessment_user ON academy_assessments(user_id,agency_id,created_at DESC);
ALTER TABLE academy_assessments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON academy_assessments FROM PUBLIC,anon,authenticated;

-- Academy 5.1: optional lessons and independently versioned assessment bank.
-- Approval is immutable; visibility starts at available_at, without a scheduler.
CREATE TABLE academy_content_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('lesson','bank','resource')),
 content_key text NOT NULL CHECK((kind='bank' AND content_key='assessment') OR (kind='lesson' AND length(content_key)<=64 AND content_key ~ '^extra-[a-z0-9]+(-[a-z0-9]+)*$') OR (kind='resource' AND length(content_key)<=64 AND content_key ~ '^resource-[a-z0-9]+(-[a-z0-9]+)*$')),
 version integer NOT NULL CHECK(version>0 AND (kind<>'bank' OR version>1)),
 content jsonb NOT NULL CHECK(jsonb_typeof(content)='object' AND content ?& ARRAY['fr','en','ar'] AND octet_length(content::text)<=260000),
 state text NOT NULL CHECK(state IN ('DRAFT','PUBLISHED','DISCARDED')),
 author_id uuid REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz,
 published_by uuid REFERENCES users(id) ON DELETE SET NULL,
 available_at timestamptz,
 UNIQUE(kind,content_key,version),
 CHECK((state='PUBLISHED')=(published_at IS NOT NULL AND available_at IS NOT NULL))
);
CREATE UNIQUE INDEX academy_content_one_draft ON academy_content_revisions(kind,content_key) WHERE state='DRAFT';
CREATE INDEX academy_content_published ON academy_content_revisions(kind,content_key,version DESC) WHERE state='PUBLISHED';
CREATE TRIGGER academy_content_immutable BEFORE UPDATE OR DELETE ON academy_content_revisions FOR EACH ROW EXECUTE FUNCTION academy_immutable_published();
CREATE TABLE academy_content_cancellations(
 revision_id uuid PRIMARY KEY REFERENCES academy_content_revisions(id),
 actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
 cancelled_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE academy_supplement_learning(
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 content_key text NOT NULL,
 version integer NOT NULL CHECK(version>0),
 completed boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,agency_id,content_key,version)
);
ALTER TABLE academy_content_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academy_content_cancellations ENABLE ROW LEVEL SECURITY;
ALTER TABLE academy_supplement_learning ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON academy_content_revisions,academy_content_cancellations,academy_supplement_learning FROM PUBLIC,anon,authenticated;
) OR (kind='resource' AND length(content_key)<=64 AND content_key ~ '^resource-[a-z0-9]+(-[a-z0-9]+)*,
 version integer NOT NULL CHECK(version>0 AND (kind<>'bank' OR version>1)),
 content jsonb NOT NULL CHECK(jsonb_typeof(content)='object' AND content ?& ARRAY['fr','en','ar'] AND octet_length(content::text)<=260000),
 state text NOT NULL CHECK(state IN ('DRAFT','PUBLISHED','DISCARDED')),
 author_id uuid REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz,
 published_by uuid REFERENCES users(id) ON DELETE SET NULL,
 available_at timestamptz,
 UNIQUE(kind,content_key,version),
 CHECK((state='PUBLISHED')=(published_at IS NOT NULL AND available_at IS NOT NULL))
);
CREATE UNIQUE INDEX academy_content_one_draft ON academy_content_revisions(kind,content_key) WHERE state='DRAFT';
CREATE INDEX academy_content_published ON academy_content_revisions(kind,content_key,version DESC) WHERE state='PUBLISHED';
CREATE TRIGGER academy_content_immutable BEFORE UPDATE OR DELETE ON academy_content_revisions FOR EACH ROW EXECUTE FUNCTION academy_immutable_published();
CREATE TABLE academy_content_cancellations(
 revision_id uuid PRIMARY KEY REFERENCES academy_content_revisions(id),
 actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
 cancelled_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE academy_supplement_learning(
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 content_key text NOT NULL,
 version integer NOT NULL CHECK(version>0),
 completed boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,agency_id,content_key,version)
);
ALTER TABLE academy_content_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academy_content_cancellations ENABLE ROW LEVEL SECURITY;
ALTER TABLE academy_supplement_learning ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON academy_content_revisions,academy_content_cancellations,academy_supplement_learning FROM PUBLIC,anon,authenticated;
)),
 version integer NOT NULL CHECK(version>0 AND (kind<>'bank' OR version>1)),
 content jsonb NOT NULL CHECK(jsonb_typeof(content)='object' AND content ?& ARRAY['fr','en','ar'] AND octet_length(content::text)<=260000),
 state text NOT NULL CHECK(state IN ('DRAFT','PUBLISHED','DISCARDED')),
 author_id uuid REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz,
 published_by uuid REFERENCES users(id) ON DELETE SET NULL,
 available_at timestamptz,
 UNIQUE(kind,content_key,version),
 CHECK((state='PUBLISHED')=(published_at IS NOT NULL AND available_at IS NOT NULL))
);
CREATE UNIQUE INDEX academy_content_one_draft ON academy_content_revisions(kind,content_key) WHERE state='DRAFT';
CREATE INDEX academy_content_published ON academy_content_revisions(kind,content_key,version DESC) WHERE state='PUBLISHED';
CREATE TRIGGER academy_content_immutable BEFORE UPDATE OR DELETE ON academy_content_revisions FOR EACH ROW EXECUTE FUNCTION academy_immutable_published();
CREATE TABLE academy_content_cancellations(
 revision_id uuid PRIMARY KEY REFERENCES academy_content_revisions(id),
 actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
 cancelled_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE academy_supplement_learning(
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
 content_key text NOT NULL,
 version integer NOT NULL CHECK(version>0),
 completed boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,agency_id,content_key,version)
);
ALTER TABLE academy_content_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE academy_content_cancellations ENABLE ROW LEVEL SECURITY;
ALTER TABLE academy_supplement_learning ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON academy_content_revisions,academy_content_cancellations,academy_supplement_learning FROM PUBLIC,anon,authenticated;
