import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewGallery} from '../../src/lib/visa-os-gmail/preview/gallery.mjs';
test('Galerie protégée, liens inertes, hors ligne et sans donnée réelle',async t=>{
 const host='preview-case.example.invalid';
 const env=process.env;t.after(()=>{process.env=env});
 t.mock.method(globalThis,'fetch',()=>{throw Error('offline');});
 const probe=(extra={},search='')=>{
  process.env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227',DATABASE_SCHEMA:'visa_os_preview',VERCEL_URL:host,...extra};
  return previewGallery(new Request('https://'+host+'/api/visa-os-mail-collection'+search,{headers:{host}}));
 };
 for(const extra of [{VERCEL_ENV:'production'},{VERCEL_URL:'wrong'},{VERCEL_GIT_COMMIT_REF:'main'},{DATABASE_SCHEMA:'visa_os'},{VISA_OS_GMAIL_STAFF:'1'},{VISA_OS_GMAIL_ACCESS:'1'}])assert.equal(probe(extra).status,404);
 assert.equal(probe({},'?x=1').status,404);
 const result=probe();assert.equal(result.status,200);
 assert.match(result.headers.get('content-security-policy'),/connect-src 'none'/);
 const markup=await result.text();
 const {data,art}=JSON.parse(markup.split('type="application/json">')[1].split('</script>')[0]);
 assert.equal(data.length,22);assert.equal(art.length,26);
 assert.ok(!/href=|cid:|qa@example|visa\.essafariavoyages\.com\/|x{43}|https?:\/\//i.test(JSON.stringify(data)));
 assert.ok(art.every(s=>/^data:image\/(png|jpeg);base64,/.test(s)));
 assert.equal(globalThis.fetch.mock.callCount(),0);
});
