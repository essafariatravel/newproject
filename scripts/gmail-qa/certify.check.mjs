import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewReport} from '../../src/lib/visa-os-gmail/preview/certify.mjs';

const host='preview-case.example.invalid';
function probe(t,override={},search='') {
  t.mock.method(globalThis,'fetch',()=>{throw Error('offline only');});
  const original=process.env;
  t.after(()=>{process.env=original;});
  process.env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227',
    VERCEL_URL:host,VERCEL_GIT_COMMIT_SHA:'fixture',DATABASE_SCHEMA:'visa_os_preview',...override};
  const res=previewReport(new Request('https://'+host+'/api/visa-os-mail-qa'+search,{headers:{host}}));
  assert.equal(globalThis.fetch.mock.callCount(),0);
  assert.match(res.headers.get('cache-control'),/no-store/);
  return res;
}
test('Preview offline, validation complète des 66 messages MIME sans envoi',async t=>{
  const res=probe(t);
  assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{revision:'fixture',templates:18,variants:22,languages:['fr','ar','en'],rendered:66,blocked:18,transport:'offline'});
});
for (const [name,overrides] of Object.entries({production:{VERCEL_ENV:'production'},db:{DATABASE_SCHEMA:'visa_os'},
  branch:{VERCEL_GIT_COMMIT_REF:'main'},host:{VERCEL_URL:'foreign'},access:{VISA_OS_GMAIL_ACCESS:'1'},
  staff:{VISA_OS_GMAIL_STAFF:'1'},updates:{VISA_OS_GMAIL_UPDATES:'1'},registration:{VISA_OS_GMAIL_REGISTRATIONS:'1'}}))
  test('QA inaccessible · '+name,t=>assert.equal(probe(t,overrides).status,404));
test('QA ne prend aucun paramètre',t=>assert.equal(probe(t,{},'?to=arbitrary').status,404));
