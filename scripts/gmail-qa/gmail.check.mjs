import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendGmail, gmailReadiness } from '../../src/lib/visa-os-gmail/gmail.mjs';
import { fixture as demo } from '../../src/lib/visa-os-gmail/preview/fixtures.mjs';
import { variants } from '../../src/lib/visa-os-gmail/messages/catalog.mjs';
import { readMail } from '../../src/lib/visa-os-gmail/preview/read-mail.mjs';

const primary = 'info@essafariavoyages.com';
const scope = 'https://www.googleapis.com/auth/gmail.send';
const base = {NODE_ENV:'test',VISA_OS_GMAIL_QUEUE_KEY:'a'.repeat(43),DATABASE_SCHEMA:'visa_os', TRANSACTIONAL_EMAIL_PROVIDER: 'gmail-api', VERCEL_ENV: 'production',
  TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://visa.essafariavoyages.com', VISA_OS_GMAIL_MODE: 'transactional',
  VISA_OS_GMAIL_ACCESS:'1', VISA_OS_GMAIL_UPDATES:'1', VISA_OS_GMAIL_CLIENT_ID:'fake-client',
  VISA_OS_GMAIL_CLIENT_SECRET:'fake-secret', VISA_OS_GMAIL_REFRESH_TOKEN:'fake-refresh'};
const pilot = {VERCEL_ENV:'preview',DATABASE_SCHEMA:'visa_os_preview',VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227', VISA_OS_GMAIL_MODE:'internal-test', VERCEL_URL:'unit-123.vercel.app',
  TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://unit-123.vercel.app', VISA_OS_GMAIL_ACCESS:'0', VISA_OS_GMAIL_UPDATES:'0'};
const update = {...demo('09','fr',Date.now()),eventId:'f373edbf-b5ad-4aa0-8880-bd8749940f0e', to:'agence+test@example.invalid', type:'DOCUMENT_REQUESTED'};
const sample = {eventId:update.eventId, type:'INTERNAL_TEST', to:primary};
const token = {token_type:'Bearer', access_token:'fake-access', expires_in:3599, scope};
const fixture = 'dummy_1234567890123456789012345';
function init(t, {config={}, oauth=token, status=200, result={id:'test_id'}, used=0, failure=''}={}) {
  const savedEnv = process.env;
  process.env = {...base, ...config};
  t.after(()=>{process.env=savedEnv;});
  const state = {seen:false, connects:0, calls:[], releases:0};
  state.pool = {async query(sql,params){
    assert.ok(sql.includes("state='submitting'")&&sql.includes("state='leased'")&&sql.includes("lease_until>clock_timestamp()"));
    return {rows:failure==='fence'?[]:[{event_id:params[1]}]};
  },async connect(){
    state.connects++;
    if (failure==='db') throw Error('must not leak');
    return {release(){state.releases++;}, async query(sql) {
      if (sql.trim().startsWith('SELECT EXISTS')) return {rows:[{duplicate:state.seen,used}]};
      if (sql.startsWith('COMMIT')) {state.seen=true;return {command:'COMMIT'};}
      return {rowCount:1};
    }};
  }};
  t.mock.method(globalThis,'fetch',async (url, args)=>{
    state.calls.push({url, ...args, released:state.releases});
    if (url==='https://oauth2.googleapis.com/token') {
      if (failure==='oauth') throw Error('private info');
      return Response.json(oauth,{status:failure==='revoked'?400:200});
    }
    if (failure==='timeout') throw Error('private server message');
    if (failure==='json') return new Response('not-json');
    return Response.json(result,{status});
  });
  return state;
}

function parse(s) {
  const [a,b]=s.calls;
  assert.equal(a.url,'https://oauth2.googleapis.com/token');
  assert.deepEqual(Object.fromEntries(a.body),{client_id:'fake-client',client_secret:'fake-secret',
    refresh_token:'fake-refresh',grant_type:'refresh_token'});
  assert.equal(b.url,'https://gmail.googleapis.com/gmail/v1/users/info%40essafariavoyages.com/messages/send');
  for(const call of [a,b]){
    assert.equal(call.released,1);
    assert.equal(call.redirect,'error'); assert.equal(call.cache,'no-store');
    assert.equal(call.method,'POST'); assert.ok(call.signal instanceof AbortSignal);
  }
  assert.equal(b.headers.authorization,'Bearer fake-access');
  const json=JSON.parse(b.body);
  assert.deepEqual(Object.keys(json),['raw']);
  assert.ok(/^[a-zA-Z0-9_-]+$/.test(json.raw));
  const {headers,text:plain,html,images}=readMail(json.raw);
  assert.ok(headers.includes('From: ESSAFARIA VISA OS <partenaires@essafariavoyages.com>\r\n'));
  assert.ok(headers.includes('Reply-To: visa@essafariavoyages.com\r\n'));
  assert.equal((headers.match(/^To:/gmi)??[]).length,1);
  assert.doesNotMatch(headers,/^(Bcc|Cc|Attachment|Content-Disposition):/mi);
  // readMail checks the 76-character limit on every base64 leaf, including images.
  const parts=[...headers.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)];
  assert.ok(parts.every(p=>p[0].length<=75));
  const subject=parts.map(p=>Buffer.from(p[1],'base64').toString()).join('');
  const text=plain.replace(/\r\n/g,'\n');
  return {subject,text,headers,html,images};
}
test('Désactivé sans environnement ni secrets',()=>assert.equal(gmailReadiness({}).ready,false));
test('Blocage de tout mélange Preview et Production',async t=>{
  const s=init(t);
  for (const cfg of [{VERCEL_ENV:'preview'}, {VERCEL_ENV:'development'}, {VISA_OS_GMAIL_MODE:'internal-test'},
    {TRANSACTIONAL_EMAIL_PROVIDER:'brevo'}, {VISA_OS_GMAIL_REFRESH_TOKEN:''}, {VISA_OS_GMAIL_CLIENT_SECRET:'s\n'},
    {TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://visa.essafariavoyages.com.test'},
    {...pilot,VISA_OS_GMAIL_ACCESS:'1'}, {...pilot,VERCEL_URL:'unit.example.invalid'}, {...pilot,VERCEL_ENV:'production'}]){
    process.env={...base,...cfg};
    assert.equal(await sendGmail(s.pool,update),'disabled');
  }
  assert.equal(s.connects,0);assert.equal(s.calls.length,0);
});
test('Preview accepte uniquement un test artificiel sans lien vers la boîte interne',async t=>{
  const s=init(t,{config:pilot});
  for (const bad of [update,{...sample,to:update.to},{...sample,path:'/activate/'+fixture},{...sample,expiresAt:new Date()}]) {
    assert.equal(await sendGmail(s.pool,bad),'blocked');
  }
  assert.equal(s.connects,0);
  assert.equal(await sendGmail(s.pool,{...sample,subject:'faux',body:'secret',name:'someone'}),'accepted');
  const m=parse(s);
  assert.ok(m.headers.includes('To: '+primary+'\r\n'));
  assert.match(m.headers,/^Content-Type: text\/plain; charset=UTF-8$/m);
  assert.equal(m.html,'');
  assert.deepEqual(m.images,[]);
  assert.doesNotMatch(m.text,/https?|secret|someone/);
  assert.doesNotMatch(m.subject,/faux/);
});

const active={VISA_OS_GMAIL_REGISTRATIONS:'1',VISA_OS_GMAIL_STAFF:'1'};
const lease="88556ed5-1ef4-4d5f-9b86-24d52f53c1f3";
const send=(s,m=update,fresh=m)=>sendGmail(s.pool,m,{lease,confirm:async()=>fresh});
test('Never send a pilot or notification from production, no direct calls without a fenced claim',async t=>{
 const s=init(t,{config:active});
 for(const m of [sample,{...update,type:'DELIVERY_PROBE'},{...update,type:'APPLICATION_COMPLETED'},
  {...update,type:'NEWSLETTER'},{...update,audience:'staff'},{...update,type:'TOPUP_REQUESTED'}]){
   assert.equal(await send(s,m),'blocked');
 }
 assert.equal(await sendGmail(s.pool,update),'blocked');
 assert.equal(s.calls.length+s.connects,0);
});
test('Recipient and link injection fail before quota and OAuth',async t=>{
 const s=init(t);
 for(const to of ['invalid','first@example.invalid,second@example.invalid','qa@example.invalid\r\nBcc: x',' qa@example.invalid','qa@x..example','a@-x.invalid','<a@example.invalid>','.a@example.invalid','a@example.invalid;']){
   assert.equal(await send(s,{...update,to}),'invalid');
 }
 for(const m of [{...update,path:'/admin'},{...update,expiresAt:new Date()},{...update,facts:{...update.facts,reference:'foo\r\nX: x'}}])
   assert.equal(await send(s,m),'invalid');
 assert.equal(s.calls.length+s.connects,0);
});
for(const [name,config] of Object.entries({pilotKey:{VISA_OS_MAIL_PREVIEW_SEAL_KEY:'x'},pilotTo:{VISA_OS_MAIL_PREVIEW_TO:''},
 gmailBranch:{VERCEL_GIT_COMMIT_REF:pilot.VERCEL_GIT_COMMIT_REF},disabled:{VISA_OS_GMAIL_ACCESS:'0',VISA_OS_GMAIL_UPDATES:'0'},
 wrongSchema:{DATABASE_SCHEMA:'visa_os_preview'},origin:{TRANSACTIONAL_EMAIL_APP_ORIGIN:'http://visa.essafariavoyages.com'},
 noQueue:{VISA_OS_GMAIL_QUEUE_KEY:''}}))test('Disabled with bad production configuration · '+name,async t=>{
 const s=init(t,{config});
 assert.equal(await send(s),'disabled');assert.equal(s.connects,0);assert.equal(s.calls.length,0);
});
for(const [number] of variants)for(const locale of ['fr','ar','en'])test('Gmail request · '+number+' · '+locale,async t=>{
 const s=init(t,{config:active});
 const input={...demo(number,locale,Date.now()),eventId:update.eventId};
 assert.equal(await send(s,input),'accepted');
 assert.equal(s.calls.length,2);
 const m=parse(s);
 assert.ok(m.headers.includes('To: '+input.to+'\r\n')&&m.subject.length>4&&m.html.includes('lang="'+locale+'"'));
 assert.ok(!/https:\/\/visa\.|fake-secret|fake-refresh|fake-access/i.test(m.text+m.html));
 assert.equal(m.images.length,number==='01'?6:number.startsWith('02')?3:2);
});
for(const [name,options,expected,n] of [
 ['full',{used:1500},'quota',0],['database',{failure:'db'},'reservation_failed',0],
 ['token request',{failure:'oauth'},'auth_failed',1],['revocation',{failure:'revoked'},'auth_failed',1],
 ['unknown scope',{oauth:{...token,scope:undefined}},'auth_failed',1],
 ['scope escalation',{oauth:{...token,scope:scope+' profile'}},'auth_failed',1],
 ['invalid bearer',{oauth:{...token,token_type:'invalid'}},'auth_failed',1],
 ['short bearer',{oauth:{...token,expires_in:30}},'auth_failed',1],
 ['lease expired',{failure:'fence'},'reservation_failed',1],
 ['timeout',{failure:'timeout'},'unknown',2],['broken json',{failure:'json'},'unknown',2],
 ['bad id',{result:{}},'unknown',2],['server failure',{status:503},'unknown',2],
 ['provider refusal',{status:403},'rejected',2],['quota 403',{status:403,result:{error:{errors:[{reason:'dailyLimitExceeded'}]}}},'throttled',2],
 ['quota 429',{status:429},'throttled',2],['saturated last place',{used:1499},'accepted',2]
])test('Delivery outcome · '+name,async t=>{
 const s=init(t,options);
 assert.equal(await send(s),expected);
 assert.equal(s.calls.length,n);
});
for(const [name,fresh] of [['revoked',null],['address',{...update,to:'other@example.invalid'}],
 ['another event',{...update,eventId:lease}],['staff',{...update,audience:'staff'}],
 ['promotion',{...update,type:'TOPUP_REQUESTED'}]])test('Final check after OAuth · '+name,async t=>{
 const s=init(t,{config:active});
 assert.equal(await send(s,update,fresh),'blocked');assert.equal(s.calls.length,1);
});
test('No send with an expired link or unavailable final eligibility read',async t=>{
 const s=init(t);const request={...demo('03','fr',Date.now()),eventId:update.eventId};
 assert.equal(await send(s,request,{...request,expiresAt:new Date()}),'expired');
 assert.equal(await sendGmail(s.pool,update,{lease,confirm:async()=>{throw Error('unavailable');}}),'reservation_failed');
 assert.equal(s.calls.length,2);
});
