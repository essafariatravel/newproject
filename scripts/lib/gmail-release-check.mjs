// Read-only production build gate. No portal or pilot reads, network messages,
// DDL, new permissions or activation. Return only operational booleans/counts.
import {gmailReadiness} from '../../src/lib/visa-os-gmail/gmail.mjs';

const guard=(ok)=>{if(!ok)throw Error('MAIL_RELEASE_NOT_READY');};
export const mailAccessSQL=`
select current_setting('transaction_read_only')='on' as read_only,
 current_user not in ('anon','authenticated','service_role') and
 has_schema_privilege(current_user,'visa_os_mail','USAGE') and
 has_table_privilege(current_user,'visa_os_mail.portal_send_reservations','SELECT') and
 has_column_privilege(current_user,'visa_os_mail.portal_send_reservations','event_id','INSERT') and
 has_table_privilege(current_user,'visa_os_mail.first_submissions','SELECT') and
 has_column_privilege(current_user,'visa_os_mail.first_submissions','agency_id','INSERT') and
 has_column_privilege(current_user,'visa_os_mail.first_submissions','application_id','INSERT') and
 has_table_privilege(current_user,'visa_os_mail.outbox','SELECT') and
 has_table_privilege(current_user,'visa_os_mail.outbox','INSERT') and
 has_table_privilege(current_user,'visa_os_mail.outbox','UPDATE') and
 has_table_privilege(current_user,'visa_os_mail.control','SELECT') and
 has_column_privilege(current_user,'visa_os_mail.control','last_tick_at','UPDATE') and
 has_column_privilege(current_user,'visa_os_mail.control','ticks','UPDATE') as server_access,
 not exists (select 1 from pg_roles r where r.rolname in ('anon','authenticated','service_role') and (
   has_schema_privilege(r.oid,'visa_os_mail','USAGE') or
   has_schema_privilege(r.oid,'visa_os_mail','CREATE') or
   exists (select 1 from pg_class c where c.relnamespace='visa_os_mail'::regnamespace and c.relkind='r' and (
     has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,REFERENCES,TRIGGER,TRUNCATE') or
     has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))))) and
 not exists(select 1 from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
    where n.nspname='visa_os_mail' and a.grantee=0) as api_closed,
 (select count(*)=4 and bool_and(c.relrowsecurity and c.relforcerowsecurity and
    c.relname in ('portal_send_reservations','outbox','first_submissions','control'))
    from pg_class c where c.relnamespace='visa_os_mail'::regnamespace and c.relkind='r') as forced_rls,
 (select count(*)=2 from pg_index i where i.indrelid='visa_os_mail.portal_send_reservations'::regclass
   and i.indisvalid and i.indisready and ((i.indisprimary and i.indisunique and pg_get_indexdef(i.indexrelid,1,true)='event_id')
      or (i.indexrelid='visa_os_mail.portal_send_reservations_time_idx'::regclass and pg_get_indexdef(i.indexrelid,1,true)='reserved_at'))) as counter,
 (select count(*)=2 from pg_index i where i.indrelid='visa_os_mail.outbox'::regclass and i.indisvalid and i.indisunique
   and (i.indisprimary or i.indexrelid='visa_os_mail.outbox_one_receipt'::regclass)) as dedup,
 ctl.hold,ctl.reminders,ctl.started_at<=statement_timestamp() as initialized
from visa_os_mail.control ctl where singleton`;

export async function checkMailAccess(client){
 const {rows}=await client.query(mailAccessSQL);
 const row=rows[0];
 guard(rows.length===1 && ['read_only','server_access','api_closed','forced_rls','counter','dedup','initialized'].every(k=>row[k]===true));
 return {hold:row.hold,reminders:row.reminders};
}

export function checkMailConfiguration(env){
 const flags=['ACCESS','UPDATES','REGISTRATIONS','STAFF'].map(k=>env['VISA_OS_GMAIL_'+k]);
 const identity=env.VERCEL_ENV==='production'&&env.DATABASE_SCHEMA==='visa_os'&&
   env.TRANSACTIONAL_EMAIL_APP_ORIGIN==='https://visa.essafariavoyages.com'&&
   env.TRANSACTIONAL_EMAIL_PROVIDER==='gmail-api'&&env.VISA_OS_GMAIL_MODE==='transactional'&&
   env.VERCEL_GIT_COMMIT_REF!=='codex/isolated-clean-preview-gmail-20261227'&&
   !Object.keys(env).some(k=>k.startsWith('VISA_OS_MAIL_PREVIEW_'));
 guard(identity&&flags.every(v=>v==='0'||v==='1'));
 const active=flags.some(v=>v==='1');
 const keys=['CLIENT_ID','CLIENT_SECRET','REFRESH_TOKEN'].map(k=>env['VISA_OS_GMAIL_'+k]);
 const credentials=keys.every(v=>typeof v==='string'&&/^[!-~]{1,4096}$/.test(v));
 const key=env.VISA_OS_GMAIL_QUEUE_KEY??'',cron=env.CRON_SECRET??'';
 const privateKeys=/^[\w-]{43}$/.test(key)&&Buffer.from(key,'base64url').toString('base64url')===key&&
   /^[!-~]{32,256}$/.test(cron)&&cron!==key;
 // An all-off build remains possible even during a provider outage.
 if(active){
   guard(credentials&&privateKeys&&gmailReadiness(env).ready);
   if(flags[2]==='1')guard(flags[0]==='1'&&flags[1]==='1');
   if(flags[3]==='1')guard(flags[1]==='1');
 }
 return {flags:flags.join(''),credentials,privateKeys};
}
