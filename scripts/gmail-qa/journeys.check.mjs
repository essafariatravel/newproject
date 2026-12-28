import test from 'node:test';
import assert from 'node:assert/strict';
import {mailTarget,resumeMail,mailFragment} from '../../src/lib/visa-os-gmail/messages/links.mjs';
import {fixture} from '../../src/lib/visa-os-gmail/preview/fixtures.mjs';
import {variants} from '../../src/lib/visa-os-gmail/messages/catalog.mjs';
import {composePortalMessage as compose} from '../../src/lib/visa-os-gmail/messages/compose.mjs';
import {OFFLINE} from '../../src/lib/visa-os-gmail/messages/common.mjs';
const now=Date.parse('2026-12-28T13:00Z');
const demo=(n,l='fr')=>fixture(n,l,now);
const render=m=>compose(m,OFFLINE,now);
const href=html=>/ href="([^"]*)"/.exec(html)?.[1];
const root='/portal/applications/00000001-0000-4000-8000-000000000001';
const files=root+'?tab=documents#request-00000003-0000-4000-8000-000000000001';
const verify='00000002-0000-4000-8000-000000000001';
const recharge='/portal/wallet?tab=recharges&rq=TOP-2026-000173';
const ledger='/portal/wallet?q=WLT-2026-000418';
const targets={
  '06':root,'18':root,'07':root+'?tab=messages','07g':root+'?tab=messages',
  '08':root,'08r':root,'09':files,'10':root,'10c':ledger,'11':root,'12':recharge,
  '12p':recharge,'12r':recharge,'13':'/admin/billing?topup='+verify+'#topup-'+verify,
  '14':root+'#official-decision','15':files,'16':ledger,
};
for(const [n] of variants)if(targets[n])test('Exact authenticated destination, password, role and MFA · '+n,()=>{
  for(const locale of ['ar','en','fr']){
    const message=render(demo(n,locale)),link=href(message.html);
    assert.ok(link.startsWith(OFFLINE+'/ouvrir/')&&message.text.includes(link));
    const key=link.slice((OFFLINE+'/ouvrir/').length),hash=mailFragment(key);
    const staff=n==='13';
    assert.equal(mailTarget(key),targets[n]);
    assert.equal(resumeMail('/portal',hash),staff?'/portal':targets[n]);
    assert.equal(resumeMail('/admin',hash),staff?targets[n]:'/admin');
    assert.equal(resumeMail('/mfa',hash),staff?'/mfa'+hash:'/mfa');
    assert.equal(resumeMail('/change-password',hash),'/change-password'+hash);
    assert.equal(resumeMail('/change-password',42),'/change-password');
    assert.match(message.html,new RegExp('<table [^>]*dir="'+(locale==='ar'?'rtl':'ltr')+'"'));
    assert.equal((message.html.match(/<a /g)||[]).length,1);
  }
});
test('Only fixed portal routes work. No return URL or token in the fragment',()=>{
  for(const bad of ['','../','/%2e/','/portal','reset-access/'+'s'.repeat(43),'//bad.test','https://bad.test',
    'dossier/'+verify+'/../','conversation/'+verify+'?next=//bad.test','pieces/'+verify,'verification/'+verify+'#other',
    'recharge/WLT-2026-000123','credit/TOP-2026-000012','credit/WLT-2026-000012\n','credit/WLT-2026-000012/','credit/WLT-2026-000012%00',
    'dossier/'+verify+'%23test','verification/'+verify+'\\','dossier/'+verify+'\u202e','dossier/'+verify+'@bad.test']){
    assert.equal(mailTarget(bad),null);
    assert.equal(mailFragment(bad),'');
    for(const role of ['/portal','/admin','/mfa','/change-password'])
      assert.equal(resumeMail(role,'#essafaria/'+bad),role);
  }
});
test('No implicit refunds, impossible partial credits or invented post counts',()=>{
  for(const [n,patch] of [
    ['07g',{count:0}],['07g',{count:41}],['07',{count:1.1}],['12p',{requested:'90000'}],
    ['12p',{requested:'100000.00'}],['12r',{requested:'130000'}],['10c',{refund:{amount:'100',currency:'DZD'}}],
    ['16',{ledgerReference:'WLT-2026-000005/hack'}],['09',{requestId:'not-a-request'}],
  ]){
    const msg=demo(n);Object.assign(msg.facts,patch);
    assert.throws(()=>render(msg),/MAIL_FACT_INVALID/);
  }
  for(const lang of ['fr','ar','en']){
    const list=demo('15',lang);
    list.facts.items=Array.from({length:40},(_,i)=>({traveller:'A. L.',document:'Piece-'+i+'-XYZ'}));
    const {text,html}=render(list);
    assert.ok(html.indexOf('<a ')<html.indexOf('Piece-0-XYZ'));
    assert.ok(text.indexOf(OFFLINE)<text.indexOf('Piece-0-XYZ'));
    for(const item of list.facts.items)assert.ok(html.includes(item.document)&&text.includes(item.document));
    assert.ok(Buffer.byteLength(html)<70_000);
  }
});

test('A geographic caption belongs to the fixed picture. Other cities appear only in the agency record',()=>{
  for(const language of ['fr','en','ar']){
    const x=demo('01',language);
    x.facts.city='Constantine, DZ';
    const m=render(x);
    assert.equal((m.html.match(/Constantine/g)||[]).length,1);
    assert.ok(m.text.includes(x.facts.city)&&!/Oran|وهران/.test(m.html+m.text));
    assert.ok(m.html.indexOf('Constantine')>m.html.indexOf('class="track"'));
    assert.equal(m.images.length,6);
    const city=render(demo('01',language));
    assert.ok(/Oran|وهران/.test(city.html.slice(0,city.html.indexOf('class="track"'))));
  }
});
test('Long activation names stay in the account details and never break the welcome line',()=>{
  for(const n of ['02','02m'])for(const lang of ['fr','ar','en']){
    const x=demo(n,lang),first=(lang==='ar'?'ن':'X').repeat(41);
    x.facts.first=first;
    x.facts.name=first+' Test';
    const m=render(x),heading=m.html.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1];
    assert.ok(heading&&!heading.includes(first));
    assert.ok(m.text.includes(x.facts.name)&&m.html.includes(x.facts.name));
  }
});
test('English thread count agrees with the preview, plain and HTML versions',()=>{
  const m=render(demo('07g','en'));
  assert.equal(m.subject,'3 messages · EVT-26-4K8J2M7T');
  assert.ok(m.text.includes('3 new messages')&&m.html.includes('3 new messages'));
  assert.ok(m.html.includes('Read all messages in the same conversation.'));
  assert.equal((m.html.match(/team has written to you/g)||[]).length,1);
  assert.ok(m.text.includes('team has written to you')&&!/sent you a message/.test(m.text+m.html));
});
