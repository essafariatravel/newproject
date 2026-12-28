import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { handleServerMail as run } from '../../src/lib/visa-os-gmail/preview/authorize.mjs';
const host='newproject-qatest-essafaria-travel-s-projects.vercel.app';
const origin='https://'+host,returnUrl=origin+'/api/visa-os-mail-server';
const scope='https://www.googleapis.com/auth/gmail.send';
const cfg={VERCEL_ENV:'preview',VERCEL_URL:host,VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227',
 DATABASE_SCHEMA:'visa_os_preview',VISA_OS_GMAIL_MODE:'internal-test',VISA_OS_MAIL_PREVIEW_TO:'info@essafariavoyages.com'};
const form={action:'authorize',id:'988090627402-synthetic-test-only.apps.googleusercontent.com',credential:'example-only-placeholder'};
function fake(t,mode='ok'){
 const env=process.env;
 process.env={...cfg,VISA_OS_MAIL_PREVIEW_SEAL_KEY:randomBytes(32).toString('base64url')};
 t.after(()=>{process.env=env});
 const s={mail:[],tokens:[],queries:0,record:null,attempted:false};
 const pool={
   async query(sql,args=[]){
     s.queries++;
     assert.match(sql,/visa_os_mail_preview\./);
     assert.doesNotMatch(sql,/visa_os_mail\./);
     if(sql.includes('AS registered'))return {rows:[{registered:!!s.record,attempted:s.attempted}]};
     if(sql.startsWith('INSERT INTO visa_os_mail_preview.setup_nonce')){s.nonce=args[0];return {rowCount:1};}
     if(sql.includes('nonce_hash=$1')){const pass=s.nonce===args[0];s.nonce=null;return {rowCount:Number(pass)};}
     if(sql.startsWith('DELETE FROM'))return {rowCount:0};
     if(sql.startsWith('INSERT INTO visa_os_mail_preview.oauth_connection')){
       if(mode==='save-failed')throw Error('private');
       s.record=args[0];return {rowCount:1};
     }
     if(sql.startsWith('SELECT sealed_refresh_token'))return {rows:[{sealed_refresh_token:s.record}]};
     throw Error('unexpected query');
   },
   async connect(){
     return {release(){},async query(sql){
       if(sql.trim().startsWith('SELECT EXISTS'))return {rows:[{duplicate:s.attempted,used:mode==='quota'?1500:0}]};
       if(sql.startsWith('COMMIT')){s.attempted=mode!=='quota';return {command:'COMMIT'};}
       return {rowCount:1};
     }};
   }
 };
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   assert.equal(init.method,'POST');assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');
   if(url==='https://oauth2.googleapis.com/token'){
     const body=Object.fromEntries(init.body);
     s.tokens.push(body);
     const first=body.grant_type==='authorization_code';
     if(!first&&mode==='revoked')return Response.json({error:'invalid_grant'},{status:400});
     return Response.json({scope:mode==='broad'?scope+' profile':scope,token_type:'Bearer',expires_in:3599,
       access_token:first?'first-test-only':'after-refresh-test-only',
       ...(first&&mode!=='no-offline'?{refresh_token:'test-renewal-data'}:{})});
   }
   assert.equal(url,'https://gmail.googleapis.com/gmail/v1/users/info%40essafariavoyages.com/messages/send');
   assert.equal(init.headers.authorization,'Bearer after-refresh-test-only');
   s.mail.push(Buffer.from(JSON.parse(init.body).raw,'base64url').toString());
   if(mode==='ambiguous')throw Error('network');
   return Response.json({id:'fake-message'});
 });
 s.get=(query='',cookie='')=>run(new Request(returnUrl+query,{headers:{host,cookie}}),pool);
 s.post=(fields=form,from=origin)=>run(new Request(returnUrl,{method:'POST',headers:{host,origin:from,'sec-fetch-site':'same-origin'},body:new URLSearchParams(fields)}),pool);
 s.start=async()=>{
   const res=await s.post();assert.equal(res.status,303);
   s.location=new URL(res.headers.get('location'));s.params=s.location.searchParams;
   s.session=res.headers.get('set-cookie');
   s.cookie=s.session.split(';')[0];
   s.query='?code=code-for-mock&state='+s.params.get('state');
 };
 s.finish=async()=>{const r=await s.get(s.query,s.cookie);assert.equal(r.status,303);return new URL(r.headers.get('location')).searchParams.get('result')};
 return s;
}
test('Désactivé en production, autre branche, mauvais schéma ou clé absente',async t=>{
 const s=fake(t),good=process.env;
 for(const wrong of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{VERCEL_URL:'not-the-deployment'},{DATABASE_SCHEMA:'visa_os'},{VISA_OS_MAIL_PREVIEW_SEAL_KEY:''},{VISA_OS_GMAIL_UPDATES:'1'}]){
  process.env={...good,...wrong};assert.equal((await s.get()).status,404);
 }
 assert.equal(s.queries,0);
});
test('Origine étrangère et projet Google externe refusés',async t=>{
 const s=fake(t);assert.equal((await s.post(form,'https://other.invalid')).status,403);
 assert.match((await s.post({...form,id:'untrusted'})).headers.get('location'),/blocked/);
 assert.equal(s.queries,1);assert.equal(s.tokens.length,0);
});
test('Session scellée, consentement limité et code lié au navigateur',async t=>{
 const s=fake(t);await s.start();
 assert.equal(s.location.origin,'https://accounts.google.com');
 assert.equal(s.params.get('redirect_uri'),returnUrl);assert.equal(s.params.get('scope'),scope);
 assert.equal(s.params.get('access_type'),'offline');assert.equal(s.params.get('prompt'),'consent');
 assert.match(s.session,/HttpOnly; Secure; SameSite=Lax; Max-Age=600/);
 assert.doesNotMatch(s.session+s.location.href,/example-only-placeholder/);
 assert.notEqual(s.nonce,s.params.get('state'));assert.equal(s.params.get('code_challenge_method'),'S256');
});
test('Un code seul, un état modifié ou un cookie falsifié ne déclenchent aucun appel',async t=>{
 const s=fake(t);await s.start();
 for(const [q,c] of [[s.query,''],[s.query+'x',s.cookie],[s.query,s.cookie+'xyz'],[s.query+'&state=second',s.cookie]]){
  assert.match((await s.get(q,c)).headers.get('location'),/stale/);
 }
 assert.equal(s.tokens.length,0);
});
test('Renouvellement réel simulé avant envoi et seconde vérification sans renvoi',async t=>{
 const s=fake(t);await s.start();assert.equal(await s.finish(),'registered');
 assert.equal(s.tokens.length,2);
 assert.equal(createHash('sha256').update(s.tokens[0].code_verifier).digest('base64url'),s.params.get('code_challenge'));
 assert.equal(s.tokens[1].grant_type,'refresh_token');
 assert.equal(s.mail.length,1);assert.match(s.mail[0],/\r\nTo: info@essafariavoyages.com\r\n/);
 assert.match(s.mail[0],/Reply-To: visa@essafariavoyages.com/);
 const body=Buffer.from(s.mail[0].split('\r\n\r\n')[1],'base64').toString();
 assert.doesNotMatch(body,/http|token|@|private|passport/i);
 assert.doesNotMatch(s.record,/example-only-placeholder|test-renewal-data/);
 assert.equal(await s.finish(),'stale');
 assert.match((await s.post({action:'check'})).headers.get('location'),/renewed/);
 assert.equal(s.tokens.length,3);assert.equal(s.mail.length,1);
 assert.match((await s.post()).headers.get('location'),/duplicate/);
});
for(const [mode,result,n] of [['no-offline','scope',0],['broad','scope',0],['revoked','auth_failed',0],['quota','quota',0],
 ['ambiguous','unknown',1],['save-failed','recorded_error',1]]){
 test('Protection de l’envoi et de la persistance en cas de '+mode,async t=>{
   const s=fake(t,mode);await s.start();assert.equal(await s.finish(),result);
   assert.equal(s.mail.length,n);assert.equal(s.record,null);
   if(n)assert.match((await s.post()).headers.get('location'),/duplicate/);
 });
}
test('Une autre clé ne permet pas de rouvrir les données enregistrées',async t=>{
 const s=fake(t);await s.start();await s.finish();
 process.env.VISA_OS_MAIL_PREVIEW_SEAL_KEY=randomBytes(32).toString('base64url');
 assert.equal((await s.post({action:'check'})).status,503);
 assert.equal(s.tokens.length,2);assert.equal(s.mail.length,1);
});

test('Origine du formulaire préservée en local et masquée pendant le retour Google',async t=>{
 const s=fake(t);
 const page=await s.get();
 assert.equal(page.headers.get('referrer-policy'),'same-origin');
 const redirect=await s.post();
 assert.equal(redirect.headers.get('referrer-policy'),'no-referrer');
 assert.equal((await s.post(form,'null')).status,403);
});
