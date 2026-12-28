import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {specimen} from '../../src/lib/visa-os-gmail/gmail.mjs';
import {readMail} from '../../src/lib/visa-os-gmail/preview/read-mail.mjs';

test('A cron without a visitor is scheduled in UTC and always gated on the server',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 const schedule=config.crons.filter(c=>c.path==='/api/visa-os-mail-dispatch');
 assert.equal(schedule.length,1);assert.equal(schedule[0].schedule,'*/15 * * * *');
 const route=readFileSync('src/app/api/visa-os-mail-dispatch/route.ts','utf8');
 assert.ok(route.includes('timingSafeEqual')&&route.includes('CRON_SECRET')&&route.includes('VERCEL_ENV!=="production"'));
 assert.ok(!/console\.|searchParams|\.json\(\)|\.text\(\)/.test(route));
});
test('All source operations opt in directly. Portal notification fan-out does not dispatch generic email',()=>{
 for(const name of ['registrations','account-security','account-recovery','wallet','requests','applications','case-messages',
   'document-requests','application-cancellations','price-adjustments','topup']){
   const file=readFileSync('src/lib/'+name+'.ts','utf8');assert.ok(file.includes('recordMail('),name);
 }
 assert.ok(!/visa-os-gmail/.test(readFileSync('src/lib/notifications.ts','utf8')));
});
test('Offline reader rejects added recipients, attachments, tampered CID and injected scripts',()=>{
 const mime=Buffer.from(specimen('02','ar'),'base64url').toString();
 for(const source of [mime.replace('To: contact','Bcc: contact'),mime.replace('inline','attachment'),
   mime.replace('Content-ID: <','Content-ID: <wrong'),mime.replace('image/png','application/octet-stream'),
   mime.replace('multipart/related','multipart/mixed'),mime.replace('\r\n','\n')]){
   assert.ok(source!==mime);
   assert.throws(()=>readMail(Buffer.from(source).toString('base64url')),/INVALID_PREVIEW_MIME/);
 }
 const raw=specimen('03','fr'),{html}=readMail(raw);
 const base=Buffer.from(raw,'base64url').toString();
 const encoded=value=>Buffer.from(value).toString('base64').match(/.{1,76}/g).join('\r\n');
 for(const inject of ['<script>1</script>','<img src="https://example.invalid">','<style>@keyframes x{}</style>',
 '<a href="https://external.invalid">A</a>','<form>','<video>','<link rel="stylesheet">','<b style="background:url(fake)">']){
  const edited=base.replace(encoded(html),encoded(html+inject));
  assert.ok(base!==edited);
  assert.throws(()=>readMail(Buffer.from(edited).toString('base64url')),/INVALID_PREVIEW_MIME/);
 }
});
