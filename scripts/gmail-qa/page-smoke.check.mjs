import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const target=new URL('../../src/lib/visa-os-gmail/gmail.mjs',import.meta.url);
const alias=registerHooks({resolve(id,ctx,next){
  if(id==='@/lib/visa-os-gmail/gmail.mjs')return {shortCircuit:true,url:target.href};
  return next(id,ctx);
}});
const {GET}=await import('../../src/app/api/visa-os-mail-test/route.ts');
alias.deregister();
const host='newproject-unit123-essafaria-travel-s-projects.vercel.app';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227',VERCEL_URL:host};
function page(cfg={},domain=host){
 const original=process.env;
 try{
   process.env={...env,...cfg};
   return GET(new Request('https://'+domain+'/api/visa-os-mail-test',{headers:{host:domain}}));
 }finally{process.env=original;}
}
test('Invisible hors de la Preview dédiée, même avec une adresse copiée',()=>{
  for(const override of [{VERCEL_ENV:'production'},{VERCEL_ENV:'development'},{VERCEL_GIT_COMMIT_REF:'main'},{VERCEL_URL:''},{VISA_OS_GMAIL_ACCESS:'1'},{VISA_OS_GMAIL_UPDATES:'1'}]){
    assert.equal(page(override).status,404);
  }
  assert.equal(page({},'visa.essafariavoyages.com').status,404);
});
async function fakePage(){
 const response=page(), html=await response.text();
 assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
 const js=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
 const controls={client:{value:'988090627402-abcdefghijklmn.apps.googleusercontent.com'},send:{disabled:true},status:{}};
 const store=new Map(),sent=[];let config;
 const google={accounts:{oauth2:{initTokenClient(input){config=input;return {requestAccessToken(){}};}}}};
 vm.runInNewContext(js,{window:{google},google,document:{getElementById:key=>controls[key]},AbortSignal,
  localStorage:{getItem:key=>store.get(key),setItem:(key,x)=>store.set(key,x),removeItem:key=>store.delete(key)},
  fetch:async(url,req)=>{sent.push({url,req});return Response.json({id:'ok'})}});
 assert.equal(sent.length,0);
 controls.send.onclick();
 assert.equal(config.scope,'https://www.googleapis.com/auth/gmail.send');
 assert.equal(config.include_granted_scopes,false);
 return {sent,config,store,controls};
}
test('Envoi simulé unique sur clic et consentement, aucun jeton enregistré',async()=>{
 const {sent,config,store,controls}=await fakePage();
 const grant={access_token:'fake-only',scope:config.scope};
 await config.callback(grant);
 controls.send.onclick();
 await config.callback({access_token:'fake-only',scope:config.scope});
 assert.equal(sent.length,1);
 assert.equal(sent[0].url,'https://gmail.googleapis.com/gmail/v1/users/info%40essafariavoyages.com/messages/send');
 const raw=Buffer.from(JSON.parse(sent[0].req.body).raw,'base64url').toString();
 assert.match(raw,/\r\nTo: info@essafariavoyages.com\r\n/);
 assert.match(raw,/\r\nReply-To: visa@essafariavoyages.com\r\n/);
 assert.match(raw,/From: ESSAFARIA VISA OS <notifications@essafariavoyages.com>/);
 assert.doesNotMatch(raw,/Bcc:|Cc:|private|token|fake-only/);
 assert.deepEqual([...store.values()],['accepted']);assert.equal(grant.access_token,'');
});
test('Refus de consentement ou portée additionnelle, aucun message',async()=>{
 const {sent,config}=await fakePage();
 await config.callback({error:'access_denied'});
 await config.callback({scope:config.scope+' profile',access_token:'fake-only'});
 assert.equal(sent.length,0);
});
