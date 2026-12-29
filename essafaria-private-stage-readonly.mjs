import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Pool} from "pg";
import {exactWebPushLedger} from "./scripts/lib/staff-web-push-production-ledger.mjs";
import {assertVfsLedger45, assertVfsReleaseInert, assertVfsPrivateTables, VFS_PRIVATE_TABLES_SQL} from "./scripts/lib/vfs-china-production-ledger.mjs";
let pool,client,gateStage="HOSTED_PRODUCTION";
try {
 assert.equal(process.env.VERCEL_ENV,"production");
 gateStage="SCHEMA";
 assert.equal(process.env.DATABASE_SCHEMA,"visa_os");
 let vfsStage="INERT";
 if(process.env.VFS_CHINA_PILOT_APPROVED_SHA256!==undefined){
  gateStage="SCOPED_VFS_PILOT";
  const {requirePilotProfile}=await import("./src/lib/vfs-pilot-profile.ts");
  const approved=requirePilotProfile(process.env);
  vfsStage=approved.mode==="dry-run"?"PILOT_DRY_RUN":"PILOT_SINGLE";
 }else{
  gateStage="INERT_VFS_RELEASE";
  assertVfsReleaseInert(process.env);
 }
 gateStage="MFA_ENFORCEMENT";
 assert.equal(process.env.MFA_ENFORCEMENT_ENABLED,undefined);
 assert.equal(process.env.NEXT_PUBLIC_MFA_ENCRYPTION_KEY,undefined);
 gateStage="MFA_KEY_FORMAT";
 const key=process.env.MFA_ENCRYPTION_KEY??"";
 const bytes=Buffer.from(key,"base64");
 assert.equal(bytes.length,32);assert.equal(bytes.toString("base64"),key);bytes.fill(0);
 gateStage="LOAD_QUALIFIED_GUARDS";
 const {guardedProductionPoolConfig,APPROVED_BASELINE}=await import("./scripts/prod-release.ts");
 const {QUALIFIED_RELEASE_SCOPE,QUALIFIED_BATCH_B_SCOPE}=await import("./scripts/lib/release-safeguards.ts");
 const {databasePoolConfig}=await import("./src/lib/database-config.ts");
 // Reuse the strict identity/query-parameter guard, but do not substitute its
 // normalized TLS config for the application's actual effective configuration.
 gateStage="DATABASE_URI_IDENTITY_AND_PARAMETERS";
 guardedProductionPoolConfig({DATABASE_URL:process.env.DATABASE_URL,DATABASE_SCHEMA:process.env.DATABASE_SCHEMA});
 gateStage="EFFECTIVE_APPLICATION_POOL_CONFIG";
 pool=new Pool({...databasePoolConfig(process.env),max:1,application_name:"essafaria_private_stage_readonly_gate"});
 gateStage="TLS_CONNECTION";
 client=await pool.connect();assert.equal(client.connection.stream.authorized,true);
 gateStage="READONLY_TRANSACTION";
 await client.query("begin isolation level repeatable read read only");
 await client.query("set local statement_timeout='20s'");
 gateStage="DATABASE_READONLY_IDENTITY";
 const who=(await client.query("select current_database() db,current_setting('transaction_read_only') ro")).rows[0];
 assert.equal(who.db,"postgres");assert.equal(who.ro,"on");
 gateStage="EXACT_LEDGER45";
 const ledger=(await client.query("select name from visa_os.schema_migrations order by name")).rows.map(r=>r.name);
 const staffDecisionMigration="0043_staff_decision_uploads.sql";
 const approvedLedger37=exactWebPushLedger(APPROVED_BASELINE.ledger, QUALIFIED_RELEASE_SCOPE, QUALIFIED_BATCH_B_SCOPE);
 // Preserve all 41 live entries and require the exact four VFS additions.
 assertVfsLedger45(ledger, [...approvedLedger37, "0040_agency_registration_email_once.sql", "0041_application_cancellation_requests.sql", "0042_registration_guard_privileges.sql",staffDecisionMigration]);
 gateStage="VFS_PRIVATE_TABLES";
 assertVfsPrivateTables((await client.query(VFS_PRIVATE_TABLES_SQL)).rows);
 gateStage="STAFF_DECISION_UPLOAD_GUARD";
 const decisionSource=readFileSync(new URL("./migrations/"+staffDecisionMigration,import.meta.url),"utf8").split("$decision$");
 assert.equal(decisionSource.length,3);
 const decisionGuard=(await client.query(`
   select p.prosrc as body
   from pg_trigger t join pg_proc p on p.oid=t.tgfoid
   where t.tgrelid='visa_os.applications'::regclass
     and t.tgname='applications_official_final_decision' and not t.tgisinternal
     and t.tgenabled='O' and t.tgdeferrable and t.tginitdeferred
     and t.tgtype=21 -- AFTER INSERT OR UPDATE FOR EACH ROW
     and p.oid='visa_os.enforce_official_final_decision()'::regprocedure and not p.prosecdef
     and p.proconfig @> array['search_path=pg_catalog, visa_os']::text[]
     and not has_function_privilege('anon',p.oid,'EXECUTE')
     and not has_function_privilege('authenticated',p.oid,'EXECUTE')
     and not exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
                    where acl.grantee=0 and acl.privilege_type='EXECUTE')
 `)).rows;
 assert.equal(decisionGuard.length,1);
 assert.equal(decisionGuard[0].body.replaceAll("\r\n","\n"),decisionSource[1].replaceAll("\r\n","\n"));
 gateStage="REGISTRATION_EMAIL_UNIQUENESS_GUARD";
 const registrationGuard=(await client.query(`
   select t.tgenabled as enabled, pg_get_triggerdef(t.oid) definition,
     pg_get_functiondef(t.tgfoid) handler,
     p.proname='agency_registration_email_once_guard' and p.pronamespace=n.oid and p.pronargs=0 as expected_function,
     coalesce(p.proconfig @> array['search_path=pg_catalog, visa_os']::text[],false) as pinned,
     has_function_privilege('anon',p.oid,'EXECUTE') as anon_exec,
     has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_exec,
     exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
            where acl.grantee=0 and acl.privilege_type='EXECUTE') as public_exec
   from pg_trigger t join pg_class c on c.oid=t.tgrelid
   join pg_proc p on p.oid=t.tgfoid
   join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='visa_os' and c.relname='agency_registrations'
     and t.tgname='agency_registration_email_once' and not t.tgisinternal
 `)).rows;
 assert.equal(registrationGuard.length,1);
 assert.equal(registrationGuard[0].enabled,"O");
 assert.match(registrationGuard[0].definition,/BEFORE INSERT OR UPDATE OF email ON visa_os\.agency_registrations/);
 assert.match(registrationGuard[0].handler,/pg_advisory_xact_lock/);
 assert.match(registrationGuard[0].handler,/agency_registration_email_once/);
 gateStage="REGISTRATION_EMAIL_FUNCTION_PRIVILEGES";
 assert.equal(registrationGuard[0].expected_function,true);
 assert.equal(registrationGuard[0].pinned,true);
 assert.equal(registrationGuard[0].anon_exec,false);
 assert.equal(registrationGuard[0].authenticated_exec,false);
 assert.equal(registrationGuard[0].public_exec,false);
 gateStage="CANCELLATION_PRIVATE_TABLE_AND_GUARD";
 const cancellation=(await client.query(`
  select c.relrowsecurity as rls,
    has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') as anon_access,
    has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') as authenticated_access,
    exists(select 1 from pg_index i join pg_class ic on ic.oid=i.indexrelid where i.indrelid=c.oid and ic.relname='application_cancellation_one_active' and i.indisunique and i.indisvalid) as unique_guard,
    exists(select 1 from pg_trigger t where t.tgrelid='visa_os.applications'::regclass and t.tgname='application_cancellation_workflow' and t.tgenabled='O') as status_guard
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='visa_os' and c.relname='application_cancellation_requests'
 `)).rows;
 assert.equal(cancellation.length,1);
 assert.equal(cancellation[0].rls,true);
 assert.equal(cancellation[0].anon_access,false);
 assert.equal(cancellation[0].authenticated_access,false);
 assert.equal(cancellation[0].unique_guard,true);
 assert.equal(cancellation[0].status_guard,true);
 gateStage="WEB_PUSH_PRIVATE_TABLE";
 const push=(await client.query(`
   select c.relrowsecurity as rls, c.relforcerowsecurity as forced_rls,
     has_table_privilege('anon', c.oid, 'SELECT') as anon_read,
     has_table_privilege('anon', c.oid, 'INSERT') as anon_write,
     has_table_privilege('authenticated', c.oid, 'SELECT') as authenticated_read,
     has_table_privilege('authenticated', c.oid, 'INSERT') as authenticated_write
   from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='visa_os' and c.relname='push_subscriptions' and c.relkind='r'
 `)).rows;
 assert.equal(push.length,1);
 assert.equal(push[0].rls,true);
 assert.equal(push[0].anon_read,false);
 assert.equal(push[0].anon_write,false);
 assert.equal(push[0].authenticated_read,false);
 assert.equal(push[0].authenticated_write,false);
 gateStage="OWNER_ACCOUNT";
 const owner=(await client.query("select count(*)::int n from visa_os.users where lower(btrim(email))=$1 and role='SUPER_ADMIN' and status='ACTIVE' and agency_id is null and must_change_password=false",["admin@essafariavoyages.com"])).rows[0];assert.equal(owner.n,1);
 gateStage="HISTORICAL_ADMINS";
 const historical=(await client.query("select count(*)::int n from visa_os.users where lower(btrim(email))<>$1 and role='SUPER_ADMIN' and status='ACTIVE' and agency_id is null",["admin@essafariavoyages.com"])).rows[0];assert.equal(historical.n,2);
 if(process.env.VERCEL_GIT_COMMIT_REF==="codex/phase2c-document-intelligence-20261126"){
 gateStage="GROUP_RELEASE_PRIVATE_TABLES";
 const tables=["traveller_profiles","traveller_profile_links","traveller_renewal_events","traveller_renewal_scan","traveller_vault_files","traveller_visa_dates","traveller_visa_renewal_events","visa_request_groups","visa_request_group_members","saved_traveller_groups"];
 const checks=(await client.query(`select c.relname,c.relrowsecurity rls,has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') anon_access,has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') authenticated_access,has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE') service_access,has_table_privilege(current_user,c.oid,'SELECT') app_read from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='visa_os' and c.relname=any($1::text[])`,[tables])).rows;
 assert.equal(checks.length,tables.length);for(const row of checks){assert.equal(row.rls,true);assert.equal(row.anon_access,false);assert.equal(row.authenticated_access,false);assert.equal(row.service_access,false);assert.equal(row.app_read,true)}
 const groupScope=(await client.query(`select exists(select 1 from pg_index i join pg_class c on c.oid=i.indexrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='visa_os' and c.relname='visa_request_groups_id_global_uq' and i.indisunique and i.indisvalid) ok`)).rows[0];assert.equal(groupScope.ok,true);
 console.log("GROUP_RELEASE_PRIVATE_SCHEMA_PASS (10 tables, RLS, public denial and global group identity)");
 gateStage="LIVE_CATALOGUE_PARITY";
 const {canonicalPersonalCode,personalCode,tripSpecificDocument}=await import("./src/lib/traveller-hub-policy.ts");
 const {sharedDocumentCode}=await import("./src/lib/group-policy.ts");
 const liveCodes=(await client.query("select code from visa_os.document_types where active and agency_uploadable")).rows.map(r=>r.code);
 assert.ok(liveCodes.some(code=>personalCode(code)&&canonicalPersonalCode(code)==="PASSPORT"));
 assert.ok(liveCodes.some(code=>personalCode(code)&&canonicalPersonalCode(code)==="PHOTO"));
 for(const code of liveCodes){if(sharedDocumentCode(code)){assert.equal(personalCode(code),false);assert.equal(tripSpecificDocument(code),true)}if(personalCode(code))assert.equal(sharedDocumentCode(code),false);}
 console.log("PRODUCTION_LIVE_CATALOGUE_PARITY_PASS (passport/photo available; personal and collective types separated)");

 }
 if(process.env.ESSAFARIA_ACADEMY_LMS==="true"){
 gateStage="ACADEMY_V1_SCHEMA_AND_FLAG";
 const {academyEnabled}=await import("./src/app/portal/academy/lms-model.ts");
 assert.equal(academyEnabled(process.env),true);
 const tables=["academy_module_revisions","academy_learning","academy_assessments","academy_content_revisions","academy_content_cancellations","academy_supplement_learning","academy_training_assignments","academy_rule_dependencies"];
 const checks=(await client.query(`select c.relname,c.relrowsecurity rls,has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') anon_access,has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') authenticated_access,has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') service_access,has_table_privilege(current_user,c.oid,'SELECT') app_read,has_table_privilege(current_user,c.oid,'INSERT') app_insert,has_table_privilege(current_user,c.oid,'UPDATE') app_update,has_table_privilege(current_user,c.oid,'DELETE') app_delete from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='visa_os' and c.relkind='r' and c.relname=any($1::text[])`,[tables])).rows;
 assert.equal(checks.length,tables.length);for(const row of checks){assert.equal(row.rls,true);assert.equal(row.anon_access,false);assert.equal(row.authenticated_access,false);assert.equal(row.service_access,false);assert.equal(row.app_read,true);assert.equal(row.app_insert,true);assert.equal(row.app_update,true);assert.equal(row.app_delete,true)}
 gateStage="ACADEMY_V1_IMMUTABLE_REVISIONS";
 const guards=(await client.query(`select count(*)::int n from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='visa_os' and ((c.relname='academy_module_revisions' and t.tgname='academy_immutable_published') or (c.relname='academy_content_revisions' and t.tgname='academy_content_immutable')) and t.tgenabled='O'`)).rows[0];assert.equal(guards.n,2);
 gateStage="ACADEMY_V1_PROFESSIONAL_SEED";
 const {professionalCourses}=await import("./src/app/portal/academy/professional-curriculum.ts");
 const seed=(await client.query("select content_key,content from visa_os.academy_content_revisions where kind='lesson' and version=1 and state='PUBLISHED' and available_at<=clock_timestamp() and content_key=any($1::text[])",[professionalCourses.map(c=>c.key)])).rows;
 assert.equal(seed.length,professionalCourses.length);for(const course of professionalCourses){assert.deepEqual(seed.find(row=>row.content_key===course.key)?.content,course.bundle)}
 console.log("ACADEMY_V1_PRODUCTION_PRIVATE_SCHEMA_SEED_PASS (8 tables, RLS, API denial, 9 professional lessons)");
 }
 if(process.env.TRANSACTIONAL_EMAIL_PROVIDER==="gmail-api"){
   gateStage="TRANSACTIONAL_MAIL_READONLY";
   const {checkMailAccess,checkMailConfiguration}=await import("./scripts/lib/gmail-release-check.mjs");
   const settings=checkMailConfiguration(process.env);
   const controls=await checkMailAccess(client);
   console.log("ESSAFARIA_MAIL_READONLY_PASS "+JSON.stringify({...settings,...controls}));
 }
 await client.query("rollback");
 console.log("ESSAFARIA_PRIVATE_STAGE_TLS_READONLY_LEDGER45_VFS_"+vfsStage+"_STAFF_DECISION_CANCELLATION_REGISTRATION_EMAIL_STAFF_PUSH_OWNER_GATE_PASS");
}catch {
 console.error("ESSAFARIA_PRIVATE_STAGE_READONLY_GATE_BLOCKED_NO_SECRETS stage="+gateStage);process.exitCode=1;
}finally {
 if(client){await client.query("rollback").catch(()=>{});client.release();}
 if(pool)await pool.end();
}
