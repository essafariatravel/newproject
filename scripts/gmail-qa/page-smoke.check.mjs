import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const target=new URL('../../src/lib/visa-os-gmail/gmail.mjs',import.meta.url);
const alias=registerHooks({resolve(id,ctx,next){
  if(id==='@/lib/visa-os-gmail/gmail.mjs')return {shortCircuit:true,url:target.href};
  if(id==='@/lib/visa-os-gmail/preview/read-mail.mjs')return {shortCircuit:true,url:new URL('./preview/read-mail.mjs',target).href};
  return next(id,ctx);
}});
const {GET}=await import('../../src/app/api/visa-os-mail-test/route.ts');
alias.deregister();
const host='newproject-unit123-essafaria-travel-s-projects.vercel.app';
const env={DATABASE_SCHEMA:'visa_os_preview',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227',VERCEL_URL:host};
function page(cfg={},domain=host){
 const original=process.env;
 try{
   process.env={...env,...cfg};
   return GET(new Request('https://'+domain+'/api/visa-os-mail-test',{headers:{host:domain}}));
 }finally{process.env=original;}
}
test('Invisible hors de la Preview dédiée, même avec une adresse copiée',()=>{
  for(const override of [{VERCEL_ENV:'production'},{DATABASE_SCHEMA:'visa_os'},{VISA_OS_GMAIL_REGISTRATIONS:'1'},{VISA_OS_GMAIL_STAFF:'1'},{VERCEL_ENV:'development'},{VERCEL_GIT_COMMIT_REF:'main'},{VERCEL_URL:''},{VISA_OS_GMAIL_ACCESS:'1'},{VISA_OS_GMAIL_UPDATES:'1'}]){
    assert.equal(page(override).status,404);
  }
  assert.equal(page({},'visa.essafariavoyages.com').status,404);
});
test('Server-only pilot · no browser OAuth, credential, URL, sample content or second delivery',async t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('offline only');});
 const res=page();
 assert.equal(res.status,200);
 assert.match(res.headers.get('Content-Security-Policy'),/default-src 'none'/);
 assert.deepEqual(await res.json(),{mode:'offline',valid:true});
 assert.equal(globalThis.fetch.mock.callCount(),0);
});
