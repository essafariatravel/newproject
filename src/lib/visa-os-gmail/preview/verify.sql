-- Requête de contrôle sans lecture du contenu des tables ni des secrets.
WITH expected AS (
  SELECT unnest(ARRAY['portal_send_reservations','oauth_connection','setup_nonce']) AS tab
), blocked AS (
  SELECT oid, rolname FROM pg_catalog.pg_roles WHERE rolname IN ('anon','authenticated','service_role')
)
SELECT e.tab AS table_name,
       n.nspowner = 'postgres'::regrole AND c.relowner = 'postgres'::regrole AS postgres_owner,
       c.relrowsecurity AND c.relforcerowsecurity AS forced_rls,
       (SELECT count(*) FROM blocked) = 3 AND c.oid IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM blocked r WHERE
          has_schema_privilege(r.oid,n.oid,'USAGE, CREATE')
          OR has_table_privilege(r.oid,c.oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
          OR has_any_column_privilege(r.oid,c.oid,'SELECT, INSERT, UPDATE, REFERENCES')
       ) AS api_roles_denied,
       n.oid IS NOT NULL AND c.oid IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM pg_catalog.aclexplode(COALESCE(n.nspacl,acldefault('n',n.nspowner))) d
         WHERE d.grantee <> n.nspowner
         UNION ALL
         SELECT 1 FROM pg_catalog.aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) d
         WHERE d.grantee <> c.relowner
       ) AS owner_only_acl,
       (SELECT count(*) FROM pg_catalog.pg_policy p WHERE p.polrelid=c.oid) =
         CASE WHEN e.tab='portal_send_reservations' THEN 2 ELSE 1 END
         AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy p WHERE p.polrelid=c.oid
          AND p.polroles <> ARRAY['postgres'::regrole::oid]) AS postgres_policies
FROM expected e
LEFT JOIN pg_catalog.pg_namespace n ON n.nspname='visa_os_mail_preview'
LEFT JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid AND c.relname=e.tab AND c.relkind='r'
ORDER BY e.tab;
