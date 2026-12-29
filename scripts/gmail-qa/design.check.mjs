import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {specimen,internalSample} from '../../src/lib/visa-os-gmail/gmail.mjs';
import {readMail} from '../../src/lib/visa-os-gmail/preview/read-mail.mjs';
import {budget} from '../../src/lib/visa-os-gmail/preview/certify.mjs';
import {variants} from '../../src/lib/visa-os-gmail/messages/catalog.mjs';
import {isStillImage} from '../../src/lib/visa-os-gmail/messages/still-image.mjs';
const hash=i=>createHash('sha256').update(i.data,'base64').digest('hex');
const logo=hash(readMail(specimen('03','fr')).images[0]);
const seen=new Set();
for(const [n] of variants)for(const lang of ['fr','ar','en'])test('Static MIME, weight, typography, recorded image set · '+n+' '+lang,()=>{
 const raw=specimen(n,lang),b=budget(n);
 const {headers,text,html,images}=readMail(raw);
 assert.equal(images.length,b.images);
 assert.equal(new Set(images.map(i=>i.id)).size,images.length);
 assert.ok(images.every(i=>isStillImage(i.mime,Buffer.from(i.data,'base64'))));
 assert.ok(images.map(hash).includes(logo));
 assert.ok(Buffer.byteLength(html)<=b.html&&Buffer.from(raw,'base64url').length<=b.mime);
 assert.ok(!/data:|<script|onerror=|@import|font-face|tracking|javascript:|<video|<iframe|url\(|image\/gif|https:\/\/visa\./i.test(html+text));
 assert.ok(headers.includes('multipart/alternative')&&headers.includes('partenaires@essafariavoyages.com'));
 assert.ok(html.includes('lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'"'));
 assert.ok(/<h1\b/.test(html)&&/role="presentation"/.test(html)&&/<meta name="viewport"/.test(html));
 assert.ok(text.length>100 && !text.includes('undefined')&&!text.includes('null'));
 if(lang==='fr'&&Number.parseInt(n)>3)seen.add(hash(images.find(i=>hash(i)!==logo)));
 if(n==='03')assert.ok(!/quota|\b24\b|3 demandes|heures|hours|ساعة|compteur|daily limit|minuit/i.test(text+html.replace(/<[^>]+>/g,'')));
});
test('Editorial illustration system for the new messages',()=>assert.equal(seen.size,21));
test('Technical pilot is still a fixed plain text sample with no links',()=>{
 const {headers,text,html,images}=readMail(internalSample().raw);
 assert.ok(headers.includes('To: info@essafariavoyages.com')&&headers.includes('partenaires@essafariavoyages.com'));
 assert.equal(images.length,0);assert.equal(html,'');assert.ok(!/https?:\/\//.test(text));
});

test('17m · no token, redirects, login hints or unapproved action in either MIME alternative',()=>{
  const url='https://preview.example.invalid/forgot-password?invitation=renew';
  for(const language of ['fr','en','ar']){
    const raw=specimen('17m',language);
    const source=Buffer.from(raw,'base64url').toString('utf8');
    const {text,html}=readMail(raw);
    assert.ok(text.includes(url)&&html.includes(url));
    for(const unsafe of [url+'&next=/admin',url+'#x',url+'ed',url+'?name=test',
        url.replace('invitation','token'),url.replace('example','external'),url.replace('?', '%3F')]){
      let count=0;
      const changed=source.replace(/(Content-Type: text\/(?:plain|html);[^\r]+\r\nContent-Transfer-Encoding: base64\r\n\r\n)([A-Za-z0-9+=/\r\n]+?)(?=\r\n--)/g,(_,headers,body)=>{
        const part=Buffer.from(body,'base64').toString('utf8');
        assert.ok(part.includes(url));count++;
        return headers+Buffer.from(part.replace(url,unsafe)).toString('base64').match(/.{1,76}/g).join('\r\n');
      });
      assert.equal(count,2);
      assert.throws(()=>readMail(Buffer.from(changed).toString('base64url')),/INVALID_PREVIEW_MIME/);
    }
  }
});
