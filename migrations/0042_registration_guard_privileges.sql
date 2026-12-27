-- Apply the existing function policy (0026) to the trigger added by 0040.
-- Forward-only. No registration data, trigger logic or earlier migration is changed.
do $guard$
declare
  app_schema text := current_schema();
  fn text := format('%I.agency_registration_email_once_guard()', app_schema);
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
