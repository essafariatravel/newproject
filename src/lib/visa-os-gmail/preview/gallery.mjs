// No recipient, database, user input or live URL. Reuse the exact MIME specimens.
import {specimen} from '../gmail.mjs';
import {readMail} from './read-mail.mjs';
import {editorial} from '../messages/editorial.mjs';
import {isMailPreview} from './certify.mjs';

const groups=[
 ['Inscription','REGISTRATION_ACTIVATION REGISTRATION_RECEIVED REGISTRATION_SUBMITTED REGISTRATION_INFORMATION REGISTRATION_FOLLOWUP REGISTRATION_FILES_RECEIVED REGISTRATION_APPROVED REGISTRATION_DECLINED'],
 ['Compte et sécurité','AGENCY_ONBOARDED ACTIVATION ACCOUNT_READY RECOVERY_REQUESTED PASSWORD_RESET PASSWORD_CHANGED'],
 ['Dossiers et échanges','APPLICATION_SUBMITTED APPLICATION_ASSIGNED STATUS_CHANGED MESSAGE_POSTED APPLICATION_DECISION APPLICATION_COMPLETED'],
 ['Pièces du dossier','DOCUMENTS_REQUIRED DOCUMENT_REQUESTED DOCUMENT_REQUEST_FULFILLED DOCUMENT_ACCEPTED DOCUMENT_REJECTED RESUBMISSION_REQUIRED'],
 ['Annulation','CANCELLATION_REQUESTED CANCELLATION_APPROVED CANCELLATION_REFUSED'],
 ['Finances','TOPUP_REQUESTED WALLET_TOPUP_DECIDED WALLET_ADJUSTED PRICE_ADJUSTED'],
 ['En réserve','APPLICATION_CREATED REGISTRATION_REJECTED'],
];
const team=new Set(['REGISTRATION_SUBMITTED','RECOVERY_REQUESTED','REGISTRATION_FILES_RECEIVED','APPLICATION_ASSIGNED','TOPUP_REQUESTED','CANCELLATION_REQUESTED','DOCUMENT_REQUEST_FULFILLED']);
const both=new Set(['STATUS_CHANGED','MESSAGE_POSTED','APPLICATION_SUBMITTED','PASSWORD_CHANGED','ACCOUNT_READY','ACTIVATION','PASSWORD_RESET']);
const outside=new Set(['REGISTRATION_RECEIVED','REGISTRATION_DECLINED','REGISTRATION_INFORMATION','REGISTRATION_FOLLOWUP']);
const policy="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-src 'self' about:; base-uri 'none'; form-action 'none'; object-src 'none'; connect-src 'none'";
export function collection() {
  const data=[],art=[],ids=new Map();
  for(const [group,types] of groups) for(const type of types.split(' ')) {
    const role=team.has(type)?'staff':'agency';
    const to=outside.has(type)?'Demandeur':type==='RECOVERY_REQUESTED'?'Propriétaire':role==='staff'?'Équipe':'Agence';
    const link={group,type,to,label:editorial(type,'fr',role).heading,versions:{}};
    for(const who of both.has(type)?['agency','staff']:[role]) {
      const variants={};
      for(const language of ['fr','ar','en']) {
        const {headers,html,images}=readMail(specimen(type,language,who));
        const subject=Array.from(headers.matchAll(/=\?UTF-8\?B\?([\w+/=]+)\?=/g),m=>Buffer.from(m[1],'base64').toString()).join('');
        let safe=html.replace(/ href="[^"]+"/g,' aria-disabled="true" tabindex="-1"');
        for(const {mime,id,data:bytes} of images) {
          if(!ids.has(bytes)) {ids.set(bytes,art.length);art.push('data:'+mime+';base64,'+bytes);}
          safe=safe.replace('cid:'+id,'__visual'+ids.get(bytes)+'__');
        }
        if(/\bhref=|cid:|https?:\/\/|x{43}|<script|<form/i.test(safe)) throw Error('ACTIVE_PREVIEW_LINK');
        variants[language]={subject,html:safe};
      }
      link.versions[who]=variants;
    }
    data.push(link);
  }
  if(data.length!==35||art.length!==11) throw Error('MISSING_PREVIEW_DESIGN');
  return {data,art};
}

export function gallery() {
 const {data,art}=collection();
 const payload=JSON.stringify({data,art}).replace(/</g,'\\u003c');
 return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${policy}">
<title>ESSAFARIA VISA OS · Collection d’e-mails</title>
<style>
*{box-sizing:border-box}body{padding:0;margin:0;background:#f3f5f7;color:#0b2038;font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
main{display:grid;grid-template-columns:315px minmax(0,1fr);height:100dvh;max-width:1660px;margin:auto}
aside{background:white;border-right:1px solid #e0e5eb;display:flex;flex-direction:column;min-height:0}
h1,h2,p{margin:0}h1{font-size:26px;letter-spacing:-1.1px;line-height:1.05}
.brand{font-size:11px;letter-spacing:1.7px;color:#435569;font-weight:700;margin-bottom:21px}
.brand b{color:#b22c31}header{padding:27px 23px 16px;border-bottom:1px solid #e2e7ec}
.search{margin-top:19px;display:block;width:100%;border:1px solid #dce2e7;border-radius:7px;font:inherit;padding:10px 12px;color:inherit}
nav{flex:1;overflow:auto;padding:0 11px 20px;scrollbar-width:thin}
h2{padding:22px 11px 8px;color:#667687;font-size:11px;font-weight:650;text-transform:uppercase;letter-spacing:1.15px}
button,select{font:inherit;color:inherit;border:none;background:transparent;cursor:pointer}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #587da2;outline-offset:1px}
nav button{display:flex;width:100%;align-items:baseline;gap:11px;text-align:left;padding:9px 11px;border-radius:6px;font-size:13.5px;line-height:1.35}
nav small{font-variant-numeric:tabular-nums;color:#657587;letter-spacing:.02em}nav button[aria-current=true]{background:#eef2f6;font-weight:650}nav button[aria-current=true] small{color:#ae302f}
button:hover{background:#eff2f7}button:disabled{opacity:.35;cursor:default}
#none{padding:18px 11px;color:#56677c}
.viewer{overflow:auto;min-width:0;padding:0 4.6% 30px}
.bar,.group,.step,.info{display:flex;justify-content:space-between;align-items:center;gap:14px}
.bar{position:sticky;top:0;background:#f3f5f7;border-bottom:1px solid #d9e0e6;z-index:1;min-height:74px}
.step{font-size:13px;font-variant-numeric:tabular-nums;gap:6px;white-space:nowrap}
.step button{height:36px;width:35px;font-size:20px;border-radius:5px}
.seg{background:#e6ebef;padding:3px;border-radius:8px;display:flex;align-items:stretch}
.seg button{font-weight:570;font-size:12.5px;border-radius:6px;padding:6px 11px;white-space:nowrap}
.seg button[aria-pressed=true]{background:white;box-shadow:0 1px 3px #10254117}
.info{max-width:640px;margin:23px auto 0;align-items:flex-start;gap:8px;color:#516379}
p#subject{font-weight:600;font-size:16px;line-height:1.35;color:#122840;margin-bottom:6px}
#address{font-size:12.5px;overflow-wrap:anywhere}#to{font-size:12px;white-space:nowrap;border-bottom:1px solid #9babb8;padding:2px 0}
#to:disabled{opacity:1;color:#4f6374;appearance:none;border:0;cursor:auto}
iframe{width:100%;height:820px;display:block;border:0;margin:0 auto;background:#f3f5f7}
iframe.phone{max-width:375px;margin-top:24px;margin-bottom:23px}
footer{color:#53677c;font-size:12px;line-height:1.6;max-width:640px;margin:0 auto;padding-bottom:15px}
#jump{display:none}#space{max-width:1020px;margin:auto}
@media(max-width:1020px){main{grid-template-columns:255px minmax(0,1fr)}.group{gap:6px}.viewer{padding:0 2% 23px}.seg button{padding:6px 8px}nav button{font-size:13px}.info,footer{padding:0 12px}}
@media(max-width:830px){main{display:block;height:auto}aside{border:none}header{padding:16px 18px 12px}h1,nav,.search{display:none}.brand{margin:0 0 10px}.viewer{padding:0 15px 14px;overflow:visible}#jump{display:block;font-size:16px;font-weight:600;width:100%;padding:6px 0;text-overflow:ellipsis}.bar{min-height:60px;gap:4px}.info{margin:17px auto 12px}.info,footer{padding:0 3px}footer{margin-top:14px}p#subject{font-size:14px}.step{gap:4px}.step button{width:29px}#address{font-size:11px}}
@media(max-width:590px){.modes{display:none}.viewer{padding:0 10px 14px}.info{display:block}.info>div{display:flex;flex-direction:column}#to{margin-top:4px}.bar{gap:5px}.step{font-size:12px}.bar .seg button{font-size:13px;padding:6px 11px}}
</style></head><body><main>
<aside><header><div class="brand">ESSAFARIA &nbsp;<b>/</b>&nbsp; VISA OS</div><h1>E-mails du portail</h1><input class="search" id="find" type="search" placeholder="Rechercher un modèle" aria-label="Rechercher un modèle"><select id="jump" aria-label="Choisir le modèle"></select></header><nav id="rows" aria-label="Modèles"></nav></aside>
<section class="viewer" id="viewer"><div id="space">
<div class="bar"><div class="step"><button id="prev" aria-label="Précédent">←</button><span id="count"></span><button id="next" aria-label="Suivant">→</button></div>
<div class="group"><div class="seg modes"><button id="wide" aria-pressed="true">Ordinateur</button><button id="narrow" aria-pressed="false">Mobile</button></div>
<div class="seg" id="lang"><button lang="fr" aria-pressed="true">FR</button><button lang="ar" aria-pressed="false">العربية</button><button lang="en" aria-pressed="false">EN</button></div></div></div>
<div class="info"><div><p id="subject" dir="auto"></p><span id="address">ESSAFARIA VISA OS &lt;notifications@essafariavoyages.com&gt;</span></div><select id="to" aria-label="Destinataire"></select></div>
<iframe id="mail" sandbox="allow-same-origin" title="Message simulé"></iframe>
<footer id="foot"></footer></div></section></main>
<script id="catalogue" type="application/json">${payload}</script>
<script>
const {data,art}=JSON.parse(document.getElementById('catalogue').textContent);
const el=id=>document.getElementById(id),mail=el('mail'),rows=el('rows'),to=el('to'),jump=el('jump'),search=el('find');
const number=n=>String(n+1).padStart(2,'0');
const normalized=s=>s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().trim();
let index=0,lang='fr',role='agency',mobile=false,optgroup;
for(const [i,r] of data.entries()){
 if(!optgroup||optgroup.label!==r.group){optgroup=document.createElement('optgroup');optgroup.label=r.group;jump.add(optgroup)}
 optgroup.append(new Option(number(i)+'   '+r.label,String(i)));
}
function menu(){
 rows.replaceChildren();
 const filter=normalized(search.value);let group;
 data.forEach((r,i)=>{
  if(filter&&!normalized([r.label,r.group,r.to,r.type,r.versions[Object.keys(r.versions)[0]].fr.subject].join(' ')).includes(filter))return;
  if(group!==r.group){group=r.group;const h=document.createElement('h2');h.textContent=group;rows.append(h)}
  const b=document.createElement('button'),num=document.createElement('small');num.textContent=number(i);b.append(num,document.createTextNode(r.label));
  b.setAttribute('aria-current',String(index===i));b.dataset.index=i;b.onclick=()=>select(i);rows.append(b);
 });
 if(!rows.children.length){const p=document.createElement('p');p.id='none';p.textContent='Aucun modèle trouvé.';rows.append(p)}
}
function fit(){const d=mail.contentDocument;if(d&&d.body){mail.style.height=Math.ceil(d.body.getBoundingClientRect().height+1)+'px'}}
function refresh(){
 const r=data[index],v=r.versions[role][lang];
 el('count').textContent=number(index)+' / '+data.length;el('subject').textContent=v.subject;el('subject').lang=lang;
 el('prev').disabled=index===0;el('next').disabled=index===data.length-1;
 jump.value=String(index);
 for(const b of document.querySelectorAll('#lang button'))b.setAttribute('aria-pressed',String(b.lang===lang));
 for(const b of rows.querySelectorAll('button'))b.setAttribute('aria-current',String(+b.dataset.index===index));
 mail.classList.toggle('phone',mobile);
 el('narrow').setAttribute('aria-pressed',String(mobile));el('wide').setAttribute('aria-pressed',String(!mobile));
 mail.onload=()=>requestAnimationFrame(fit);
 mail.srcdoc=v.html.replace(/__visual(\\d+)__/g,(_,i)=>art[i]);
 el('foot').textContent=(index>=33?'Modèle en réserve. ':'')+(role==='staff'?'Les alertes internes partent en français. ':'')+'Aperçu sans envoi. Les boutons sont inactifs et les dates sont fictives.';
}
function select(i){
 if(i<0||i>=data.length)return;index=i;const r=data[i],targets=Object.keys(r.versions);role=targets[0];to.replaceChildren();
 for(const target of targets)to.add(new Option(target==='staff'?(r.to==='Propriétaire'?r.to:'Équipe'):r.to,target));
 to.disabled=targets.length===1;to.value=role;refresh();el('viewer').scrollTop=0;
 const active=rows.querySelector('[aria-current=true]');if(active)active.scrollIntoView({block:'nearest'});
}
search.oninput=menu;to.onchange=()=>{role=to.value;refresh()};jump.onchange=()=>select(+jump.value);
el('prev').onclick=()=>select(index-1);el('next').onclick=()=>select(index+1);
el('wide').onclick=()=>{mobile=false;refresh()};el('narrow').onclick=()=>{mobile=true;refresh()};
for(const b of document.querySelectorAll('#lang button'))b.onclick=()=>{lang=b.lang;refresh()};
window.addEventListener('resize',fit);menu();select(0);
</script></body></html>`;
}
export function previewGallery(request) {
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':policy+"; frame-ancestors 'none'"};
 if(!isMailPreview(request))return new Response(null,{status:404,headers});
 return new Response(gallery(),{headers:{...headers,'Content-Type':'text/html; charset=UTF-8'}});
}
