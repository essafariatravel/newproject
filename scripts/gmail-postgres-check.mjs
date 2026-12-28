// Run with Node on a non-root Linux build worker. No connection string is used.
// Only a new PostgreSQL cluster in a private directory and a Unix socket are allowed.
import assert from 'node:assert/strict';
import {checkMailAccess} from './lib/gmail-release-check.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { accessSync, constants, existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const product = join(root, 'src/lib/visa-os-gmail/limites/reserve-portal-send.mjs');
const modulePath = existsSync(product) ? product : join(root,'gmailkit/limites/reserve-portal-send.mjs');
const { reservePortalSend } = await import(modulePath);
const definition=readFileSync(join(dirname(modulePath),'proposition.sql'),'utf8');
assert.ok(!/\b(?:visa_os|visa_os_preview|visa_os_mail_preview)\s*\./i.test(definition));
assert.ok(!/\b(?:drop|truncate|delete)\b/i.test(definition.replace(/^--.*$/gm,'')));

const id = n => 'aaaaaaaa-0000-4000-8000-' + n.toString(16).padStart(12,'0');
const table = 'visa_os_mail.portal_send_reservations';
const no = {allowed:false,reason:'quota'};
const duplicate = {allowed:false,reason:'duplicate'};
const yes = {allowed:true,reason:'reserved'};

// Use the native binaries from the dependency, not its TCP-oriented wrapper.
function postgresBin() {
  const dirs = [join(root,'node_modules'),join(root,'node_modules/embedded-postgres/node_modules')];
  const find = (dir,depth) => {
    if (!existsSync(dir)) return;
    if (['initdb','postgres'].every(n=>existsSync(join(dir,n)))) {
      for (const n of ['initdb','postgres']) accessSync(join(dir,n),constants.X_OK);
      return dir;
    }
    if (!depth) return;
    for (const e of readdirSync(dir,{withFileTypes:true})) {
      if (e.isDirectory() && e.name !== 'node_modules') {
        const found = find(join(dir,e.name),depth-1);
        if (found) return found;
      }
    }
  };
  for (const modules of dirs) {
    for (const name of ['@embedded-postgres','embedded-postgres']) {
      const bin = find(join(modules,name),6);
      if (bin) return bin;
    }
  }
  throw new Error('Install locked Linux optional dependencies and devDependencies first.');
}

async function check(owner, workers) {
  const {rows:[state]}=await owner.query(`SELECT current_user AS usr, current_database() AS db,
    inet_server_addr() IS NULL AND inet_client_addr() IS NULL AS local,
    current_setting('listen_addresses') AS bind, current_setting('data_directory') AS data,
    current_setting('server_version') AS version`);
  assert.equal(state.usr,'vmail_owner'); assert.equal(state.db,'postgres');
  assert.equal(state.bind,''); assert.ok(state.local); assert.equal(state.data,join(owner.options.host,'data'));
  console.log('PostgreSQL',state.version,'private Unix socket, no TCP');
  await owner.query('create role anon nologin; create role authenticated nologin; create role service_role nologin');
  await owner.query(definition);
  const before=(await owner.query('select started_at from visa_os_mail.control where hold and not reminders')).rows[0].started_at;
  const reader=await owner.connect();
  try {
    await reader.query("begin read only");
    assert.deepEqual(await checkMailAccess(reader),{hold:true,reminders:false});
    await reader.query("rollback");
    await reader.query("begin");
    await assert.rejects(checkMailAccess(reader),/MAIL_RELEASE_NOT_READY/);
    await reader.query("rollback");
    await reader.query("grant usage on schema visa_os_mail to anon");
    await reader.query("begin read only");
    await assert.rejects(checkMailAccess(reader),/MAIL_RELEASE_NOT_READY/);
    await reader.query("rollback");
  } finally {
    await reader.query("rollback").catch(()=>{});
    reader.release();
  }
  // Second install must restore isolation even after an explicit stray grant.
  await owner.query('update visa_os_mail.control set ticks=7');
  await owner.query(definition);
  const after=await owner.query('select started_at,ticks::int from visa_os_mail.control where hold and not reminders');
  assert.deepEqual(after.rows,[{started_at:before,ticks:7}]);
  const exposure=await owner.query(`select rolname from pg_roles where rolname in ('anon','authenticated','service_role')
    and (has_schema_privilege(rolname,'visa_os_mail','USAGE')
      or has_table_privilege(rolname,'visa_os_mail.outbox','SELECT,INSERT,UPDATE,DELETE'))`);
  assert.equal(exposure.rowCount,0);
  assert.equal((await owner.query(`select count(*)::int as n from pg_class where relnamespace='visa_os_mail'::regnamespace and relkind='r' and relrowsecurity and relforcerowsecurity`)).rows[0].n,4);
  await owner.query(`CREATE ROLE vmail_writer LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
    GRANT USAGE ON SCHEMA visa_os_mail TO vmail_writer;
    GRANT SELECT, INSERT(event_id) ON ${table} TO vmail_writer;
    CREATE POLICY writer_read ON ${table} FOR SELECT TO vmail_writer USING(true);
    CREATE POLICY writer_append ON ${table} FOR INSERT TO vmail_writer WITH CHECK(true);
    INSERT INTO ${table}(event_id,reserved_at)
    SELECT lpad(to_hex(n),32,'0')::uuid,statement_timestamp()-interval '5 minutes'
    FROM generate_series(1,1498) AS s(n)`);
  await owner.query(`INSERT INTO ${table}(event_id,reserved_at)
    VALUES ($1::uuid,statement_timestamp()-interval '25 hours')`,[id(0)]);
  const writer=workers[0];
  for (const statement of [`DELETE FROM ${table} WHERE false`,
    `UPDATE ${table} SET reserved_at=now() WHERE false`,
    `INSERT INTO ${table}(event_id,reserved_at) VALUES ('${id(999)}',now())`]) {
    await assert.rejects(writer.query(statement),{code:'42501'});
  }
  assert.deepEqual(await reservePortalSend(writer,id(0)),duplicate);
  async function race(key,reason) {
    const results = await Promise.allSettled(Array.from({length:20},(_,i)=>
      reservePortalSend(workers[i%workers.length],key(i))));
    assert.equal(results.filter(r=>r.status==='fulfilled'&&r.value.allowed&&r.value.reason==='reserved').length,1);
    assert.equal(results.filter(r=>r.status==='fulfilled'&&!r.value.allowed&&r.value.reason===reason).length,19);
    console.log('20 concurrent requests, 1 accepted, 19',reason);
  }
  await race(()=>id(1),'duplicate');
  await race(i=>id(2+i),'quota');
  assert.deepEqual(await reservePortalSend(writer,id(99)),no);
  assert.deepEqual(await reservePortalSend(writer,id(1)),duplicate);
  await owner.query(`UPDATE ${table} SET reserved_at=statement_timestamp()-interval '25 hours'
    WHERE event_id=$1::uuid`,[id(1)]);
  assert.deepEqual(await reservePortalSend(writer,id(1)),duplicate);
  assert.deepEqual(await reservePortalSend(writer,id(99)),yes);
  assert.deepEqual(await reservePortalSend(writer,id(100)),no);
  const counts=await owner.query(`SELECT count(*)::int AS total,
    (count(*) FILTER (WHERE reserved_at>statement_timestamp()-interval '24 hours'))::int AS recent FROM ${table}`);
  assert.deepEqual(counts.rows,[{total:1502,recent:1500}]);
}

async function run() {
  assert.equal(process.platform,'linux');
  assert.ok(process.getuid()!==0,'Requires an unprivileged Linux user');
  const bin=postgresBin();
  for (const k of Object.keys(process.env)) if (/^(PG|NODE_PG_|DATABASE_URL|POSTGRES)/.test(k)) delete process.env[k];
  const {default:pg}=await import('pg');
  const dir=await realpath(await mkdtemp(join(dirname(fileURLToPath(import.meta.url)),'.mail-pg-')));
  const data=join(dir,'data');
  const opts={cwd:dir,env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C',HOME:dir,
    LD_LIBRARY_PATH:join(dirname(bin),'lib')}};
  const pools=[];
  let server, stopped, failure=false;
  try {
    assert.ok(Buffer.byteLength(dir)<86,'Move the checkout to a shorter path for Unix sockets');
    execFileSync(join(bin,'initdb'),['-D',data,'--username=vmail_owner','--encoding=UTF8','--locale=C',
      '--auth-local=trust','--auth-host=reject','--no-sync'],{...opts,timeout:30000,stdio:'pipe'});
    server=spawn(join(bin,'postgres'),['-D',data,'-h','','-k',dir,'-p','5432','-c','unix_socket_permissions=0700'],
      {...opts,stdio:['ignore','ignore','pipe']});
    stopped=once(server,'close').catch(()=>{failure=true;});
    let ready=false,logs='';
    server.stderr.on('data',buf=>{logs=(logs+buf).slice(-4096);if(logs.includes('database system is ready to accept connections'))ready=true;});
    for (let n=0;n<300&&!ready&&!failure&&server.exitCode===null;n++) await wait(50);
    assert.ok(ready,'Private PostgreSQL startup failed');
    function pool(user) {
      const pool=new pg.Pool({host:dir,port:5432,database:'postgres',user,ssl:false,connectionTimeoutMillis:5000,
        max:3,options:'-c search_path=pg_catalog -c statement_timeout=5000'});
      pool.on('error',()=>{failure=true;});
      pools.push(pool);
      return pool;
    }
    await check(pool('vmail_owner'),[pool('vmail_writer'),pool('vmail_writer')]);
    assert.ok(!failure);
  } finally {
    await Promise.allSettled(pools.map(p=>p.end()));
    if (server) {
      if (server.exitCode===null) server.kill('SIGINT');
      await stopped;
    }
    // Delete only the directory just created by this process after server shutdown.
    await rm(dir,{recursive:true,force:true});
  }
  console.log('PASS Gmail quota 1500 / 24h, concurrency, deduplication, rollover and role restrictions');
}
if (process.argv.length===3 && process.argv[2]==='--run') await run();
else {
  assert.equal(process.argv.length,2);
  console.log('Static check passed. Run with --run to test an ephemeral PostgreSQL cluster.');
}
