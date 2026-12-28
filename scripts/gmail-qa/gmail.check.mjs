import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendGmail, gmailReadiness } from '../../src/lib/visa-os-gmail/gmail.mjs';
import { composePortalMessage } from '../../src/lib/visa-os-gmail/messages/compose.mjs';
import { readMail } from '../../src/lib/visa-os-gmail/preview/read-mail.mjs';

const primary = 'info@essafariavoyages.com';
const scope = 'https://www.googleapis.com/auth/gmail.send';
const base = {DATABASE_SCHEMA:'visa_os', TRANSACTIONAL_EMAIL_PROVIDER: 'gmail-api', VERCEL_ENV: 'production',
  TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://visa.essafariavoyages.com', VISA_OS_GMAIL_MODE: 'transactional',
  VISA_OS_GMAIL_ACCESS:'1', VISA_OS_GMAIL_UPDATES:'1', VISA_OS_GMAIL_CLIENT_ID:'fake-client',
  VISA_OS_GMAIL_CLIENT_SECRET:'fake-secret', VISA_OS_GMAIL_REFRESH_TOKEN:'fake-refresh'};
const pilot = {VERCEL_ENV:'preview',DATABASE_SCHEMA:'visa_os_preview',VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227', VISA_OS_GMAIL_MODE:'internal-test', VERCEL_URL:'unit-123.vercel.app',
  TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://unit-123.vercel.app', VISA_OS_GMAIL_ACCESS:'0', VISA_OS_GMAIL_UPDATES:'0'};
const update = {eventId:'f373edbf-b5ad-4aa0-8880-bd8749940f0e', to:'agence+test@example.invalid', type:'DOCUMENT_REQUESTED'};
const sample = {...update, type:'INTERNAL_TEST', to:primary};
const token = {token_type:'Bearer', access_token:'fake-access', expires_in:3599, scope};
const fixture = 'dummy_1234567890123456789012345';
function init(t, {config={}, oauth=token, status=200, result={id:'test_id'}, used=0, failure=''}={}) {
  const savedEnv = process.env;
  process.env = {...base, ...config};
  t.after(()=>{process.env=savedEnv;});
  const state = {seen:false, connects:0, calls:[], releases:0};
  state.pool = {async connect(){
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
  assert.match(json.raw,/^[a-zA-Z0-9_-]+$/);
  const {headers,text:plain,html,images}=readMail(json.raw);
  assert.ok(headers.includes('From: ESSAFARIA VISA OS <notifications@essafariavoyages.com>\r\n'));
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
test('En production tests, campagnes et événements non permis restent bloqués',async t=>{
  const s=init(t,{config:{VISA_OS_GMAIL_UPDATES:'0'}});
  for (const type of ['INTERNAL_TEST','MARKETING','__proto__','APPLICATION_DECISION','DOCUMENT_REQUESTED','WALLET_ADJUSTED']) {
    assert.equal(await sendGmail(s.pool,{...update,type}),'blocked');
  }
  process.env.VISA_OS_GMAIL_UPDATES='1'; process.env.VISA_OS_GMAIL_ACCESS='0';
  assert.equal(await sendGmail(s.pool,{...update,type:'ACTIVATION'}),'blocked');
  assert.equal(s.connects,0);
});
test('Une seule adresse, sans en-tête injecté, avant la réservation',async t=>{
  const s=init(t);
  for (const to of ['x@example.com\r\nBcc:a@example.com', 'a@b.c,c@d.e','a@b.c;c@d.e','<x@x.fr>','ab@domain','x@y.fr\n',
    'x @x.fr','a@bad-.fr','x@a..fr','a..b@example.fr','a@c.fr@d.fr','é@x.fr','a'.repeat(65)+'@x.fr',undefined,['a@x.fr']]){
    assert.equal(await sendGmail(s.pool,{...update,to}),'invalid',String(to));
  }
  assert.equal(s.connects,0);
});
test('Lien hostile ou presque expiré refusé',async t=>{
  const s=init(t);
  for(const [path,delta] of [['https://host.test/',100000],['/reset-access/'+fixture,8000],['/activate/'+fixture,100000]]){
    assert.equal(await sendGmail(s.pool,{...update,type:'PASSWORD_RESET',path,expiresAt:new Date(Date.now()+delta)}),'invalid');
  }
  assert.equal(s.connects,0);
});
test('Réinitialisation · fenêtre de 24 h réservée aux agences identifiées',async t=>{
  const s=init(t,{config:{VISA_OS_GMAIL_STAFF:'1'}});
  const input={...update,type:'PASSWORD_RESET',path:'/reset-access/'+fixture,expiresAt:new Date(Date.now()+24*3600000)};
  for (const audience of [undefined,'staff']) {
    assert.equal(await sendGmail(s.pool,{...input,audience}),'invalid');
  }
  assert.equal(await sendGmail(s.pool,{...input,audience:'agency',expiresAt:new Date(Date.now()+25*3600000)}),'invalid');
  assert.equal(s.connects,0);
  assert.equal(s.calls.length,0);
  assert.equal(await sendGmail(s.pool,{...input,audience:'agency'}),'accepted');
  const {text,html}=parse(s);
  assert.equal(text,composePortalMessage({...input,audience:'agency'}).text);
  assert.ok(html.includes('href="https://visa.essafariavoyages.com'+input.path+'"'));
});
for (const [type, hours, route,locale] of [
  ['PASSWORD_RESET',2,'/reset-access/','ar'],['ACTIVATION',24,'/reset-access/','fr'],
  ['REGISTRATION_ACTIVATION',72,'/activate/','fr'],['DOCUMENT_REQUESTED',0,'','ar'],['APPLICATION_DECISION',0,'','en']]) {
  test('Relecture MIME et correspondance du modèle '+type,async t=>{
    const s=init(t);
    const input={...update,type,locale, ...(route?{path:route+fixture,expiresAt:new Date(Date.now()+hours*3600000)}:{}),
      name:'name-ignored', link:'https://attacker.invalid/evil', outcome:'APPROVED',replyTo:'attacker@invalid.test',cc:'private@example.invalid'};
    assert.equal(await sendGmail(s.pool,input),'accepted');
    const {headers,subject,text,html,images}=parse(s);
    assert.ok(headers.includes('To: '+update.to+'\r\n'));
    assert.match(headers,/^Content-Type: multipart\/alternative;/m);
    assert.deepEqual({subject,text},composePortalMessage(input));
    assert.doesNotMatch(headers+subject+text+html,/attacker|name-ignored|APPROVED|private@/);
    const links=Array.from(html.matchAll(/\shref="([^"]*)"/gi),m=>m[1]);
    assert.deepEqual(links,text.match(/https?:\/\/\S+/g)??[]);
    assert.deepEqual(links,['https://visa.essafariavoyages.com'+(route?route+fixture:'/portal')]);
    assert.ok(images.length===2 || images.length===3);
    for (const {id} of images) assert.ok(html.includes('src="cid:'+id+'"'));
    assert.equal(await sendGmail(s.pool,input),'duplicate');
    assert.equal(s.calls.length,2);
  });
}
test('Aucun contact réseau si quota atteint',async t=>{
  const s=init(t,{used:1500});
  assert.equal(await sendGmail(s.pool,update),'quota');
  assert.equal(s.calls.length,0);
});
test('Le contrôle MIME refuse une redirection, un autre espace et une image distante',async t=>{
  const s=init(t);
  assert.equal(await sendGmail(s.pool,update),'accepted');
  const raw=JSON.parse(s.calls[1].body).raw;
  const wire=Buffer.from(raw,'base64url').toString();
  const {html}=readMail(raw);
  const encode=markup=>Buffer.from(markup).toString('base64').match(/.{1,76}/g).join('\r\n');
  const initial=encode(html);
  assert.ok(wire.includes(initial));
  for (const altered of [
    html.replace('/portal"','/portal?redirect=https://example.invalid/"'),
    html.replace('/portal"','/admin"'),
    html.replace(/src="cid:[^"]+"/,'src="https://example.invalid/image"'),
  ]) {
    assert.ok(altered!==html);
    const changed=Buffer.from(wire.replace(initial,encode(altered))).toString('base64url');
    assert.throws(()=>readMail(changed), {message:'INVALID_PREVIEW_MIME'});
  }
  assert.equal(s.calls.length,2);
});
test('Aucun contact réseau si la base est en panne',async t=>{
  const s=init(t,{failure:'db'});
  assert.equal(await sendGmail(s.pool,update),'reservation_failed');
  assert.equal(s.calls.length,0);
});
for(const [label,scenario] of [['autorisation trop large',{oauth:{...token,scope:scope+' profile'}}],
  ['jeton expiré',{oauth:{...token,expires_in:0}}],['type inattendu',{oauth:{...token,token_type:'Basic'}}],
  ['révocation',{failure:'revoked'}],['indisponibilité',{failure:'oauth'}]]) {
  test('OAuth stop sur '+label,async t=>{
    const s=init(t,scenario);
    assert.equal(await sendGmail(s.pool,update),'auth_failed');
    assert.equal(s.calls.length,1);
  });
}
for (const [label,scenario,want] of [['interruption',{failure:'timeout'},'unknown'],['erreur serveur',{status:503},'unknown'],
  ['identifiant manquant',{result:{}},'unknown'],['réponse illisible',{failure:'json'},'unknown'],
  ['identifiant refusé',{status:401},'rejected'],['droits',{status:403},'rejected'],['limite Google',{status:429},'throttled']]){
  test('Pas de renvoi automatique en cas de '+label,async t=>{
    const s=init(t,scenario);
    assert.equal(await sendGmail(s.pool,update),want);
    assert.equal(await sendGmail(s.pool,update),'duplicate');
    assert.equal(s.calls.length,2);
  });
}
test('Preview utilise le domaine Vercel courant si l’origine est absente',()=>{
  const cfg={...base,...pilot};
  delete cfg.TRANSACTIONAL_EMAIL_APP_ORIGIN;
  assert.equal(gmailReadiness(cfg).ready,true);
  delete cfg.VERCEL_URL;
  assert.equal(gmailReadiness(cfg).ready,false);
});
test('Distingue un quota 403 et un refus de droits, sans divulguer les détails',async t=>{
  const s=init(t,{status:403,result:{error:{message:'hidden',errors:[{reason:'userRateLimitExceeded'}]}}});
  assert.equal(await sendGmail(s.pool,update),'throttled');
});

test('Refus de toute confusion entre une Preview et le futur environnement réel', async t=>{
  const s=init(t);
  for (const delta of [
    {DATABASE_SCHEMA:undefined},{DATABASE_SCHEMA:'visa_os_preview'}, {DATABASE_SCHEMA:'public'},
    {VISA_OS_MAIL_PREVIEW_SEAL_KEY:'dummy'},{VISA_OS_MAIL_PREVIEW_TO:'qa@example.invalid'},
    {VERCEL_GIT_COMMIT_REF:pilot.VERCEL_GIT_COMMIT_REF},
    {...pilot,VISA_OS_GMAIL_STAFF:'1'},{...pilot,VISA_OS_GMAIL_REGISTRATIONS:'1'},
    {...pilot,DATABASE_SCHEMA:'visa_os'},{...pilot,VERCEL_GIT_COMMIT_REF:'main'}
  ]) {
    process.env={...base,...delta};
    assert.equal(await sendGmail(s.pool,update),'disabled');
  }
  assert.equal(s.connects,0); assert.equal(s.calls.length,0);
});
test('Envois vers le personnel et les demandeurs sans compte désactivables indépendamment',async t=>{
  const s=init(t);
  for(const type of ['REGISTRATION_SUBMITTED','CANCELLATION_REQUESTED','RECOVERY_REQUESTED','TOPUP_REQUESTED',
    'REGISTRATION_FILES_RECEIVED','APPLICATION_ASSIGNED','DOCUMENT_REQUEST_FULFILLED']){
    assert.equal(await sendGmail(s.pool,{...update,type,audience:'staff'}),'blocked');
    assert.equal(await sendGmail(s.pool,{...update,type}),'blocked');
  }
  for (const type of ['REGISTRATION_RECEIVED','REGISTRATION_INFORMATION','REGISTRATION_DECLINED','REGISTRATION_FOLLOWUP']) {
    assert.equal(await sendGmail(s.pool,{...update,type}),'blocked');
  }
  assert.equal(s.connects,0);assert.equal(s.calls.length,0);
});
