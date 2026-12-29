// CI only. No hosted credentials, TCP listener, real mailbox, Vercel deployment or persistent database.
// Run in a private process, using the same Node 24 runtime as the other Gmail tests.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const scripts = dirname(fileURLToPath(import.meta.url));
const root = dirname(scripts);
const source = new URL('../src/', import.meta.url);
const flows = new URL('./gmail-qa/flows.integration.ts', import.meta.url);
let stage = 'setup';
const tasks = [];
const unexpected = [];
const clients = new Set();

// The application imports receive these bindings only inside this Node process.
// Post-response callbacks are flushed explicitly. Their Drizzle queries are not stubbed.
export let db, pool;
export function after(task) {
  assert.equal(typeof task, 'function');
  tasks.push(task);
}
export function cookies() {unexpected.push('cookies');throw Error('No request in scheduler');}
export function headers() {unexpected.push('headers');throw Error('No request in scheduler');}
export function vapidPublicKey() { return null; }
export function dispatchStaffPush() { unexpected.push('push'); throw Error('Push disabled'); }

function localImports() {
  const substitutes = new Set(['next/server', 'next/headers', '@/lib/db', '@/lib/web-push-crypto', '@/lib/push-service']);
  return registerHooks({resolve(id,ctx,next) {
    if (ctx.parentURL === flows.href || ctx.parentURL?.startsWith(source.href)) {
      // This process executes the actual worker outside Next's module loader.
      // Use the same empty server marker as the Vitest server environment.
      if (id==='server-only') return next('next/dist/compiled/server-only/empty.js',ctx);
      if (substitutes.has(id)) return {shortCircuit:true, url:import.meta.url};
      if (id.startsWith('@/') || id.startsWith('.')) {
        const file = id.startsWith('@/') ? new URL(id.slice(2), source) : new URL(id, ctx.parentURL);
        if (!file.pathname.endsWith('.mjs') && !file.pathname.endsWith('.ts')) file.pathname += '.ts';
        assert.ok(file.href.startsWith(source.href));
        return {shortCircuit:true, url:file.href};
      }
    }
    return next(id,ctx);
  }});
}

function postgresBin() {
  for (const base of ['node_modules', 'node_modules/embedded-postgres/node_modules']) {
    for (const pkg of ['@embedded-postgres','embedded-postgres']) {
      const dir = join(root,base,pkg);
      if (!existsSync(dir)) continue;
      for (const item of readdirSync(dir,{recursive:true,withFileTypes:true})) {
        if (item.name === 'initdb' && existsSync(join(item.parentPath,'postgres'))) return item.parentPath;
      }
    }
  }
  throw Error('Missing embedded PostgreSQL in the locked Linux dependencies.');
}

async function check(socket) {
  const {default:pg} = await import('pg');
  pool = new pg.Pool({user:'postgres', database:'postgres', host:socket, port:5432, ssl:false,
    max:5, connectionTimeoutMillis:5000, options:'-c search_path=pg_catalog,visa_os -c statement_timeout=5000'});
  pool.on('connect',client=>clients.add(client));
  pool.on('remove',client=>clients.delete(client));
  pool.on('error',()=>unexpected.push('pool'));
  const {rows:[state]} = await pool.query(`SELECT inet_server_addr() IS NULL AND inet_client_addr() IS NULL AS local,
    current_setting('listen_addresses') AS bind, current_setting('data_directory') AS dir,
    current_user AS usr, current_database() AS db, current_setting('server_version') AS version`);
  assert.ok(state.local && state.bind === '' && state.usr === 'postgres' && state.db === 'postgres');
  assert.equal(state.dir,join(socket,'data'));
  console.log('PostgreSQL',state.version,'isolated portal database, Unix socket only');
  stage = 'mail counter';
  const sql = readFileSync(join(root,'src/lib/visa-os-gmail/limites/proposition.sql'),'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS visa_os_mail\.portal_send_reservations/);
  await pool.query(sql);
  await pool.query(sql);
  stage = 'load portal modules';
  const hooks = localImports();
  try {
    const {drizzle} = await import('drizzle-orm/node-postgres');
    const schema = await import(new URL('db/schema.ts',source).href);
    db = drizzle(pool,{schema});
    const {runFlows} = await import(flows.href);
    await runFlows({pool,socket,tasks,stage:label=>{stage=label;}});
    assert.deepEqual(unexpected,[]);
    assert.equal(tasks.length,0);
  } finally { hooks.deregister(); }
}

async function run() {
  assert.equal(process.platform,'linux');
  assert.ok(process.getuid() !== 0, 'Use an unprivileged Linux account');
  assert.ok(!process.env.VERCEL && !['production','preview'].includes(process.env.VERCEL_ENV));
  assert.ok(!process.env.DATABASE_URL && !process.env.MIGRATION_DATABASE_URL);
  const bin = postgresBin();
  // A fresh environment isolates the feature flags from the runner and excludes all real secrets.
  // Only the Gmail code path is exercised in its production configuration. All HTTP is intercepted.
  process.env = {
    NODE_ENV:'test', VERCEL_ENV:'production', DATABASE_SCHEMA:'visa_os',
    TRANSACTIONAL_EMAIL_PROVIDER:'gmail-api', TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://visa.essafariavoyages.com',
    VISA_OS_GMAIL_MODE:'transactional', VISA_OS_GMAIL_ACCESS:'1', VISA_OS_GMAIL_UPDATES:'1',
    VISA_OS_GMAIL_STAFF:'1', VISA_OS_GMAIL_REGISTRATIONS:'1',
    VISA_OS_GMAIL_CLIENT_ID:'dummy-client', VISA_OS_GMAIL_CLIENT_SECRET:'dummy-secret',
    VISA_OS_GMAIL_REFRESH_TOKEN:'dummy-renewal', VISA_OS_GMAIL_QUEUE_KEY:'x'.repeat(43),
  };
  globalThis.fetch = async () => { unexpected.push('HTTP'); throw Error('Network disabled'); };
  const socket = await realpath(await mkdtemp(join(scripts,'.portal-pg-')));
  const data = join(socket,'data');
  const opts = {cwd:socket,env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C',HOME:socket,
    LD_LIBRARY_PATH:join(dirname(bin),'lib')}};
  let server, stopped;
  try {
    assert.ok(Buffer.byteLength(socket)<86);
    stage = 'private PostgreSQL';
    execFileSync(join(bin,'initdb'),['-D',data,'--username=postgres','--encoding=UTF8','--locale=C',
      '--auth-local=trust','--auth-host=reject','--no-sync'],{...opts,timeout:30000,stdio:'pipe'});
    server = spawn(join(bin,'postgres'),['-D',data,'-h','','-k',socket,'-p','5432','-c','unix_socket_permissions=0700'],
      {...opts,stdio:['ignore','ignore','pipe']});
    stopped = once(server,'close').catch(()=>unexpected.push('postgres'));
    let ready=false, logs='';
    server.stderr.on('data',buf=>{
      logs=(logs+buf).slice(-4096);
      if (logs.includes('database system is ready to accept connections')) ready=true;
    });
    for (let i=0;i<300 && !ready && !unexpected.length && server.exitCode===null;i++) await delay(50);
    assert.ok(ready,'Private PostgreSQL startup failed');
    await check(socket);
    stage = 'private connection teardown';
  } finally {
    // pg-pool can resolve end() as soon as idle clients leave its array.
    // Wait for each actual client end callback before signalling PostgreSQL.
    await pool?.end().catch(()=>unexpected.push('shutdown'));
    for (let n=0; clients.size && n<500; n++) await delay(10);
    if (clients.size) unexpected.push('drain');
    if (server) {
      if (server.exitCode===null) server.kill('SIGINT');
      await stopped;
    }
    await rm(socket,{recursive:true,force:true});
  }
  if (unexpected.length) console.error('Unexpected events:', [...new Set(unexpected)].join(','));
  assert.equal(clients.size,0);
  assert.deepEqual(unexpected,[]);
  console.log('PASS Portal integration, no external delivery and disposable PostgreSQL removed');
}

if (process.argv.length===3 && process.argv[2]==='--run') {
  run().catch(err=>{
    const code = err?.cause?.code ?? err?.code;
    const frames = String(err?.stack).match(/(?:flows\.integration\.ts|gmail-portal-integration\.mjs):\d+:\d+/g)?.slice(0,4);
    console.error('Gmail integration failed at',stage,/^[A-Z0-9_]{2,50}$/.test(code||'') ? code : 'CHECK_FAILED',frames?.join(' ')??'');
    process.exitCode=1;
  });
} else {
  assert.equal(process.argv.length,2);
  console.log('CI runner loaded. Pass --run to start an isolated database.');
}
