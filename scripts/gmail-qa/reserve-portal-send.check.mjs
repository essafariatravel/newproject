import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { reservePortalSend as reserve } from '../../src/lib/visa-os-gmail/limites/reserve-portal-send.mjs';

const id = n => 'dddddddd-1234-4234-8234-' + n.toString(16).padStart(12, '0');
const DAY = 86400000;
const YES = { allowed: true, reason: 'reserved' };
const NO = { allowed: false, reason: 'quota' };
const DUP = { allowed: false, reason: 'duplicate' };

// Simule plusieurs pools accédant au même état PostgreSQL, sans connexion réelle.
// Vérifie le contrat SQL attendu sans prétendre exécuter le moteur PostgreSQL.
function database(initial = 0) {
  const rows = new Map();
  const db = { rows, now: Date.UTC(2026, 11, 27, 9, 0), connected: 0, released: 0, discarded: 0 };
  const waiters = new Map();
  for (let i=1; i<=initial; i++) rows.set(id(i), db.now - 5000);
  db.pool = (fail = '') => ({
    async connect() {
      if (fail === 'connect') throw Error('private host');
      db.connected++;
      let unlock, active = false, pending, released = false;
      function finish() {
        if (unlock) unlock();
        unlock = undefined;
        pending = undefined;
        active = false;
      }
      return {
        release(discard) {
          assert.ok(!released);
          if (discard) db.discarded++;
          else assert.ok(!active);
          finish(); released = true; db.released++;
        },
        async query(sql, vals = []) {
          assert.ok(!released);
          const q = sql.trim().replace(/\s+/g,' ');
          if (q === 'BEGIN ISOLATION LEVEL READ COMMITTED') {
            active = true;
            return {};
          }
          if (q === 'ROLLBACK') {
            if (fail === 'rollback') throw Error('private connection');
            finish(); return { command:'ROLLBACK' };
          }
          assert.ok(active);
          if (q.startsWith('SET LOCAL')) return {};
          if (q.startsWith('SELECT pg_catalog.pg_advisory_xact_lock')) {
            if (fail === 'lock') throw Error('private username');
            const old = waiters.get(q);
            const promise = new Promise(resolve => { unlock = resolve; });
            waiters.set(q, promise);
            if (old) await old;
            return { rowCount: 1 };
          }
          assert.ok(unlock);
          if (q.startsWith('SELECT EXISTS')) {
            assert.match(q,/WHERE event_id = \$1::uuid/);
            assert.ok(q.includes("reserved_at > statement_timestamp() - INTERVAL '24 hours'"));
            assert.ok(q.includes('LIMIT $2::integer'));
            assert.equal(vals[1],1500);
            if (fail === 'invalid') return { rows:[{ duplicate:false, used:null }] };
            if (fail === 'read' || fail === 'rollback') throw Error('sensitive data');
            const used = [...rows.values()].filter(time=>time>db.now-DAY).length;
            return {rows: [{duplicate:rows.has(vals[0].toLowerCase()), used}]};
          }
          if (q.startsWith('INSERT INTO')) {
            assert.ok(q.includes('ON CONFLICT (event_id) DO NOTHING'));
            if (fail === 'write') throw Error('private db');
            if (fail === 'conflict') return {rowCount:0};
            assert.ok(!rows.has(vals[0].toLowerCase()));
            pending = [vals[0].toLowerCase(), db.now];
            return {rowCount:1};
          }
          if (q === 'COMMIT') {
            if (fail === 'aborted') { finish(); return {command:'ROLLBACK'}; }
            if (pending) rows.set(...pending);
            finish();
            if (fail === 'ambiguous') throw Error('private transport');
            return {command:'COMMIT'};
          }
          throw Error('Instruction inattendue dans la doublure');
        },
      };
    },
  });
  return db;
}

test('Une réservation ne réussit qu’une fois, UUID insensible à la casse',async()=>{
  const db = database();
  assert.deepEqual(await reserve(db.pool(),id(1)), YES);
  assert.deepEqual(await reserve(db.pool(),id(1).toUpperCase()), DUP);
  assert.equal(db.rows.size,1);
  assert.equal(db.released,2);
});
test('Rejet local de toute identité libre, du jeton brut et de l’UUID nul',async()=>{
  const db = database();
  for (const bad of ['', 'nobody@example.invalid', 'raw-token', '00000000-0000-0000-0000-000000000000', id(1)+' ', {}, null]) {
    await assert.rejects(reserve(db.pool(),bad),/PORTAL_MAIL_EVENT_ID_INVALID/);
  }
  assert.equal(db.connected,0);
});
test('Le 1 500e est autorisé, le 1 501e est refusé et les doublons restent distincts',async()=>{
  const db=database(1499);
  assert.deepEqual(await reserve(db.pool(),id(1500)),YES);
  assert.deepEqual(await reserve(db.pool(),id(1501)),NO);
  assert.deepEqual(await reserve(db.pool(),id(1500)),DUP);
  assert.equal(db.rows.size,1500);
});
test('Une place se libère après 24 h exactes mais le même UUID reste interdit',async()=>{
  const db=database(1500);
  db.now += DAY - 5001;
  assert.deepEqual(await reserve(db.pool(),id(1501)),NO);
  db.now++;
  assert.deepEqual(await reserve(db.pool(),id(1501)),YES);
  assert.deepEqual(await reserve(db.pool(),id(1)),DUP);
});
test('Vingt instances réclament une seule place simultanément',async()=>{
  const db=database(1499);
  const r=await Promise.all(Array.from({length:20},(_,i)=>reserve(db.pool(),id(2000+i))));
  assert.equal(r.filter(v=>v.allowed).length,1);
  assert.equal(r.filter(v=>v.reason==='quota').length,19);
  assert.equal(db.rows.size,1500);
  assert.equal(db.released,20);
});
test('Vingt instances réclament le même événement simultanément',async()=>{
  const db=database();
  const r=await Promise.all(Array.from({length:20},()=>reserve(db.pool(),id(1))));
  assert.equal(r.filter(v=>v.allowed).length,1);
  assert.equal(r.filter(v=>v.reason==='duplicate').length,19);
  assert.equal(db.rows.size,1);
});
test('Un conflit sur clé unique ne donne aucune permission d’envoi',async()=>{
  const db=database();
  assert.deepEqual(await reserve(db.pool('conflict'),id(1)),DUP);
});
for (const stage of ['connect','lock','read','invalid','write','aborted','rollback']) {
  test('Refus en cas de panne ou donnée invalide, étape '+stage,async()=>{
    const db=database();
    await assert.rejects(reserve(db.pool(stage),id(1)), {message:'PORTAL_MAIL_RESERVATION_UNAVAILABLE'});
    assert.equal(db.rows.size,0);
    assert.equal(db.discarded,db.connected);
    assert.equal(db.released,db.connected);
  });
}
test('Réponse perdue après COMMIT, nouvelle tentative bloquée',async()=>{
  const db=database();
  await assert.rejects(reserve(db.pool('ambiguous'),id(1)),/PORTAL_MAIL_RESERVATION_UNAVAILABLE/);
  assert.deepEqual(await reserve(db.pool(),id(1)),DUP);
  assert.equal(db.rows.size,1);
});
test('La proposition ne conserve que l’UUID et un horodatage serveur',async()=>{
  const sql=await readFile(new URL('../../src/lib/visa-os-gmail/limites/proposition.sql',import.meta.url),'utf8');
  assert.match(sql,/event_id uuid PRIMARY KEY/);
  assert.match(sql,/reserved_at timestamptz NOT NULL DEFAULT statement_timestamp\(\)/);
  const counter=sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS visa_os_mail.portal_send_reservations'),sql.indexOf('CREATE INDEX'));
  assert.ok(counter.length>100);
  assert.match(sql,/FORCE ROW LEVEL SECURITY/);
  assert.match(sql,/REVOKE ALL ON SCHEMA visa_os_mail FROM PUBLIC/);
  assert.doesNotMatch(sql,/\b(?:drop|truncate)\s+(?:schema|table)\b|visa_os(?:_mail)?_preview\.|\bvisa_os\./i);
  assert.doesNotMatch(counter,/\b(text|varchar|bytea|jsonb?|email|token|recipient)\b/i);
});
