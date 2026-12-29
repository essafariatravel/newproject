-- Keep the deferred decision guard and the original limit for all other uploaders.
-- The trigger stays attached to applications and uses the uploader in this schema.
create or replace function enforce_official_final_decision() returns trigger
language plpgsql as $decision$
declare outcome text; expected_type text; official_exists boolean;
begin
  if tg_op = 'UPDATE' and new.status_id = old.status_id then return new; end if;
  execute format('select code from %I.statuses where id=$1', tg_table_schema) into outcome using new.status_id;
  if outcome not in ('APPROVED','REJECTED') then return new; end if;
  expected_type := case outcome when 'APPROVED' then 'DECISION_VISA_APPROVAL' else 'DECISION_REFUSAL_LETTER' end;
  execute format($proof$
    select exists (
      select 1 from %1$I.documents d join %1$I.document_types t on t.id=d.document_type_id
      where d.application_id=$1 and t.code=$2 and d.status='ACCEPTED'
        and d.size_bytes > 0
        and (d.size_bytes <= 2097152 or exists (
          select 1 from %1$I.users u where u.id=d.uploaded_by and u.agency_id is null
            and u.role in ('SUPER_ADMIN','ADMIN','VISA_AGENT','ACCOUNTING')
        ))
        and d.storage_key is not null and length(d.storage_key)>0
        and d.uploaded_by is not null and d.reviewed_by is not null
    )
  $proof$, tg_table_schema) into official_exists using new.id, expected_type;
  if new.decision_at is null or not official_exists then
    raise exception 'An official persisted decision document and decision timestamp are required';
  end if;
  return new;
end;
$decision$;

-- CREATE OR REPLACE retains ownership and grants. Reapply the schema-local
-- search path and API restrictions from 0026 without changing any other function.
do $guard$
declare
  app_schema text := current_schema();
  fn text := format('%I.enforce_official_final_decision()', app_schema);
  api_role text;
begin
  execute format('alter function %s set search_path to pg_catalog, %I', fn, app_schema);
  execute format('revoke execute on function %s from public', fn);
  foreach api_role in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke execute on function %s from %I', fn, api_role);
    end if;
  end loop;
end
$guard$;
