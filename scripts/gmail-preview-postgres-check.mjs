// Run with Node on a non-root Linux build worker. No connection string is used.
// Only a new PostgreSQL cluster in a private directory and a Unix socket are allowed.
import assert from 'node:assert/strict';
import { randomBytes, createHash, createCipheriv, createDecipheriv } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { accessSync, constants, existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const pilot = join(root, 'src/lib/visa-os-gmail/preview');
const source = existsSync(pilot) ? pilot : dirname(fileURLToPath(import.meta.url));
const { reservePreviewSend } = await import(join(source,'reserve-preview-send.mjs'));
const definition=readFileSync(join(source,'preview.sql'),'utf8');
const audit=readFileSync(join(source,'verify.sql'),'utf8');
assert.match(definition,/CREATE SCHEMA visa_os_mail_preview AUTHORIZATION postgres;/);
assert.match(audit,/owner_only_acl/);
assert.doesNotMatch(definition,/\b(?:CREATE ROLE|SECURITY DEFINER|DROP|GRANT)\b/i);
let stage='initialization';

const id = n => 'aaaaaaaa-0000-4000-8000-' + n.toString(16).padStart(12,'0');
const table = 'visa_os_mail_preview.portal_send_reservations';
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


// Simulated API roles exist only inside the throwaway cluster. No logins.
// Access must be denied even when a simulated role can bypass row security.
async function checkPrivileges(owner) {
  const {rows}=await owner.query(audit);
  assert.deepEqual(rows.map(r=>r.table_name).sort(),['oauth_connection','portal_send_reservations','setup_nonce']);
  for (const row of rows) {
    for (const field of ['postgres_owner','forced_rls','api_roles_denied','owner_only_acl','postgres_policies']) {
      assert.equal(row[field],true,field);
    }
  }
  const {rows:[namespaces]}=await owner.query(`SELECT to_regnamespace('visa_os_mail') IS NULL AS isolated`);
  assert.equal(namespaces.isolated,true);
  const client=await owner.connect();
  try {
    for (const role of ['anon','authenticated','service_role']) {
      for (const stmt of [
        'SELECT 1 FROM visa_os_mail_preview.portal_send_reservations LIMIT 0',
        'SELECT 1 FROM visa_os_mail_preview.oauth_connection LIMIT 0',
        'DELETE FROM visa_os_mail_preview.setup_nonce WHERE false',
      ]) {
        await client.query('BEGIN');
        try {
          await client.query('SET LOCAL ROLE '+role);
          await assert.rejects(client.query(stmt),{code:'42501'});
        } finally { await client.query('ROLLBACK'); }
      }
    }
  } finally { client.release(true); }
  console.log('PASS Preview owner, ACL, forced RLS, policies and three denied API roles');
}

async function checkNonce(owner,workers) {
  const digest=encoding=>createHash('sha256').update(randomBytes(32)).digest(encoding);
  const nonce=digest('hex'), expired=digest('base64url');
  const insert=`INSERT INTO visa_os_mail_preview.setup_nonce (nonce_hash,expires_at)
    VALUES ($1,statement_timestamp() + interval '5 minutes')`;
  const consume=`DELETE FROM visa_os_mail_preview.setup_nonce
     WHERE nonce_hash=$1 AND expires_at > statement_timestamp() RETURNING 1`;
  await owner.query(insert,[nonce]);
  await assert.rejects(owner.query(insert,[nonce]),{code:'23505'});
  await assert.rejects(owner.query(insert,['bad']),{code:'23514'});
  await owner.query(`INSERT INTO visa_os_mail_preview.setup_nonce (nonce_hash,expires_at)
     VALUES ($1,statement_timestamp() - interval '1 second')`,[expired]);
  assert.equal((await owner.query(consume,[expired])).rowCount,0);
  const attempts=await Promise.all(Array.from({length:20},(_,i)=>workers[i%workers.length].query(consume,[nonce])));
  assert.equal(attempts.filter(r=>r.rowCount===1).length,1);
  assert.equal(attempts.filter(r=>r.rowCount===0).length,19);
  assert.equal((await owner.query(consume,[nonce])).rowCount,0);
  console.log('PASS Preview expiry and atomic nonce consumption, one out of 20 requests');
}

// Exercise the storage contract with fresh synthetic data in memory. No real credentials.
async function checkStorage(owner) {
  const key=randomBytes(32), iv=randomBytes(12);
  const plain=Buffer.from('fictional-only-'+randomBytes(24).toString('hex'));
  const encrypt=createCipheriv('aes-256-gcm',key,iv);
  const body=Buffer.concat([encrypt.update(plain),encrypt.final()]);
  const sealed=['v1',iv.toString('base64url'),body.toString('base64url'),encrypt.getAuthTag().toString('base64url')].join('.');
  const insert='INSERT INTO visa_os_mail_preview.oauth_connection (singleton,sealed_refresh_token) VALUES ($1,$2)';
  await assert.rejects(owner.query(insert,[false,sealed]),{code:'23514'});
  await assert.rejects(owner.query(insert,[true,'']),{code:'23514'});
  await owner.query(insert,[true,sealed]);
  await assert.rejects(owner.query(insert,[true,sealed]),{code:'23505'});
  const {rows}=await owner.query('SELECT singleton, sealed_refresh_token, updated_at IS NOT NULL AS dated FROM visa_os_mail_preview.oauth_connection');
  assert.equal(rows.length,1);
  const record=rows[0];
  assert.ok(record.singleton && record.dated);
  assert.ok(record.sealed_refresh_token===sealed && !record.sealed_refresh_token.includes(plain.toString()));
  const [version,nonce,payload,tag]=record.sealed_refresh_token.split('.');
  assert.ok(version==='v1');
  const decrypt=createDecipheriv('aes-256-gcm',key,Buffer.from(nonce,'base64url'));
  decrypt.setAuthTag(Buffer.from(tag,'base64url'));
  const recovered=Buffer.concat([decrypt.update(Buffer.from(payload,'base64url')),decrypt.final()]);
  assert.ok(recovered.equals(plain));
  key.fill(0); plain.fill(0); recovered.fill(0);
  console.log('PASS Preview encrypted synthetic payload, singleton and timestamp');
}

async function check(owner, workers) {
  const {rows:[state]}=await owner.query(`SELECT current_user AS usr, current_database() AS db,
    inet_server_addr() IS NULL AND inet_client_addr() IS NULL AS local,
    current_setting('listen_addresses') AS bind, current_setting('data_directory') AS data,
    current_setting('server_version') AS version`);
  assert.equal(state.usr,'postgres'); assert.equal(state.db,'postgres');
  assert.equal(state.bind,''); assert.ok(state.local); assert.equal(state.data,join(owner.options.host,'data'));
  console.log('PostgreSQL',state.version,'private Unix socket, no TCP');

  stage='isolated installation';
  await owner.query(`CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT ALL ON TABLES TO anon,authenticated,service_role`);
  await owner.query(definition);
  stage='privileges';
  await checkPrivileges(owner);
  stage='nonce';
  await checkNonce(owner,workers);
  stage='sealed storage';
  await checkStorage(owner);
  stage='rolling quota';
  await owner.query(`INSERT INTO ${table}(event_id,reserved_at)
    SELECT lpad(to_hex(n),32,'0')::uuid,statement_timestamp()-interval '5 minutes'
    FROM generate_series(1,1498) AS s(n)`);
  await owner.query(`INSERT INTO ${table}(event_id,reserved_at)
    VALUES ($1::uuid,statement_timestamp()-interval '25 hours')`,[id(0)]);
  const writer=workers[0];
  assert.deepEqual(await reservePreviewSend(writer,id(0)),duplicate);
  async function race(key,reason) {
    const results = await Promise.allSettled(Array.from({length:20},(_,i)=>
      reservePreviewSend(workers[i%workers.length],key(i))));
    assert.equal(results.filter(r=>r.status==='fulfilled'&&r.value.allowed&&r.value.reason==='reserved').length,1);
    assert.equal(results.filter(r=>r.status==='fulfilled'&&!r.value.allowed&&r.value.reason===reason).length,19);
    console.log('20 concurrent requests, 1 accepted, 19',reason);
  }
  await race(()=>id(1),'duplicate');
  await race(i=>id(2+i),'quota');
  assert.deepEqual(await reservePreviewSend(writer,id(99)),no);
  assert.deepEqual(await reservePreviewSend(writer,id(1)),duplicate);
  await owner.query(`UPDATE ${table} SET reserved_at=statement_timestamp()-interval '25 hours'
    WHERE event_id=$1::uuid`,[id(1)]);
  assert.deepEqual(await reservePreviewSend(writer,id(1)),duplicate);
  assert.deepEqual(await reservePreviewSend(writer,id(99)),yes);
  assert.deepEqual(await reservePreviewSend(writer,id(100)),no);
  const counts=await owner.query(`SELECT count(*)::int AS total,
    (count(*) FILTER (WHERE reserved_at>statement_timestamp()-interval '24 hours'))::int AS recent FROM ${table}`);
  assert.deepEqual(counts.rows,[{total:1502,recent:1500}]);
}

async function run() {
  assert.equal(process.platform,'linux');
  assert.ok(process.getuid()!==0,'Requires an unprivileged Linux user');
  assert.ok(process.env.VERCEL !== '1' && !['production','preview'].includes(process.env.VERCEL_ENV),'Local runner only');
  const bin=postgresBin();
  Object.assign(process.env,{
    VERCEL_ENV:'preview', VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227',
    DATABASE_SCHEMA:'visa_os_preview',
  });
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
    execFileSync(join(bin,'initdb'),['-D',data,'--username=postgres','--encoding=UTF8','--locale=C',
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
    await check(pool('postgres'),[pool('postgres'),pool('postgres')]);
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
  console.log('PASS Preview quota 1500 / 24h, concurrency, deduplication and rollover');
}

if (process.argv.length===3 && process.argv[2]==='--run') {
  try { await run(); }
  catch (err) {
    const code=/^(?:[A-Z0-9]{5}|ERR_ASSERTION)$/.test(err?.code||'') ? err.code : 'CHECK_FAILED';
    console.error('Preview PostgreSQL test failed at',stage,code);
    process.exitCode=1;
  }
} else {
  assert.equal(process.argv.length,2);
  console.log('Static Preview checks passed. No database started.');
}
