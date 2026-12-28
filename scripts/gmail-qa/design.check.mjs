import assert from 'node:assert/strict';
import {test} from 'node:test';
import {specimen,internalSample} from '../../src/lib/visa-os-gmail/gmail.mjs';
import {readMail} from '../../src/lib/visa-os-gmail/preview/read-mail.mjs';
import {editorial} from '../../src/lib/visa-os-gmail/messages/editorial.mjs';
import {UPDATE_TYPES} from '../../src/lib/visa-os-gmail/messages/catalog.mjs';
import {isStillImage} from '../../src/lib/visa-os-gmail/messages/still-image.mjs';
import {fingerprintPicture} from '../../src/lib/visa-os-gmail/messages/fingerprint-picture.mjs';
import {approvalPicture} from '../../src/lib/visa-os-gmail/messages/approval-picture.mjs';
const agencyWelcome=['REGISTRATION_APPROVED','REGISTRATION_ACTIVATION','AGENCY_ONBOARDED','ACTIVATION'];
const kinds=[...UPDATE_TYPES,'REGISTRATION_ACTIVATION','PASSWORD_RESET','REGISTRATION_FOLLOWUP','ACTIVATION'];
const staff=['REGISTRATION_SUBMITTED','RECOVERY_REQUESTED','REGISTRATION_FILES_RECEIVED','APPLICATION_ASSIGNED','TOPUP_REQUESTED','CANCELLATION_REQUESTED','DOCUMENT_REQUEST_FULFILLED'];
const mixed=['STATUS_CHANGED','MESSAGE_POSTED','APPLICATION_SUBMITTED','PASSWORD_CHANGED','ACCOUNT_READY','ACTIVATION','PASSWORD_RESET'];
for(const lang of ['fr','ar','en'])test('HTML, CID, texte, liens, destinataires et poids · '+lang,()=>{
 const titles=new Set(),images=new Set();let n=0;
 for(const kind of kinds){
  for(const audience of mixed.includes(kind)?['agency','staff']:[staff.includes(kind)?'staff':'agency']){
   const raw=specimen(kind,lang,audience);
   const msg=readMail(raw),html=msg.html;
   assert.ok(Buffer.byteLength(html)<17000 && Buffer.from(raw,'base64url').length<120000);
   assert.equal(msg.images.length,2);
   assert.equal(msg.images[0].mime,'image/png');
   const welcome=audience==='agency' && agencyWelcome.includes(kind);
   const reset=audience==='agency' && kind==='PASSWORD_RESET';
   assert.equal(msg.images[1].mime,welcome||reset?'image/png':'image/jpeg');
   if(reset){
    assert.ok(Buffer.from(msg.images[1].data,'base64').toString('base64url')===fingerprintPicture);
    const visible=html.slice(html.indexOf('<body')).replace(/<[^>]+>/g,' ').replace(/&#85(?:92|94);/g,'');
    assert.ok(!/[0-9٠-٩]|quota|limite|demandes par jour|tentatives/i.test(visible+msg.text.replace(/https:\/\/\S+/g,'')));
    assert.equal((html.match(/<a /g)||[]).length,1);
    assert.ok(visible.trim().split(/\s+/).length<75);
   }
   if(welcome)assert.ok(Buffer.from(msg.images[1].data,'base64').toString('base64url')===approvalPicture);
   images.add(msg.images[1].data);
   assert.ok(html.includes('<html lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'">'));
   assert.ok(html.includes('@media only screen')&&html.includes('role="presentation"')&&html.includes('alt="ESSAFARIA TRAVEL"'));
   const {heading,action}=editorial(kind,lang,audience);
   if(!mixed.includes(kind)||audience==='agency')titles.add(heading);
   assert.equal(!!action,html.includes('<a '));
   assert.ok(html.includes(heading.replace(/'/g,'&#39;')));
   assert.equal((html.match(/<h1\b/g)||[]).length,1);
   assert.equal((html.match(/<table\b/g)||[]).length,(html.match(/<\/table>/g)||[]).length);
   assert.ok(!/undefined|null|[\uFFFD]|qa@example|<script|<form|<svg|mailto:/i.test(html));
   if(!reset && msg.text.includes('x'.repeat(43)))assert.ok(html.includes(msg.text.match(/\d{2}:\d{2}:\d{2}/)?.[0]));
   n++;
  }
 }
 assert.equal(n,42);assert.equal(titles.size,35);assert.equal(images.size,10);
});
test('Visuels fixes uniquement, même si une animation est déclarée en PNG',()=>{
 const png=Buffer.from(approvalPicture,'base64url');
 assert.ok(isStillImage('image/png',png));
 assert.ok(!isStillImage('image/jpeg',png));
 assert.ok(!isStillImage('image/png',Buffer.from('GIF89a')));
 assert.ok(!isStillImage('image/gif',Buffer.from('GIF89a')));
 assert.ok(!isStillImage('image/png',png.subarray(0,-1)));
 for(const type of ['acTL','fcTL','fdAT']){
  const chunk=Buffer.alloc(12);
  chunk.write(type,4);
  const animated=Buffer.concat([png.subarray(0,33),chunk,png.subarray(33)]);
  assert.ok(!isStillImage('image/png',animated));
 }
});
test('Le pilote technique reste en texte brut',()=>{
 const result=readMail(internalSample().raw);assert.equal(result.images.length,0);assert.equal(result.html,'');assert.doesNotMatch(result.text,/https:/);
});
