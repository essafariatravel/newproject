import {test} from 'node:test';
import assert from 'node:assert/strict';
import {composePortalMessage as compose} from '../../src/lib/visa-os-gmail/messages/compose.mjs';
import {variants} from '../../src/lib/visa-os-gmail/messages/catalog.mjs';
import {fixture} from '../../src/lib/visa-os-gmail/preview/fixtures.mjs';
import {OFFLINE} from '../../src/lib/visa-os-gmail/messages/common.mjs';
const now=Date.parse('2026-12-27T22:45Z');
const demo=(n,l='fr')=>fixture(n,l,now);
const render=m=>compose(m,OFFLINE,now);
const bad=m=>assert.throws(()=>render(m),/MAIL_FACT_INVALID/);
const fr=[
  "Inscription reçue · AGR-2026-K7M4Q9",
  "Activez votre compte agence",
  "Activez votre nouvel accès",
  "Retrouvez l’accès à votre espace",
  "Votre espace agence est actif",
  "Votre mot de passe a été modifié",
  "Dépôt reçu · EVT-26-4K8J2M7T",
  "Message · EVT-26-4K8J2M7T",
  "3 messages · EVT-26-4K8J2M7T",
  "Visa accordé · EVT-26-4K8J2M7T",
  "Décision visa · EVT-26-4K8J2M7T",
  "Pièce à remplacer · EVT-26-4K8J2M7T",
  "Dossier annulé · EVT-26-4K8J2M7T",
  "Annulation et crédit · EVT-26-4K8J2M7T",
  "Annulation refusée · EVT-26-4K8J2M7T",
  "Crédit reçu · TOP-2026-000173",
  "Crédit partiel · TOP-2026-000173",
  "Recharge refusée · TOP-2026-000173",
  "Recharge à vérifier · TOP-2026-000173",
  "Visa prêt · EVT-26-4K8J2M7T",
  "2 pièces à fournir · EVT-26-4K8J2M7T",
  "Remboursement · EVT-26-4K8J2M7T",
  "Activez votre espace agence",
  "Votre invitation a expiré",
  "Premier dépôt · EVT-26-4K8J2M7T"
];
for(const [i,[number,type]] of variants.entries())test('Subject, fallback locale, audience, strict destination · '+number,()=>{
  const input=demo(number,'zz'),m=render({...input,body:'LEAK',subject:'LEAK',url:'https://external.invalid',note:'LEAK'});
  assert.equal(m.subject,fr[i]);
  assert.ok(m.html.includes('lang="fr"'));
  assert.ok(!/LEAK|external\.invalid/.test(m.subject+m.html+m.text));
  bad({...input,audience:type==='TOPUP_REQUESTED'?'agency':'staff'});
  bad({...input,type:'NEWSLETTER'});
  bad({...input,path:'//attacker.invalid'});
  assert.throws(()=>compose(input,'https://attacker.invalid',now));
  if(input.facts.applicationId)bad({...input,facts:{...input.facts,applicationId:'../../admin'}});
  if(input.facts.reference)for(const reference of ['foo\r\nBcc: bad@example.invalid','https://example.invalid','\u202ex'])bad({...input,facts:{...input.facts,reference}});
});
test('Optional registration properties, masked contact and entity escaping',()=>{
  const x=demo('01');
  x.facts.agency='Société « A & B » <b>Agence</b>';
  delete x.facts.city;delete x.facts.phone;
  const m=render(x);
  assert.ok(!/Oran|WhatsApp|<b>Agence<\/b>/.test(m.html)&&m.html.includes('&amp;')&&m.text.includes('A & B'));
  assert.equal(m.images.length,5);
  bad({...x,facts:{...x.facts,phone:'0555001234'}});
});
test('Long values, group count and content boundaries',()=>{
  for(const language of ['fr','ar','en']){
    const x=demo('06',language);x.facts.visa='Voyage & Séjour <pro> '.repeat(6);x.facts.travellers=21;
    const m=render(x);assert.ok(m.text.includes('21')&&m.html.includes('&lt;pro&gt;')&&!m.html.includes('<pro>'));
    x.facts.travellers=0;bad(x);
    const y=demo('12',language);y.facts.currency='EUR';y.facts.amount='3456.78';
    assert.ok(render(y).text.includes('EUR'));
    for(const amount of [null,'-1','0','100.000','NaN','Infinity','2.30\r\n'])bad({...y,facts:{...y.facts,amount}});
    const z=demo('11',language);z.facts.at=new Date(NaN);bad(z);
  }
});
for(const number of ['02','02m','03','17'])test('Exact action and server expiration · '+number,()=>{
  const x=demo(number);
  for(const path of ['/activate/','https://preview.example.invalid'+x.path,x.path+'?secret=1',x.path+'#x','/reset-access/../evil',x.path+'%00',x.path.slice(0,-1)])
   bad({...x,path});
  for(const date of [null,new Date(NaN),new Date(now+59999),new Date(now+(number==='02'||number==='17'?73:25)*3600000)])
   bad({...x,expiresAt:date});
  if(number==='03')assert.ok(!/24 h|heures|jour|quota|délais|limite/.test(render(x).text));
});

test('12p · an exact cent, very large balances and contradictory amounts',()=>{
  for(const l of ['fr','en','ar']){
    const x=demo('12p',l);
    x.facts.requested='999999999999999.99';x.facts.amount='999999999999999.98';
    const {text,html}=render(x);
    for(const content of [text,html])assert.ok(content.includes(l==='fr'?'0,01':'0.01'));
    for(const requested of ['1.50',x.facts.amount,'0','1.001','-2',''])
      bad({...x,facts:{...x.facts,requested}});
  }
});
test('14 · one verified holder, bounded small groups and no overclaim',()=>{
  const x=demo('14');
  for(let total=2;total<=5;total++){
    for(let ready=1;ready<=total;ready++){
      const {text,html}=render({...x,facts:{...x.facts,group:{ready,total}}});
      const label=ready===1?'1 visa disponible sur '+total:ready+' visas disponibles sur '+total;
      for(const content of [text,html])assert.ok(content.includes(label));
    }
  }
  for(const [ready,total] of [[0,3],[4,3],[1,1],[1,6],[1.5,3],[1,'3']])
    bad({...x,facts:{...x.facts,group:{ready,total}}});
});
test('09 · free text never becomes the subject or preheader, including for right-to-left readers',()=>{
  for(const l of ['fr','ar','en']){
    const m=demo('09',l);
    for(const k of ['expected','reason','traveller','document'])m.facts[k]='BODY_ONLY';
    const {html,subject,text}=render(m);
    const snippet=html.match(/<div aria-hidden="true"[^>]*>([^<]+)<\/div>/)?.[1];
    assert.ok(snippet&&snippet.includes('\u200c\u00a0'.repeat(72))&&!/BODY_ONLY/.test(snippet+subject));
    assert.ok(text.includes('BODY_ONLY')&&html.includes('BODY_ONLY'));
  }
});
