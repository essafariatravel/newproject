let people3=[],prefs3=readPrefs(),lastSeen3='',notice3=[],activeOpt3={},recentCases3=[],brief3={};
const countries3=Object.keys(catalog3),isAdmin3=()=>live.can.ledger;

for(let [p,offers] of Object.entries(catalog3)){
 let key=offers[0].iso;
 if(!photos[p])photos[p]=photos[key]||photos['Égypte'];
 if(photos[key])delete photos[key];
 tariff[p]=(offers.find(o=>o.name===programmes[p])||offers[0]).price;
 if(!programmes[p])programmes[p]=offers[0].name;
}

function hasUnread3(ref){return notice3.some(r=>!r.read&&r.ref===ref&&r.kind==='message')}
function launch3(p,opt={}){if(!catalog3[p])return choose3(opt);
 if(!opt.resume&&opt.draftRef){
   const found=drafts36().find(d=>d.draftRef===opt.draftRef);
   if(found)opt={resume:true,id36:found.id36,draftRef:found.draftRef}
 }
 activeOpt3={...opt};window.nextVisa3={...opt};beginVisa(p)}
function choose3(opt={}){if(window.selectCountry3)return selectCountry3(opt);launch3('Chine',opt)}
function finishVisa(done){
 const total=done.reduce((amount,r)=>amount+Number(r.price),0);

 const r=[...done].sort(dsRecent)[0];chosen=r.ref;lastSeen3=r.ref;
 activeOpt3={};window.nextVisa3={};brief3={country:r.country,program:r.program};
 resetHome32();homeFilters=newState();filters=newState();dsMulti=false;dsSel.clear();dsPage=0;dsBatch=false;
 prevView='home';homeScroll=0;context33=null;
 recentReceipt35={total,refs:done.map(x=>x.ref),balance:account};
 go('cases');
 const success=q('.sent35 .confirmed35');if(success)pulse34(success);
 if(keyMode)focus34(q('.sent35 [data-do=again3]'))

}
function save3(name,blob){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),18000)}
function csv3(filename,table){const safe=v=>{if(typeof v==='number'&&Number.isFinite(v))return String(v);let s=String(v==null?'':v);return '"'+(/^(?:[\t\r\n]|\s*[=+@\-])/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'};save3(filename,new Blob(['\uFEFF'+table.map(r=>r.map(safe).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));toast('Export CSV prêt')}

;
;(function(){
"use strict";
const today=live.today,earliest=live.minimumExpiry;
const validityDate=new Date(earliest+'T12:00:00').toLocaleDateString('fr-FR',{year:'numeric',month:'long',day:'numeric'});
let serial36=0, drafts, lists, active=null, blobs=[];
function releasePreview6(){blobs.forEach(url=>URL.revokeObjectURL(url));blobs=[]}
function reset(){
 drafts=new Map();serial36=0; lists=[]; active=null;
 blobs.forEach(url=>URL.revokeObjectURL(url));blobs=[];
 window.lastPrograms3={};window.nextVisa3=null
}
reset();
window.resetVisaDrafts=reset;
/** @param {string|number} [i] */
function btn(a,body,cls='vsLite',i='',attrs=''){
 return '<button type="button" data-vs="'+a+'" class="'+cls+'" data-i="'+i+'" '+attrs+'>'+body+'</button>'
}
function opts(list,value){return list.map(([id,label])=>'<option value="'+esc(id)+'"'+(String(value)===String(id)?' selected':'')+'>'+esc(label)+'</option>').join('')}
const initials=s=>s.trim().split(/\s+/).slice(0,2).map(a=>a[0]||'').join('').toUpperCase();
function filename(s){let n=norm(s);return (n.includes('photo')?'photo.jpg':n.includes('passeport')&&!n.includes('parent')?'passeport.pdf':n.includes('bancaire')?'releve-bancaire.pdf':n.includes('casier')?'casier-judiciaire.pdf':n.includes('billet')?'billet.pdf':n.replace(/[^a-z0-9]+/g,'-').slice(0,35).replace(/-$/,'')+'.pdf')}
function vacant(p={}){return {id:p.id||'',name:p.name||'',nationality:p.nationality||prefs3.nationality||'Algérie',expiry:p.expiry||'',passport:p.passport||'',dob:p.dob||'',note:p.note||'',files:{}}}
function list(){return people3.filter(p=>!p.archived&&!p.merged)}
function profile(id){return list().find(p=>String(p.id)===String(id))}
function dayText(o){
 let a=Number(o.min)||1,b=Number(o.max)||a;
 return(a===b?(a===1?'1 jour ouvré':a+' jours ouvrés'):a+' à '+b+' jours ouvrés')
}
const prep={'Chine':'la Chine','Égypte':'l’Égypte','Indonésie':'l’Indonésie','Qatar':'le Qatar','Afrique du Sud':'l’Afrique du Sud','Vietnam':'le Vietnam','Algérie':'l’Algérie','Liban':'le Liban','Bénin':'le Bénin','Turquie':'la Turquie','Thaïlande':'la Thaïlande','Tanzanie':'la Tanzanie','Arménie':'l’Arménie','Azerbaïdjan':'l’Azerbaïdjan','Bhoutan':'le Bhoutan','Éthiopie':'l’Éthiopie','Ghana':'le Ghana','Jordanie':'la Jordanie','Cambodge':'le Cambodge','Sri Lanka':'le Sri Lanka','Ouganda':'l’Ouganda','Ouzbékistan':'l’Ouzbékistan'};
const type=o=>o.category||(/sticker/i.test(o.name)?'Sticker':/sponsor/i.test(o.name)?'Sponsorisé':/garantie/i.test(o.name)?'Garantie':'Électronique');
const labelN=n=>n+(n===1?' pièce':' pièces');
function openVS(title,html){drawer(title,'<div class="vsPane">'+html+'</div>','vs');q('.sheet',overlay).classList.add('vsPopup')}
function err(text,el=null){
 const out=q('#vsError',overlay);
 if(!out){toast(text,'error');return}
 clearError();
 out.textContent=text;
 out.hidden=false;
 if(el){
  el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby','vsError');
  el.insertAdjacentElement('afterend',out);
  el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'});
  if(window.shake34)shake34(el);
 }else out.focus({preventScroll:true});
 out.scrollIntoView({block:'nearest'});
}
function clearError(){
 const out=q('#vsError',overlay);if(!out)return;
 const previous=q('[aria-describedby="vsError"]',overlay);
 if(previous){
  previous.removeAttribute('aria-invalid');previous.removeAttribute('aria-describedby');
  if(previous.id==='vsExpiry'){
   previous.setAttribute('aria-describedby','vsValidity');
   id('vsValidity').hidden=false;
   previous.setAttribute('aria-invalid',String(Boolean(previous.dataset.day&&previous.dataset.day<earliest)))
  }
 }
 out.hidden=true;out.textContent=''
}
const errorSlot='<p role="alert" tabindex="-1" id="vsError" hidden></p>';
const update=msg=>{if(msg)toast(msg)};
function invalidField(s,group){
 if(!s.name.trim())return ['vsName','Indiquez le nom complet.'];
 if(!nationalityCode(s.nationality.trim()))return ['vsNat','Choisissez une nationalité.'];
 if(group&&!s.passport.trim())return ['vsPass','Passeport obligatoire pour un groupe.'];
 if(s.passport&&(/^([A-Z0-9])\1+$/i.test(s.passport)||!/^(?=.*[0-9])[A-Z0-9]{6,20}$/i.test(s.passport)))return ['vsPass','Saisissez 6 à 20 lettres ou chiffres, dont au moins un chiffre.'];
 if(!s.expiry)return ['vsExpiry','Indiquez la date d’expiration du passeport.'];
  if(s.expiry<earliest)return ['vsExpiry','Passeport valable moins de sept mois. Validité requise jusqu’au '+validityDate+' inclus.'];
 return null
}
const legal=(s,group)=>invalidField(s,group)?.[1]||'';
const nameKey=s=>norm(s).replace(/\s+/g,' ');
const token=s=>s.passport.trim().toUpperCase();
function duplicate(p,all){return all.some(a=>a!==p&&((token(a)&&token(a)===token(p))||(p.id&&p.id===a.id)))}
function safeFiles(p){return Object.values(p.files).flat()}
const copy6=(fr,en,ar)=>prefs3.lang==='ar'?ar:prefs3.lang==='en'?en:fr;
function mask6(p){
 const digits=String(p.passport||'').replace(/[^A-Za-z0-9]/g,'').slice(-4);
 return digits?'<bdi dir="ltr" translate="no">•••• '+esc(digits)+'</bdi>':''
}
function identityLine6(p){
 return [mask6(p),p.expiry?esc(when(p.expiry)):''].filter(Boolean).join(' · ')
}
const changedIdentity6=(a,b)=>a.name.trim().replace(/\s+/g,' ').toLowerCase()!==b.name.trim().replace(/\s+/g,' ').toLowerCase()
 ||nationalityCode(a.nationality)!==nationalityCode(b.nationality)||token(a)!==token(b)||a.expiry!==b.expiry;
function containsWork6(p){
 return p.name||p.passport||p.expiry||p.note||safeFiles(p).length||p.shelf?.size
}
function validity(day){
 let rem=0;
 for(let date=Date.parse(today)+864e5;date<=Date.parse(day);date+=864e5)if(![5,6].includes(new Date(date).getUTCDay()))rem++;
 return rem
}
function session(country){
 const id36='d'+(++serial36);
 let kept36=false;
 // Separate snapshots prevent one draft's price refresh from silently
 // changing the attachments or total of another in-progress order.
 const offers=catalog3[country].slice();
 let swapPerson=null,cycle=0,draftRef='',pick=-1, members=[vacant()], current=0,date='',category='',search='',order='',lastPick=-1,freezed=false,staged=[],batchSlot=0,target=-1;
 const pendingIdentity=new WeakMap();
 let editing=null;
 let completion=null;
 const identity=p=>({id:p.id,name:p.name,nationality:nationalityCode(p.nationality),passport:p.passport,expiry:p.expiry});
 const passportApi='/api/agency/travellers';
 const shell=document.createElement('section');shell.className='vsRoot';
 const sel=()=>offers[pick], person=()=>members[current],group=()=>members.length>1,unit=()=>Number(sel().price),total=()=>members.length*unit();
 const docs=()=>sel().docs.map(n=>typeof n==='string'?n:n.name);
  const optional=i=>!sel().requirements[i].required;
  const canShare=i=>group()&&sel().requirements[i].shared&&ownFiles(i).every(f=>f.local);
 const required=()=>docs().map((_,i)=>i).filter(i=>!optional(i));
 const missing=p=>required().filter(i=>!p.files[i]||!p.files[i].length);
 const match=(s)=>rows.find(r=>r.visaId===sel().id&&nameKey(r.name)===nameKey(s.name)&&!['ready','cancelled','refused','rejected','draft'].includes(r.status));
 function groupLimit(){
  if(!group())return '';
  const files=members.flatMap(safeFiles);
  const bytes=files.reduce((n,f)=>n+f.bytes,0);
  const mb=copy6('Mo','MB','ميغابايت');
  if(files.length>30)return files.length+' / 30 '+copy6('fichiers. Retirez les fichiers en trop.','files. Remove extra files.','ملفاً. احذف الملفات الزائدة.');
  if(bytes<=24*1048576)return '';
  const amount=n=>Number((Math.ceil(n*10/1048576)/10).toFixed(1)).toLocaleString(prefs3.lang);
  return amount(bytes)+' '+mb+' / 24 '+mb+' · '+copy6('À réduire de','Reduce by','خفّض الحجم بمقدار')+' '+amount(bytes-24*1048576)+' '+mb
 }
 function issue(){
  if(groupLimit())return groupLimit();
  if(total()>account)return 'Solde insuffisant pour cette formule.';


  for(let i=0;i<members.length;i++){
   const p=members[i], who=group()?(p.name||'Voyageur '+(i+1))+' · ':'';
   if(!p.name)return who+'Sélectionnez un voyageur.';
   if(legal(p,group()))return who+'Complétez le passeport.';
   if(duplicate(p,members))return 'Un passeport distinct par voyageur est requis.';
   const m=missing(p).length;
   if(m)return who+'Ajoutez '+labelN(m)+'.'
  }
  return ''
 }
 function photo(){
  const image='<div class="vsPhoto"><img src="'+photos[country]+'" alt="">'+(pick<0?'':'<strong>'+esc(country)+'</strong>')+'</div>';
  if(pick>=0)return image;
  return '<aside class="vsDestination">'+image+'<div class="vsLinks">'+
   btn('home',icon('ArrowLeftRight',18)+'Autre pays','vsTextAction')+'</div></aside>'
 }
 const rate=i=>Number(offers[i].price);
 const groupCaption=()=>group()?'<p class="vsGroupCaption">'+icon('UsersRound',17)+'<span>Tarifs pour '+members.length+' voyageurs</span></p>':'';
 function offerPrice(i){
  const each=rate(i);
  return '<span class="vsFare"><strong class="vsPrice" dir="ltr">'+money(each*members.length)+'</strong>'+
    (group()?'<small class="vsUnit" dir="ltr">'+members.length+' × '+money(each)+'</small>':'')+'</span>'
 }
 function filteredOffers(){
  const rows=offers.map((o,i)=>({o,i})).filter(({o})=>(!category||type(o)===category)&&norm(o.name+' '+translate3(o.name)+' '+(o.desc||'')).includes(norm(search)));
  if(order)rows.sort((a,b)=>(order==='max'?a.o.max-b.o.max:0)||rate(a.i)-rate(b.i)||a.o.max-b.o.max);
  return rows
 }
 function watchPrices(){
  qa('.vsPick',shell).forEach(button=>agencyJourney.price(q('.vsPrice',button),offers[Number(button.dataset.i)]))
 }
 function offerRows(){
  return filteredOffers().map(({o,i})=>{
   const optional=o.optional||[],n=o.docs.filter(d=>!optional.includes(d)).length;
   return '<section class="vsOffer">'+btn('program','<span class="vsOfferHeading"><strong>'+esc(o.name)+'</strong><span>'+dayText(o)+(window.lastPrograms3[country]===o.name?' · Dernier choix':'')+'</span></span>'+offerPrice(i)+'<span class="vsChoose">'+icon('ArrowRight',20)+'</span>','vsPick',i,'aria-label="Choisir · '+esc(o.name)+' · '+money(rate(i)*members.length)+(group()?' · '+members.length+' × '+money(rate(i)):'')+'"')+
    '<div class="vsMeta">'+btn('conditions',icon('Files',17)+labelN(n)+(optional.length?' + '+optional.length+' en option':'')+' et conditions '+icon('ChevronRight',16),'vsTextAction',i)+'</div></section>'
  }).join('')||'<p class="vsNote">Aucune formule ne correspond à ces filtres.</p>'+btn('clear','Effacer les filtres')
 }
 function picker(){
  const categories=Array.from(new Set(offers.map(type)));
  const filter=(key,label,items,value)=>'<label class="vsFilter"><select id="'+key+'" aria-label="'+label+'">'+opts(items,value)+'</select>'+icon('ChevronDown',16)+'</label>';
  return '<div class="vsPicker"><section class="vsPrograms"><div class="vsCompareHead"><div><h1 tabindex="-1">Quel visa pour '+esc(prep[country]||country)+'&#8239;?</h1>'+groupCaption()+'</div>'+btn('compare',icon('Columns2',18)+'Comparer','vsTextAction')+'</div>'+
  (offers.length>3?'<div class="vsFilters"><label class="vsSearch">'+icon('Search',18)+'<input type="search" id="vsSearch" value="'+esc(search)+'" aria-label="Rechercher une formule" placeholder="Rechercher une formule"></label>'+(categories.length>1?filter('vsCategory','Catégorie',[['','Toutes les catégories'],...categories.map(s=>[s,s])],category):'')+filter('vsSort','Trier les formules',[['','Trier par'],['price','Prix croissant'],['max','Plus rapide']],order)+'</div>':'')+
  '<div class="vsOfferList">'+offerRows()+'</div></section>'+photo()+'</div>'
 }
 function compare(a,b){
  const selected=filteredOffers().map(x=>x.i);
  if(a==null)a=selected[0]??0;
  if(b==null)b=selected[1]??(a+1)%offers.length;
  const already=topLayer&&q('.vsComparison',overlay);
  const expanded=already?qa('details',already).map(x=>x.open):[];
  const cards=[a,b].map((i,j)=>{const o=offers[i];return '<section><select class="field" id="vsCompare'+j+'" aria-label="Formule '+(j+1)+'">'+opts(offers.map((x,k)=>[k,x.name]),i)+'</select>'+offerPrice(i)+'<span class="vsDelivery">'+dayText(o)+'</span>'+btn('program','Choisir '+icon('ArrowRight',17),'btn primary',i)+'<b>'+labelN(o.docs.length)+'</b><ul>'+o.docs.map(x=>'<li class="'+(offers[j?a:b].docs.includes(x)?'':'vsDiff')+'">'+esc(x)+((o.optional||[]).includes(x)?'<span> · Facultatif</span>':'')+'</li>').join('')+'</ul><details><summary>Conditions</summary><p>'+esc(o.desc||'')+'</p></details></section>'});
  if(already){
   already.innerHTML=cards.join('');
   qa('.vsPrice',already).forEach((node,j)=>agencyJourney.price(node,offers[[a,b][j]]));
   qa('details',already).forEach((x,i)=>x.open=expanded[i]);return
  }
  openVS('Comparer les formules','<h2>'+esc(country)+'</h2>'+groupCaption()+'<div class="vsComparison">'+cards.join('')+'</div>');
  q('.sheet',overlay).classList.add('vsWide');
  qa('.vsComparison .vsPrice',overlay).forEach((node,j)=>agencyJourney.price(node,offers[[a,b][j]]))
 }
 function conditions(i){
  const o=offers[i];
  openVS('Conditions et pièces','<h2>'+esc(o.name)+'</h2>'+groupCaption()+'<div class="vsConditionsFare">'+offerPrice(i)+'<span class="vsDelivery">'+dayText(o)+'</span></div><p>'+esc(o.desc||'Consultez les pièces requises pour cette formule.')+'</p><h3>'+labelN(o.docs.length)+'</h3>'+
   o.docs.map((s,i)=>'<div class="vsLine">'+paper(filename(s),28)+'<span>'+esc(s)+((o.optional||[]).includes(s)?'<small>Facultatif</small>':'')+hint6(o.requirements[i])+'</span></div>').join('')+
   (pick!==i?btn('program','Choisir cette formule '+icon('ArrowRight'),'btn primary',i):''));
  agencyJourney.price(q('.vsConditionsFare .vsPrice',overlay),o)
 }
 function readIdentity(){
  return vacant({name:id('vsName').value.trim(),nationality:id('vsNat').value.trim(),passport:id('vsPass').value.toUpperCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace(/\s/g,''),expiry:id('vsExpiry').dataset.day,note:id('vsMemo').value.trim()})
 }
 function trackIdentity(){
  if(!editing||!id('vsName'))return;
  const f=readIdentity(),key=editing.edit?'existing':'entry';
  const state=pendingIdentity.get(editing.person)||{};
  state[key]={...f,name:id('vsName').value,nationality:id('vsNat').value,note:id('vsMemo').value,passport:id('vsPass').value};
  pendingIdentity.set(editing.person,state)
 }
 function editor(p){
  const edit=p===person();
  editing={person:person(),edit};
  const saved=pendingIdentity.get(person())?.[edit?'existing':'entry'];
  if(saved)p=saved;
  const nat=live.nationalities.map(n=>n[prefs3.lang==='ar'?3:prefs3.lang==='en'?2:1]);
  openVS('Identité du voyageur','<h2>'+(edit?'Infos du voyageur':'Nouveau voyageur')+'</h2><p class="vsNote">Recopiez les informations inscrites sur le passeport.</p>'+
  '<div class="vsFields"><label>Nom complet<input id="vsName" aria-required="true" class="field" value="'+esc(p.name)+'" placeholder="Nom et prénom" maxlength="60" autocomplete="off"></label>'+
  '<label>Nationalité<input class="field" id="vsNat" aria-required="true" value="'+esc(nationalityInput(p.nationality))+'" list="vsCountries" maxlength="44" autocomplete="off"><datalist id="vsCountries">'+nat.map(v=>'<option value="'+esc(v)+'"></option>').join('')+'</datalist></label>'+
  '<label>Numéro du passeport'+(group()?'':' <small>Facultatif</small>')+'<input class="field" id="vsPass" dir="ltr" spellcheck="false" autocapitalize="characters" aria-required="'+group()+'" value="'+esc(p.passport)+'" placeholder="Ex. A10000045" autocomplete="off" maxlength="20"></label>'+
  '<div>Expiration du passeport'+btn('expiry',(p.expiry?when(p.expiry):'Choisir une date')+icon('CalendarDays',18),'field vsExpiry','','id="vsExpiry" aria-label="Expiration du passeport" aria-describedby="vsValidity" data-day="'+esc(p.expiry)+'"')+'<small id="vsValidity"></small></div>'+
  '<label>Note pour ESSAFARIA <small>Facultatif</small><textarea class="field" rows="2" id="vsMemo" maxlength="250">'+esc(p.note)+'</textarea></label></div>'+errorSlot+
  btn('savePerson','Utiliser pour cette demande','btn primary',edit?1:0)+
  (edit&&person().id&&window.editVisaTraveller6?btn('editProfile6',copy6('Corriger la fiche voyageur','Edit traveller profile','تعديل ملف المسافر'),'vsTextAction'):'')+
  btn('lookup','Rechercher un voyageur','vsTextAction'));
  validityHint();
  const first=invalidField(p,group())?.[0];
  const field=id(edit&&first?first:'vsName');
  field.focus({preventScroll:true});field.scrollIntoView({block:'nearest'});
  q('.vsFields',overlay).addEventListener('keydown',e=>{
   if(e.isComposing||e.key!=='Enter'||!(e.target instanceof HTMLInputElement))return;
   e.preventDefault();
   const keys=['vsName','vsNat','vsPass','vsExpiry'];
   const next=keys[keys.indexOf(e.target.id)+1];if(!next)return;
   const error=invalidField(readIdentity(),group());
   if(error&&error[0]===e.target.id){err(error[1],e.target);return}
   if(next==='vsExpiry'&&id(next).dataset.day>=earliest)q('[data-vs=savePerson]',overlay).click();
   else id(next).focus()
  })
 }
 function validityHint(){
   let day=id('vsExpiry').dataset.day,hint=id('vsValidity'),bad=day&&day<earliest;
   hint.textContent=(bad?'Validité insuffisante. Minimum requis le ':'Validité requise jusqu’au ')+validityDate+'.';
   id('vsExpiry').setAttribute('aria-label',translate3('Expiration du passeport')+' · '+translate3(day?when(day):'Choisir une date'));
   hint.hidden=q('#vsExpiry + #vsError:not([hidden])',overlay)!==null;
   hint.classList.toggle('vsInvalid',!!bad);id('vsExpiry').setAttribute('aria-invalid',bad?'true':'false')

 }
 function searchPeople(s=''){
  const terms=norm(s).replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).split(/\s+/).filter(Boolean);
  return list().filter(p=>matchedPassport('vsFind',s,p)||terms.every(t=>norm(p.name+' '+p.passport).includes(t))).map(p=>{
   const taken=duplicate(p,members.filter((_,i)=>i!==current));
   return btn('choosePerson','<span class="vsInitials">'+esc(initials(p.name))+'</span><span><b>'+esc(p.name)+'</b><small>'+esc(p.nationality)+(identityLine6(p)?' · '+identityLine6(p):'')+(taken?' · Déjà sélectionné':!p.expiry||p.expiry<earliest||group()&&!p.passport?' · À compléter':' · Passeport valide')+'</small></span>'+icon('ChevronRight',17),'vsLine',esc(p.id),taken?'disabled':'')
  }).join('')||'<p class="vsNote">Aucun voyageur trouvé.</p>'
 }
 function lookup(){
  openVS('Choisir un voyageur','<h2>Vos voyageurs</h2><input type="search" class="field" id="vsFind"  aria-label="Nom ou passeport" placeholder="Nom ou passeport">'+
   btn('custom',icon('Plus',18)+'Nouveau voyageur','btn primary')+'<div id="vsMatches">'+searchPeople()+'</div>');
  id('vsFind').focus();
  id('vsFind').onkeydown=async e=>{
   if(e.isComposing||!['Enter','ArrowDown','ArrowUp'].includes(e.key))return;
   e.preventDefault();
   const input=id('vsFind');
   if(e.key==='Enter'&&window.waitPassport6&&(!await window.waitPassport6(input)||!input.isConnected||document.activeElement!==input))return;
   const results=qa('#vsMatches button:not([disabled])',overlay);
   if(e.key!=='Enter'){focus34(results[e.key==='ArrowDown'?0:results.length-1],true);return}
   if(results.length===1)results[0].click();
   else if(results.length)results[0].focus()
  };
  id('vsMatches').onkeydown=e=>{
   if(!['ArrowDown','ArrowUp'].includes(e.key)||e.isComposing)return;
   const options=qa('#vsMatches button:not([disabled])',overlay),index=options.findIndex(el=>el===e.target);
   if(index===-1)return;
   e.preventDefault();focus34(options[index+(e.key==='ArrowDown'?1:-1)]||id('vsFind'),true)
  }
 }
 function profiles(){
  const p=person();

  if(p.name)return '<div class="vsSelected">'+btn('editPerson','<span class="vsInitials">'+esc(initials(p.name))+'</span><span><strong>'+esc(p.name)+'</strong><small>'+esc(p.nationality)+(mask6(p)?' · '+mask6(p):'')+' · '+(p.expiry?'Expire le '+when(p.expiry):'Expiration manquante')+'</small></span>'+icon('Pencil',16),'vsProfileEdit')+btn('lookup',icon('ArrowLeftRight',17)+'Autre voyageur','vsTextAction')+'</div>';
  const choices=list().filter(item=>!duplicate(item,members.filter((_,j)=>j!==current))).slice(0,3);
  return '<div class="vsProfiles">'+choices.map(item=>btn('person','<span class="vsInitials">'+esc(initials(item.name))+'</span><span>'+esc(item.name)+'<small class="vsIdentity6">'+identityLine6(item)+'</small></span>','vsPerson',esc(item.id))).join('')+
    btn('lookup',icon('Search',17)+'Autre','vsTextAction')+btn('custom',icon('UserPlus',19),'vsIcon vsCreate35','','title="Nouveau voyageur" aria-label="Nouveau voyageur"')+'</div>'
 }
 const complete=p=>!!(p.name&&!legal(p,group())&&!duplicate(p,members)&&!missing(p).length);
 function groupEditor(){
  return '<div class="vsCrew">'+members.map((p,i)=>btn('member','<span class="vsIndex">'+(complete(p)?icon('Check',15):i+1)+'</span><span>'+esc(p.name?p.name.split(' ')[0]:'Voyageur')+'</span>','vsMember'+(complete(p)?' vsMemberOk':''),i,'title="'+esc(p.name||'Voyageur '+(i+1))+'" aria-pressed="'+(current===i)+'"')).join('')+
   (members.length<live.can.maxParty?btn('addMember',icon('Plus',19),'vsIcon','','aria-label="Ajouter un voyageur" title="Ajouter un voyageur"'):'')+
   btn('lists',icon('UsersRound',18)+'Mes groupes','vsTextAction')+(members.length>2?btn('dropMember',icon('UserMinus',18),'vsRemove','','aria-label="Retirer ce voyageur" title="Retirer ce voyageur"'):'')+'</div>'
 }
 function groupLists(){

  openVS('Listes de voyageurs','<h2>Mes groupes</h2><p class="vsNote">Chargez une liste pour remplacer les voyageurs de cette demande. Les pièces des voyageurs communs sont conservées.</p>'+
   lists.map((g,i)=>'<div class="vsRoster">'+btn('load',esc(g.label)+icon('ChevronRight',16),'vsTextAction',i)+'<span>'+g.members.map(x=>esc(x.name)).join(' · ')+'</span>'+
    '<div>'+btn('rename','Renommer','vsTextAction',i)+btn('deleteList','Supprimer','vsTextAction',i)+'</div></div>').join('')+
   '<h3>Enregistrer ce groupe</h3><input class="field" id="vsList" placeholder="Nom de la liste" aria-label="Nom de la liste" maxlength="48" autocomplete="off">'+errorSlot+
   btn('saveGroup','Enregistrer les voyageurs','btn primary'))
 }
 function usePerson(p,confirm=false){
  const old=person();
  const replacing=old.name&&(!p.id||old.id!==p.id||changedIdentity6(old,p))&&old.files!==p.files;
  if(!confirm&&p!==old&&replacing&&(safeFiles(old).length||old.shelf?.size)){
   swapPerson=p;
   openVS('Changer de voyageur','<h2>'+esc(p.name)+'</h2><p class="vsNote">Les pièces de '+esc(person().name)+' seront retirées de cette demande.</p>'+btn('swap','Changer de voyageur','btn primary')+btn('done','Annuler','btn vsDone'));return
  }
  if(duplicate(p,members.filter((_,i)=>i!==current))){err('Ce voyageur ou son passeport est déjà dans le groupe.');return}
  if(!replacing&&(!person().name||person().id&&person().id===p.id)){
   if(person().id&&p.files!==person().files)p.note=person().note;
   p.files=person().files;p.shelf=person().shelf
  }
  const choosing=!person().name&&group()&&!legal(p,true);
  pendingIdentity.delete(person());editing=null;completion=null;members[current]=p;
  agencyJourney.signal('start',sel());
  if(choosing){
   const next=members.findIndex((m,i)=>i!==current&&!m.name&&!safeFiles(m).length&&!pendingIdentity.has(m));
   if(next>=0){
    current=next;closeDrawer(false);draw(false,'member');
    if(keyMode)focusStep('.vsProfiles .vsPerson,.vsProfiles [data-vs=lookup]');
    return
   }
  }
  closeDrawer(false);draw(false,'person');
  if(legal(p,group()))editor(p)
 }
 function margin(){
  if(!date)return '';
  const n=validity(date),d=n-sel().max;
  const msg=d<0?'Départ serré, délai estimé de '+dayText(sel())+'.':d===0?'Aucune marge avant le départ.':'Marge estimée de '+d+(d===1?' jour ouvré.':' jours ouvrés.');
  return '<p role="status" class="vsMargin'+(d<=0?' vsWarn':'')+'">'+msg+'<small>Hors vendredi et samedi, jours fériés non déduits.</small></p>'
 }
 function primaryAction(){
  if(checkout)return btn('retry',checkout.sent?'Vérifier l’envoi':'Renvoyer la même demande','btn primary vsSend');
  /** @param {string|number} [idx] */
  const action=(key,label,symbol='ArrowRight',idx='')=>btn(key,label+icon(symbol,19),'btn primary vsSend',idx);
  if(groupLimit())return btn('done',copy6('Limite du groupe dépassée','Group limit exceeded','تجاوزت حد المجموعة'),'btn primary vsSend','','disabled');
  const p=person();
  if(!p.name)return action('lookup','Choisir un voyageur');
  if(legal(p,group())||duplicate(p,members))return action('editPerson','Modifier le passeport');
  if(missing(p).length)return action('batch','Ajouter '+labelN(missing(p).length),'Upload');
  const j=members.findIndex(m=>!complete(m));
  if(j>=0)return action('member',members[j].name?'<span>Continuer avec</span> '+esc(members[j].name.split(' ')[0]):'Passer au voyageur '+(j+1),'ArrowRight',j);
  if(total()>account)return live.can.fund?action('wallet','Déclarer un virement','Wallet'):btn('done','Solde insuffisant','btn primary vsSend','','disabled');
  return btn('send','<span>Envoyer la demande</span><span>· '+money(total())+'</span>'+icon('ArrowUpRight',20),'btn primary vsSend vsReady')
 }
 function summary(){
  const amount=total(),short=amount>account,p=person(),cnt=members.filter(complete).length;
  const phrase=p.name&&legal(p,group())?legal(p,group()):'';
  return '<aside class="vsAside" aria-label="Récapitulatif">'+photo()+
   '<div class="vsClient"><h2>'+(group()?members.length+' voyageurs':esc(p.name)||'Votre demande')+'</h2>'+
   (group()?'<div class="vsProgress"><span>'+members.map(m=>'<i class="'+(complete(m)?'marked':'')+'"></i>').join('')+'</span><strong>'+cnt+' / '+members.length+'</strong> '+(cnt===1?'prêt':'prêts')+'</div>':'')+
   btn('conditions',dayText(sel())+' · Conditions '+icon('ChevronRight',15),'vsTextAction',pick)+'</div>'+
   btn('date',icon('CalendarDays',20)+'<span>'+(date?'Départ le '+when(date):'Départ')+'</span><span class="vsOptional">'+(date?'Modifier':'Facultatif')+'</span>'+icon('ChevronDown',16),'vsDate','','aria-haspopup="dialog"')+margin()+
   '<dl class="vsMoney"><div><dt>Solde disponible</dt><dd>'+money(account)+'</dd></div>'+
   '<div class="'+(short?'vsShort':'')+'"><dt>'+(short?'Montant manquant':'Solde après envoi')+'</dt><dd>'+money(Math.abs(account-amount))+'</dd></div>'+
   '<div><dt>Total'+(group()?'<small>'+members.length+' × '+money(unit())+'</small>':'')+'</dt><dd>'+money(amount)+'</dd></div></dl>'+
   (groupLimit()?'<p class="vsWarnMsg" role="status">'+esc(groupLimit())+'</p>':'')+
   (phrase?'<p class="vsWarnMsg" role="status">'+esc(phrase)+'</p>':'')+
   (short&&!checkout&&!live.can.fund?'<p class="vsWarnMsg">'+copy6('Contactez le responsable de votre agence.','Contact your agency administrator.','تواصل مع مسؤول وكالتك.')+'</p>':'')+
   (short&&!checkout&&live.can.fund?'<div class="vsFund6"><p>'+copy6('Préparez vos pièces. L’envoi sera possible après crédit.','Prepare your files now. Submit when the funds arrive.','يمكنك تحضير الملفات الآن وإرسال الطلب عند وصول الرصيد.')+'</p>'+
    btn('bank6','Coordonnées bancaires','vsTextAction')+(cnt<members.length?btn('wallet','Déclarer un virement','vsTextAction'):'')+'</div>':'')+
   primaryAction()+
   '<div class="vsScenario">'+btn('pause',icon('Bookmark',18)+'Reprendre plus tard','vsTextAction')+'</div></aside>'
 }
 function vault(i,p=person()){
  const entry=p.source;
  if(!live.can.vault||!entry||nameKey(entry.name)!==nameKey(p.name)||entry.passport!==p.passport||entry.expiry!==p.expiry||entry.nationality!==nationalityCode(p.nationality))return null;
  return entry.reusable.find(d=>d.typeId===sel().requirements[i].id&&(!d.tripSpecific||d.programmeId===sel().id))

 }
 function hint6(item){
  const text=item?.notes?.trim();
  return text?'<small class="vsNote6" dir="auto">'+esc(text)+'</small>':''
 }
 function docRows(){
  return docs().map((s,i)=>{
   const files=person().files[i]||[], f=files[0], reuse=vault(i);
   const shared=canShare(i)&&f&&members.some(m=>m!==person()&&!(m.files[i]||[]).length);
   const line=f?'<span><b>Ajouté</b> · '+esc(f.name)+(files.length>1?' + '+(files.length-1):'')+'</span>':optional(i)?'<span>Facultatif</span>':'';
   return '<li class="vsFile" data-slot="'+i+'">'+btn(f?(files.length===1?'preview35':'file'):'add','<span class="vsThumb">'+paper(filename(s),39)+(f?'<span>'+icon('Check',14)+'</span>':'')+'</span><span class="vsLabel">'+esc(s)+line+(!f?hint6(sel().requirements[i]):'')+'</span>','vsFileName',i,'title="'+(f?(files.length===1?'Aperçu':'Gérer les fichiers'):'Ajouter des fichiers')+'"')+
   (f?(shared?btn('share',icon('UsersRound',17)+'Pour tous','vsTextAction',i,'title="Copier aux voyageurs sans pièce dans cette rubrique"'):'')+btn('file',icon('Ellipsis',21),'vsIcon',i,'aria-label="Gérer les fichiers" title="Gérer les fichiers"'):
   (reuse?btn('reuse','Réutiliser','vsTextAction',i):'')+btn('native35',icon('Plus',18)+'<span>Ajouter</span>','vsLite',i,'title="Choisir un fichier"'))+'</li>'
  }).join('')
 }
 function fromVault35(){return missing(person()).filter(i=>vault(i))}
 function docsArea(){
  const n=required().length,c=n-missing(person()).length,p=person();
  const reuse=fromVault35();
  return '<div class="vsDocHead"><h2>'+(group()&&p.name?'Pièces · '+esc(p.name.split(' ')[0]):'Pièces')+'<span class="vsCount">'+c+'<span> / '+n+'</span></span></h2>'+
   '<div class="vsRow">'+(c<n?btn('fileHints','Exemples','vsTextAction','','title="Exemples de noms de fichiers"'): '<strong class="vsComplete">'+icon('Check',16)+'Ajoutées</strong>')+
   (!p.name||!legal(p,group())&&missing(p).length?'':btn('batch',icon('Upload',17)+'Importer','vsTextAction'))+'</div></div>'+
   (c<n?'<div class="vsDirect35">'+icon('Upload',16)+'<span>Déposez vos fichiers ici · PDF, JPG, PNG · 2 Mo par fichier</span>'+
     (reuse.length>1?btn('vault35',icon('FolderOpen',17)+'<span>Réutiliser les pièces</span> <b>'+reuse.length+'</b>','vsTextAction','','title="Reprendre les pièces du coffre"'):'')+'</div>':'')+
   '<input type="file" hidden id="vsNative35" accept=".pdf,.jpg,.jpeg,.png" multiple aria-label="Choisir un fichier"><ul class="vsFiles">'+docRows()+'</ul>'
 }
 function workspace(){
  return '<div class="vsWorkspace"><section class="vsForm"><div class="vsTitle"><h1 tabindex="-1">'+esc(sel().name)+'</h1>'+btn(offers.length===1?'switchCountry':'edit',icon('ArrowLeftRight',17)+(offers.length===1?'Autre pays':'Changer'),'vsTextAction')+'</div>'+
   '<div class="vsTitle vsWho"><h2>'+(group()?'Voyageurs':'Voyageur')+'</h2><div class="vsToggle">'+btn('single','Individuel','',0,'aria-pressed="'+!group()+'"')+(live.can.groups?btn('group','Groupe','',1,'aria-pressed="'+group()+'"'):'')+'</div></div>'+
   (group()?groupEditor():'')+'<div class="vsPeople">'+profiles()+'</div><div class="vsDocuments">'+docsArea()+'</div></section>'+summary()+'</div>'
 }
 function focusStep(selector){
  const el=q(selector,shell);if(!el||topLayer)return;
  el.focus({preventScroll:true});
  if(keyMode){
   const r=el.getBoundingClientRect();
   if(r.top<84||r.bottom>window.innerHeight-16)el.scrollIntoView({block:'center'})
  }
 }
 function beforeUpdate(){
  return {
   fare:q('.vsMoney>div:last-child dd',shell)?.textContent,
   ready:q('.vsSend',shell)?.dataset.vs,
   files:qa('.vsFile .vsLabel',shell).map(e=>e.textContent),
   filled:qa('.vsProgress i.marked',shell).map(e=>Array.from(e.parentElement.children).indexOf(e))
  }
 }
 function afterUpdate(last,where=''){
  if(!last)return;
  const amount=q('.vsMoney>div:last-child dd',shell);
  if(amount&&last.fare&&amount.textContent!==last.fare)amount.classList.add('vsChange34');
  const send=q('.vsSend',shell);
  if(send&&last.ready!==send.dataset.vs)send.classList.add('vsAction34');
  qa('.vsProgress i.marked',shell).forEach(e=>{
   if(!last.filled.includes(Array.from(e.parentElement.children).indexOf(e)))e.classList.add('vsMark34')
  });
  if(where==='member'||where==='person'){
   q('.vsPeople',shell)?.classList.add('vsChange34');
   if(where==='member')q('.vsFiles',shell)?.classList.add('vsMemberFiles34')
  }
 }
 function draw(first=false,where=''){
  if(window.dismissCalendar)window.dismissCalendar();
  const old=first?null:beforeUpdate();
  const focused=document.activeElement;
  const key=focused instanceof HTMLElement?focused.dataset.vs:undefined;
  shell.innerHTML=pick<0?picker():workspace();
  if(active===api&&location.pathname===paths.visa)linkVisa();
  if(first){q('h1',shell).focus({preventScroll:true});window.scrollTo(0,0)}
  if(pick<0){
   watchPrices();
   const finder=q('#vsSearch',shell);
   if(finder)finder.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'&&finder.value){e.preventDefault();finder.value='';changes(finder)}
    if(e.key==='Enter'||e.key==='ArrowDown'){
     e.preventDefault();
     const results=qa('.vsPick',shell);
     if(e.key==='Enter'&&results.length===1)results[0].click();
     else results[0]?.focus()
    }
   };
   return
  }
  if(!first){
   q('.vsForm',shell).classList.add('vsStill34');
   afterUpdate(old,where);
   if(where==='person')focusStep('[data-vs=editPerson]');
   else if(where==='member'||group()&&['addMember','group','dropMember'].includes(key))focusStep('.vsMember[aria-pressed=true]');
   else if(!group()&&key==='solo')focusStep('[data-vs=single]');
   else if(key==='accept')focusStep('.vsSend')
  }
 }
 function refresh(i){
  const old=beforeUpdate();
  q('.vsDocuments',shell).innerHTML=docsArea();
  q('aside',shell).outerHTML=summary();
  if(group())q('.vsCrew',shell).outerHTML=groupEditor();
  const labels=qa('.vsFile .vsLabel',shell);
  const modified=labels.map((el,k)=>el.textContent!==old.files[k]||k===i?k:-1).filter(n=>n>=0);
  modified.forEach((n,index)=>{
   const row=labels[n].closest('.vsFile');row.classList.add('vsMoved');
   if(row instanceof HTMLElement)row.style.setProperty('--vs-delay',Math.min(index,4)*25+'ms')
  });
  if(modified.length)q('.vsCount',shell)?.classList.add('vsChange34');
  if(modified.length&&q('.vsComplete',shell))q('.vsComplete',shell).classList.add('vsChange34');
  afterUpdate(old);
  if(!topLayer&&modified.length)focusStep('[data-slot="'+modified[0]+'"] .vsFileName')
 }

 function ownFiles(i){return person().files[i]||[]}
 function fileConfig(i){
  batchSlot=i;let f=ownFiles(i),v=vault(i);
  openVS('Pièces du dossier','<h2>'+esc(docs()[i])+'</h2><p class="vsNote">'+(esc(person().name)||'Voyageur à choisir')+' · '+f.length+' sur 3 fichiers</p>'+
    f.map((x,j)=>'<div class="vsLine">'+paper(x.name,34)+'<div><b>'+esc(x.name)+'</b><small>'+(x.vault?'Depuis le coffre':x.local?'Fichier local':x.shared?'Pièce commune':'Fichier joint')+'</small></div>'+
    btn('zoom',icon('Eye',19),'vsLite',j,'title="Aperçu" aria-label="Aperçu"')+btn('replace',icon('RefreshCw',17),'vsLite',j,'title="Remplacer" aria-label="Remplacer"')+
    btn('del',icon('Trash2',17),'vsLite',j,'title="Retirer" aria-label="Retirer"')+'</div>').join('')+
    (f.length<3?btn('pickFiles',icon('Upload',18)+'Importer depuis cet appareil','btn primary',i):'')+
    (v?btn('reuse',icon('FolderOpen',18)+'Utiliser '+esc(v.name),'vsTextAction',i):'')+
    (f.length&&canShare(i)&&members.some(a=>a!==person()&&!(a.files[i]||[]).length)?btn('share',icon('UsersRound',18)+'Copier pour le groupe','vsTextAction',i)+'<p class="vsNote">La pièce commune sera ajoutée aux voyageurs sans fichier dans cette rubrique.</p>':'')+
    btn('done','Terminé','btn vsDone')+errorSlot)
 }
 function preview(j){
  const file=ownFiles(batchSlot)[j];
  if(!file)return;
  const pdf=/\.pdf$/i.test(file.name);
  const actual=/\.(?:jpe?g|png)$/i.test(file.name);
  if(file.source)return openAttachment(linkedAttachment(file.owner,file.source));
  if(!file.file||(!actual&&!pdf))return toast('Aperçu indisponible.','info');
  releasePreview6();
  const previewUrl=URL.createObjectURL(new Blob([file.file],{type:pdf?'application/pdf':/\.png$/i.test(file.name)?'image/png':'image/jpeg'}));
  blobs.push(previewUrl);
  const control=btn('minus',icon('Minus',18),'vsIcon','','aria-label="Réduire"')+btn('fit','100 %','vsFit','','id="vsScale" title="Taille initiale"')+btn('plus',icon('Plus',18),'vsIcon','','aria-label="Agrandir"');
  openVS('Aperçu de la pièce','<div class="vsViewBar">'+btn('file',icon('ArrowLeft',18)+'Retour aux fichiers','vsTextAction',batchSlot)+(pdf?'':'<div class="vsControl">'+control+'</div>')+'</div>'+
    '<h3>'+esc(file.name)+'</h3>'+
    (pdf?'<p class="vsNote">PDF local. Aucun transfert.</p><a target="_blank" rel="noopener noreferrer" href="'+esc(previewUrl)+'" class="vsPdf">Ouvrir le PDF '+icon('ArrowUpRight',18)+'</a>':
    '<div class="vsZoom"><div id="vsZoomTarget">'+('<img alt="Image sélectionnée" src="'+esc(previewUrl)+'">')+'</div></div>'));
  q('.sheet',overlay).classList.add('vsViewer')
 }
 function showBatch(warnings=[],near=-1){
  const replacing=target>=0;
  const rendered=staged.map((f,j)=>'<div class="vsStaged"><div class="vsLine">'+paper(f.name,28)+'<b translate="no" dir="auto">'+esc(f.name)+'</b>'+btn('unstage',icon('X',16),'vsLite',j,'aria-label="Retirer du lot"')+'</div>'+
    (replacing?'':'<select class="field" data-map="'+j+'" aria-label="Affecter '+esc(f.name)+'">'+opts(docs().map((s,i)=>[i,s]),f.slot)+'</select>')+'</div>').join('');
  const notes=warnings.length?'<div class="vsReject34" role="alert">'+warnings.map(([n,reason])=>'<p><b dir="auto" translate="no">'+esc(n)+'</b> · <span>'+esc(reason)+'</span></p>').join('')+'</div>':'';
  if(!topLayer||!q('#vsImport',overlay)){
   openVS(replacing?'Remplacer un fichier':'Importer des pièces','<h2>'+(replacing?esc(docs()[batchSlot]):'Ajouter des fichiers')+'</h2><p class="vsNote">PDF, JPG, PNG · 2 Mo par fichier. Transfert lors de l’envoi.</p>'+
    '<label class="vsDrop" for="vsImport">'+icon('Upload',22)+'<span>'+(replacing?'Glissez ou choisissez un fichier':'Glissez ou choisissez des fichiers')+'</span><input type="file" id="vsImport" accept=".pdf,.jpg,.jpeg,.png" '+(!replacing?'multiple':'')+'></label>'+

    '<div id="vsWarnings"></div><div id="vsQueue"></div><div class="vsCommit34">'+errorSlot+btn('commit',(replacing?'Confirmer le remplacement':'Ajouter au dossier'),'btn primary')+'</div>');
  }
  clearError();
  id('vsImport').value='';
  id('vsWarnings').innerHTML=notes;
  id('vsQueue').innerHTML=(staged.length>1?'<p class="vsNote">'+copy6('Vérifiez la rubrique de chaque fichier.','Check the category for each file.','تأكد من فئة كل ملف.')+'</p>':'')+rendered;
  const add=q('[data-vs=commit]',overlay);add.disabled=!staged.length;


  const anchor=near<0||!staged.length?id('vsImport'):qa('[data-vs=unstage]',overlay)[Math.min(near,staged.length-1)];
  if(keyMode&&anchor)anchor.focus({preventScroll:true});
  if(notes)id('vsWarnings').scrollIntoView({block:'nearest'});
 }
 function undoFiles35(who,added,text){
  const program=pick;
  toast(text,'success',()=>{
   if(!shell.isConnected||pick!==program||freezed||active!==api||!members.includes(who))return;
   for(const obj of added){
    const items=who.files[obj.slot]||[],index=items.indexOf(obj);
    if(index>=0)items.splice(index,1)
   }
   if(who===person())refresh(-1);else draw()
  })
 }
 function importFiles(files,i,direct=false){
  const input=Array.from(files);
  if(!input.length)return;
  agencyJourney.signal('start',sel());agencyJourney.signal('documents',sel());
  if(target>=0&&input.length!==1)return err('Sélectionnez un seul fichier pour le remplacement.');
  const failed=[], valid=[];
  input.forEach(f=>{
   const reason=!f.size?'Fichier vide. Choisissez une autre copie.':f.size>2097152?'Plus de 2 Mo. Choisissez une copie plus légère.':!(/\.(?:jpg|jpeg|png|pdf)$/i.test(f.name))?'Utilisez un PDF, JPG ou PNG.':'';
   if(reason)failed.push([f.name,reason]);else valid.push(f)
  });
  const capacity=30-staged.length;
  if(valid.length>capacity)failed.push(['+'+(valid.length-capacity),'Limitez le lot à 30 fichiers.']);
  if(target>=0&&valid.length)staged=[];
  const slots=docs().map((_,slot)=>ownFiles(slot).length+staged.filter(a=>a.slot===slot).length);
  // Reserve recognised filenames first so an unnamed scan cannot take their slot.
  const batch=valid.slice(0,capacity);
  const choices=batch.map(f=>i>=0?i:docs().findIndex(s=>norm(f.name).includes(filename(s).split('.')[0])));
  choices.forEach(k=>{if(k>=0)slots[k]++});
  batch.forEach((f,j)=>{
   let slot=choices[j];
   if(slot<0){
    slot=missing(person()).find(k=>slots[k]===0)??slots.findIndex(count=>count===0);
    if(slot<0)slot=Math.max(0,slots.findIndex(count=>count<3));
    slots[slot]++
   }
   staged.push({slot,file:f,name:f.name,bytes:f.size,local:true})
  });
  if(direct&&i>=0&&target<0&&staged.length===1&&!failed.length&&!ownFiles(i).length){
   const row=staged[0],owner=person();
   owner.files[i]=[row];staged=[];refresh(i);
   undoFiles35(owner,[row],'Fichier ajouté à la demande');return
  }
  showBatch(failed)
 }
 function sharedTargets6(){
  const original=ownFiles(batchSlot)[target];
  if(!original?.file||!group()||!sel().requirements[batchSlot]?.shared)return [];
  return members.filter(m=>m!==person()&&m.files[batchSlot]?.some(row=>row.file===original.file))
 }
 function assign(scope=''){
  const result={};
  for(const row of staged){
   const i=row.slot;
   if(!result[i])result[i]=ownFiles(i).slice();
   if(target>=0)result[i][target]=row;
   else result[i].push(row);
   if(result[i].length>3)return err('Trois fichiers maximum par rubrique. Changez la rubrique ou retirez ce fichier.',q('[data-map="'+staged.indexOf(row)+'"]',overlay));
  }
  if(target>=0){
   const others=sharedTargets6(),old=ownFiles(batchSlot)[target];
   if(!old||!staged.length)return;
   if(others.length&&!scope){
    openVS('Remplacer un fichier','<h2>'+esc(docs()[batchSlot])+'</h2><p class="vsNote">'+
     copy6('Cette copie est partagée avec','This file is shared with','الملف مشترك مع')+' '+others.map(m=>esc(m.name||translate3('Voyageur')+' '+(members.indexOf(m)+1))).join(' · ')+'</p>'+
     btn('replaceOne6',copy6('Ce voyageur uniquement','Only this traveller','هذا المسافر فقط'),'btn primary')+
     btn('replaceAll6',copy6('Tous les utilisateurs de cette copie','Everyone using this copy','جميع المسافرين الذين يستخدمون هذه النسخة'),'btn vsDone')+btn('done','Annuler','btn vsDone'));
    return
   }
   if(scope==='all')others.forEach(other=>{
    other.files[batchSlot]=other.files[batchSlot].map(row=>row.file===old.file?{...staged[0],shared:true}:row)
   });
  }
  Object.assign(person().files,result); closeDrawer(false);refresh(-1);staged=[];target=-1
 }
 /** @type {PanoramaOrder|null} */
 let checkout=null;
 let duplicateWarning='';
 /** @type {PanoramaReceipt[]|null} */
 let confirmed=null;
 async function changedMember(){
  const profiles=members.filter(p=>p.id).map(identity);
  if(!profiles.length)return -1;
  const {changed}=await jsonPost(passportApi,{action:'checkProfiles',profiles});
  if(!Array.isArray(changed))throw bookingError('UNAVAILABLE');
  return members.findIndex(p=>changed.includes(p.id))
 }
 function reviewProfile(index){
  current=index;
  const p=person();
  draw(false,'member');
  openVS('Vérifier la fiche','<h2 dir="auto" translate="no">'+esc(p.name)+'</h2>'+
   '<p class="vsNote">La fiche a changé. Actualisez-la puis vérifiez les pièces avant de renvoyer la demande.</p>'+
   btn('refreshPerson','Actualiser la fiche','btn primary')+btn('lookup','Autre voyageur','vsTextAction')+btn('done','Retour','btn vsDone'))
 }
 function askCompletion(p,f,source){
  completion={person:p,fields:f,source};
  const line=(label,value)=>'<div><dt>'+label+'</dt><dd dir="ltr" translate="no">'+esc(value)+'</dd></div>';
  openVS('Compléter la fiche','<h2 dir="auto" translate="no">'+esc(p.name)+'</h2>'+
   '<p class="vsNote">Ces informations seront enregistrées dans la fiche du voyageur et utilisées pour cette demande.</p>'+
   '<dl class="vsMoney">'+(!source.passport&&f.passport?line('Numéro de passeport',f.passport):'')+
   (!source.expiry?line('Expiration du passeport',when(f.expiry)):'')+'</dl>'+errorSlot+
   btn('confirmPassport','Enregistrer et continuer','btn primary')+btn('editPerson','Revenir au formulaire','btn vsDone'))
 }
 async function confirmPassport(button){
  const draft=completion,p=person();
  if(!draft||draft.person!==p||!button.isConnected)return;
  const {source,fields:f}=draft;
  const stillHere=()=>active===api&&p===person()&&completion===draft&&button.isConnected;
  freezed=true;button.disabled=true;button.setAttribute('aria-busy','true');
  try{
   const reply=await jsonPost(passportApi,{action:'completePassport',...identity(f),version:source.version,confirmed:true});
   if(!stillHere())return;
   if(reply.id!==p.id||!Number.isSafeInteger(reply.version))throw bookingError('TRAVELLER_CHANGED');
   f.source={...source,...identity(f),version:reply.version,reusable:[]};
   usePerson(f);
   toast('Fiche voyageur complétée.','success')
  }catch(e){
   if(!stillHere())return;
   if(e.code==='TRAVELLER_CHANGED')return reviewProfile(current);
   if(e.code==='TRAVELLER_DUPLICATE')return err('Ce passeport figure déjà dans une autre fiche. Vérifiez le numéro ou sélectionnez la fiche existante.');
   err(purchaseFeedback(e))
  }finally{
   freezed=false;button.disabled=false;button.removeAttribute('aria-busy')
  }
 }
 async function refreshPerson(button){
  const p=person();
  freezed=true;
  try{
   const fresh=await hydrate(p);
   if(active!==api||person()!==p||(button&&!button.isConnected))return;
   if(!fresh||fresh.id!==p.id||duplicate(fresh,members.filter(m=>m!==p)))return err('Vérifiez le voyageur sélectionné.');
   // A draft can contain a mix of local uploads and obsolete vault links.
   // Keep local files, including those set aside for another programme.
   const valid=file=>!file.source||fresh.source.reusable.some(doc=>doc.id===file.source.id&&doc.typeId===file.source.typeId&&doc.size===file.source.size&&doc.name===file.source.name);
   for(const slot of Object.keys(p.files))p.files[slot]=p.files[slot].filter(valid);
   if(p.shelf)for(const [slot,files] of p.shelf)p.shelf.set(slot,files.filter(valid));
   fresh.note=pendingIdentity.get(p)?.existing?.note??p.note;
   if((p.passport&&p.passport!==fresh.passport)||nameKey(p.name)!==nameKey(fresh.name)||nationalityCode(p.nationality)!==nationalityCode(fresh.nationality)){
    if(fresh.note===p.note)fresh.note='';
    usePerson(fresh);return
   }
   fresh.files=p.files;
   usePerson(fresh);
   toast('Fiche actualisée. Vérifiez les pièces avant l’envoi.')
  }finally{freezed=false}
 }
 function receiptError(e,unknown){
  const title=unknown?'Vérifier l’envoi':e?.code==='CATALOGUE_CHANGED'?'Le tarif a changé':'Envoi interrompu';
  const hint=e?.code==='NO_RECEIPT'?'Aucun reçu trouvé. Vérifiez vos dossiers avant de renvoyer la même demande.':unknown?'Vérifiez la réception de cette demande avant de recommencer.':purchaseFeedback(e);
  openVS(title,'<h2>'+esc(title)+'</h2><p class="vsNote">'+esc(hint)+'</p>'+
    (e?.code==='CATALOGUE_CHANGED'?btn('reloadOffer','Actualiser le programme','btn primary'):
     btn('retry',e?.code==='NO_RECEIPT'?'Renvoyer la même demande':unknown?'Vérifier sans double débit':'Réessayer','btn primary'))+
    btn('done','Retour','btn vsDone'));
 }
 function callBalance6(){
  const short=total()-account;
  if(live.agency)live.agency.balance=account;
  if(typeof head==='function')head();
  refresh(-1);
  if(short>0){
   toast(translate3('Montant manquant')+' · '+money(short),'info');
   focusStep('.vsSend')
  }else toast(translate3('Solde insuffisant pour cette formule.'),'error')
 }
 async function submit(ok=false){
  if(freezed)return;
  const reason=issue();
  if(!checkout&&reason){refresh(-1);toast(reason,'error');focusStep('.vsSend');return}
  const programme=sel(),seq=++cycle;
  if(!checkout)agencyJourney.signal('review',programme);
  const currentScreen=()=>seq===cycle&&active===api&&shell.isConnected&&route==='visa';
  freezed=true;
  const send=q('[data-vs=send]',shell);
  if(send){send.disabled=true;send.setAttribute('aria-busy','true');send.innerHTML='<i class="vsArc"></i>Envoi…'}
  try{
   await operation('activity');
   if(!checkout){
    const [changed,related]=await Promise.all([changedMember(),checkBeforeSend(programme,members)]);
    if(!currentScreen())return;
    if(changed>=0)return reviewProfile(changed);
    const similar=members.flatMap((m,i)=>{
     const check=related[i];
     const prior=check?.similarApplicationId;
     const found=prior?rows.find(r=>r.id===prior):match(m);
     return found||prior||check?.possibleDuplicate?[{m,found,prior}]:[]
    });
    const fingerprint=JSON.stringify(similar.map(({m,found,prior})=>[m.name,m.passport,prior||found?.ref]));
    if(similar.length&&(!ok||fingerprint!==duplicateWarning)){
     duplicateWarning=fingerprint;
     openVS('Vérifier le voyageur','<h2>Un dossier similaire existe</h2><p class="vsNote">Vérifiez si une autre demande est nécessaire.</p>'+
       similar.map(({m,found})=>'<p class="vsNote">'+esc(m.name)+' '+mask6(m)+(found?' · '+esc(found.ref)+' '+btn('inspect','Consulter le dossier','vsTextAction',esc(found.ref)):'')+'</p>').join('')+
       btn('confirmed','Créer une autre demande','btn primary')+btn('done','Revoir la demande','btn vsDone'));
     return
    }
    const key={group:crypto.randomUUID(),persons:members.map(()=>crypto.randomUUID())};
    const prepared=await prepareApplication(programme,members,date,key);
    if(!currentScreen())return;
    checkout=prepared;
   }
   if(!confirmed)confirmed=await confirmApplication(checkout);
   await (live.can.ledger?refreshWorkspace('cases','people','agency','notices','finance'):refreshWorkspace('cases','people','agency','notices'));
   const done=confirmed.map(receipt=>rows.find(r=>r.id===receipt.applicationId));
   if(done.some((r,i)=>!r||confirmed[i].reference&&confirmed[i].reference!==r.ref))throw bookingError('INVALID_RECEIPT');
   drafts.delete(id36);
   if(!currentScreen()){redrawWorkspace();toast('Demande reçue');return}
   active=null;closeDrawer(false);finishVisa(done)
  }catch(e){
   if(!confirmed&&checkout?.rejected)checkout=null;
   if(!checkout&&currentScreen()&&e?.code==='TRAVELLER_CHANGED'){
    const changed=await changedMember().catch(()=>-1);
    if(!currentScreen())return;
    const index=changed>=0?changed:members.findIndex(p=>p.id&&safeFiles(p).some(f=>f.source));
    if(index>=0)return reviewProfile(index);
    if(person().id)return reviewProfile(current)
   }
   if(!checkout&&currentScreen()&&e?.code==='INSUFFICIENT_FUNDS'){
    if(Number.isFinite(e.balance))account=e.balance;
    else await refreshWorkspace('agency').catch(()=>{});
    if(!currentScreen())return;
    callBalance6();
    return
   }
   if(!checkout&&e?.code==='VISA_TYPE_INVALID')e=bookingError('CATALOGUE_CHANGED');
   if(currentScreen())receiptError(e,!!checkout);else toast(purchaseFeedback(e),'error');
  }finally{
   freezed=false;
   if(currentScreen()){
    const button=q('.vsSend',shell);
    if(button)button.outerHTML=primaryAction();
   }
  }
 }
 async function savedLists(action='list',params={}){
  const result=await jsonPost('/api/agency/saved-groups',{action,...params});
  if(active!==api)return;
  lists=result.groups.map(g=>({...g,members:g.profiles.map(id=>profile(id)||{name:'—'})}));
  groupLists()
 }
 function fromProfile(entry){
   return {...vacant({...entry,nationality:nationalityName(entry.nationality)}),source:entry};
 }
 async function hydrate(entry){
  if(!entry)return;
  const {source}=await jsonPost('/api/agency/travellers',{action:'select',id:entry.id});
  if(!source)throw bookingError('NOT_FOUND');
  return fromProfile(source)
 }
 async function chooseProfile(entry,button){
  const before=person();
  if(!entry){toast(copy6('Choisissez à nouveau le voyageur.','Select the traveller again.','اختر المسافر من جديد.'),'info');lookup();return}
  const profile=await hydrate(entry);
  if(active===api&&person()===before&&button.isConnected&&profile)usePerson(profile)
 }
 function reuseFile(i){
  const source=vault(i);
  return {slot:i,owner:person().id,source,vault:true,name:source.name,bytes:source.size}
 }
 function hydrateMember(index){
   const previous=members[index];
   hydrate(previous).then(entry=>{
    if(!entry||members[index]!==previous)return;
    if(editing?.person===previous||pendingIdentity.has(previous)){previous.source=entry.source;return}
    members[index]={...entry,files:previous.files,shelf:previous.shelf,note:previous.note};
    if(active===api&&!freezed)draw(false,'member')
   }).catch(e=>{if(active===api)reportFailure(e)})
 }

 async function reloadOffer(){
  if(checkout||pick<0)return;
  const seq=++cycle,previous=sel();
  freezed=true;
  try{
   const fresh=await operation('catalogue');
   if(seq!==cycle||active!==api||!shell.isConnected)return;
   const updated=fresh.offers.find(o=>o.id===previous.id&&o.countryId===previous.countryId);
   const draft=rebaseDraft(previous,updated,members);
   if(updated.country!==country)throw bookingError('OFFER_UNAVAILABLE');
   const next=makeCatalogue([updated])[country][0];
   const position=catalog3[country].findIndex(o=>o.id===previous.id);
   if(position<0)throw bookingError('OFFER_UNAVAILABLE');
   draft.forEach((p,i)=>Object.assign(members[i],p));
   offers[pick]=catalog3[country][position]=next;
   live.offers=live.offers.map(o=>o.id===previous.id?updated:o);
   const flat=flatCatalog3.find(o=>o.id===previous.id);
   if(flat)Object.assign(flat,next);
   if(programmes[country]===previous.name){programmes[country]=next.name;tariff[country]=next.price}
   window.lastPrograms3[country]=next.name;
   closeDrawer(false);draw(true);
   toast('Brouillon conservé. Vérifiez le nouveau tarif et les pièces avant de confirmer.');
  }catch(e){if(seq===cycle&&active===api)reportFailure(e)}
  finally{freezed=false}
 }
 function choose(i){
  if(lastPick!==-1&&lastPick!==i){
   const drafts=members.map(p=>moveDraftFiles(p,offers[lastPick],offers[i]));
   members.forEach((p,j)=>Object.assign(p,drafts[j]))
  }
  pick=lastPick=i;window.lastPrograms3[country]=sel().name;draw(true);
  agencyJourney.signal('visa',sel());
  agencyJourney.price(q('.vsMoney>div:last-child dd',shell),sel())
 }
 async function click(b){
  if(freezed||!b||b.disabled)return;
  if(undo34)hideAlert34();
  const a=b.dataset.vs,v=b.dataset.i,i=Number(v),p=person();
  let f,xx,g,k;
  if(checkout&&!['done','retry','send','pause'].includes(a))return receiptError({},true);
  switch(a){
   case 'home':case 'switchCountry':{
    // Carry the trip and identity only. Programme-specific files, notes and cost stay with the original draft.
    const travellers=members.map(({id,name,nationality,passport,dob,expiry})=>({id,name,nationality,passport,dob,expiry}));
    const opts={travellers32:members.length,group:group(),identity34:travellers,departure34:date};
    if(members[0].id&&profile(members[0].id))opts.personId=members[0].id;
    choose3(opts);break
   }
   case 'bank6':if(live.can.fund)openBank3();break;
   case 'wallet':{
    const short=total()-account;
    if(short>0&&live.can.fund)openRecharge3(short);
    else refresh(-1);
    break
   }
   case 'edit':pick=-1;draw(true);break;
   case 'clear':search=category=order='';draw();focusStep('#vsSearch');break;
   case 'compare':compare();break;
   case 'conditions':conditions(i);break;
   case 'program':closeDrawer(false);choose(i);break;
   case 'swap':if(swapPerson)usePerson(swapPerson,true);swapPerson=null;break;
   case 'person':await chooseProfile(profile(v),b);break;
   case 'choosePerson':await chooseProfile(profile(v),b);break;
   case 'lookup':lookup();break;
   case 'custom':{
    const term=(id('vsFind')?.value||'').trim();
    const pass=!!term&&/^[a-z0-9 ]+$/i.test(term)&&/\d/.test(term);
    editor(vacant({name:!pass?term.slice(0,60):'',passport:pass?term.toUpperCase().replace(/\s/g,'').slice(0,20):'',nationality:prefs3.nationality}));break
   }
   case 'editPerson':editor(p);break;
   case 'editProfile6':{
    if(!p.id||!window.editVisaTraveller6)break;
    trackIdentity();
    await window.editVisaTraveller6(p.id,async()=>{
     if(active!==api||route!=='visa'||person()!==p)return;
     try{await refreshPerson(null)}catch(e){if(active===api)reportFailure(e)}
    });
    break
   }
   case 'confirmPassport':await confirmPassport(b);break;
   case 'refreshPerson':await refreshPerson(b);break;
   case 'expiry':openCalendar(b,{value:b.dataset.day,min:today,max:'2050-12-31',label:'Expiration du passeport',onSelect:d=>{b.dataset.day=d||'';b.innerHTML=(d?when(d):'Choisir une date')+icon('CalendarDays',17);if(b.getAttribute('aria-describedby')==='vsError')clearError();b.setAttribute('aria-describedby','vsValidity');validityHint();trackIdentity()}});break;
   case 'savePerson':{
    const f=readIdentity();
    const invalid=invalidField(f,group());
    if(invalid){
     const [key,text]=invalid;
     if(key==='vsExpiry')id('vsValidity').hidden=true;
     err(text,id(key));return
    }
    if(i&&!p.id&&changedIdentity6(p,f)&&f.note===p.note)f.note='';
    if(i&&(p.id||!changedIdentity6(p,f))){
     f.id=p.id;f.files=p.files;f.shelf=p.shelf;f.dob=p.dob;f.source=p.source
    }
    if(duplicate(f,members.filter((m,j)=>j!==current)))return err('Ce voyageur ou son passeport est déjà dans le groupe.',id('vsPass'));
    if(f.id){
      const source=Number.isSafeInteger(p.source?.version)?p.source:(await hydrate(p))?.source;
      if(active!==api||person()!==p||!b.isConnected)return;
      if(!source||source.id!==f.id||!Number.isSafeInteger(source.version))return reviewProfile(current);
      const canonical=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
      if(canonical(f.name)!==canonical(source.name))return err('Modifiez le nom dans la fiche voyageur.',id('vsName'));
      if(nationalityCode(f.nationality)!==source.nationality)return err('Modifiez la nationalité dans la fiche voyageur.',id('vsNat'));
      if(source.passport&&f.passport!==source.passport)return err('Modifiez ce passeport dans la fiche voyageur.',id('vsPass'));
      if(source.expiry&&f.expiry!==source.expiry)return err('Modifiez la date déjà enregistrée dans la fiche voyageur.',id('vsExpiry'));
      f.source=source;
      if(f.passport!==source.passport||f.expiry!==source.expiry){
        if(safeFiles(p).some(file=>file.source))return err('Retirez les pièces reprises du coffre avant de modifier cette identité.');
        trackIdentity();
        return askCompletion(p,f,source)
      }
    }
    usePerson(f);break
   }
   case 'date':openCalendar(b,{label:'Date de départ',value:date,min:today,max:'2040-12-31',onSelect:d=>{
    date=d||'';
    const aside=q('.vsAside',shell),fresh=document.createElement('div');fresh.innerHTML=summary();
    b.innerHTML=q('.vsDate',fresh).innerHTML;
    q('.vsMargin',aside)?.remove();
    if(date)b.insertAdjacentHTML('afterend',margin());
    focusStep('.vsDate')
   }});break;
   case 'group':if(live.can.groups&&!group()){members.push(vacant());current=members[0].name?1:0;draw()}break;
   case 'single':{
    if(!group())break;
    const filled=members.filter(m=>containsWork6(m)||pendingIdentity.has(m));
    if(filled.length<2){members=[filled[0]||p];current=0;draw(false,'person');break}
    openVS('Revenir à une demande individuelle','<h2>'+copy6('Quel voyageur garder ?','Which traveller do you want to keep?','أي مسافر تريد الإبقاء عليه؟')+'</h2><p class="vsNote">Les autres voyageurs et leurs fichiers seront retirés de cette demande.</p>'+
     filled.map(m=>btn('solo','<span>'+esc(m.name||pendingIdentity.get(m)?.entry?.name||translate3('Voyageur')+' '+(members.indexOf(m)+1))+'<small>'+identityLine6(m)+'</small></span>'+icon('ChevronRight',17),'vsLine',members.indexOf(m))).join('')+btn('done','Annuler','btn vsDone'));
    break
   }
   case 'solo':if(group()&&members[i]){members=[members[i]];current=0;closeDrawer(false);draw()}break;
   case 'addMember':if(members.length<live.can.maxParty){current=members.length;members.push(vacant());draw()}break;
   case 'dropMember':if(!containsWork6(p)&&!pendingIdentity.has(p)){members.splice(current,1);current=Math.min(current,members.length-1);draw();break}
    openVS('Retirer ce voyageur','<h2>'+esc(p.name)+'</h2><p class="vsNote">Ses pièces seront retirées de cette demande.</p>'+btn('confirmDrop','Retirer ce voyageur','btn primary')+btn('done','Annuler','btn vsDone'));break;
   case 'confirmDrop':closeDrawer(false);if(members.length>2){members.splice(current,1);current=Math.min(current,members.length-1);draw()}break;
   case 'member':if(current!==i){
    const previous=q('.vsCrew [aria-pressed=true]',shell)?.getBoundingClientRect();
    current=i;draw(false,'member');
    const next=q('.vsCrew [aria-pressed=true]',shell);
    if(previous&&next&&window.move34){
     const currentRect=next.getBoundingClientRect();
     if(Math.abs(currentRect.top-previous.top)<12){
      const marker=document.createElement('i');marker.setAttribute('aria-hidden','true');
      marker.style='position:absolute;left:0;bottom:-3px;height:3px;background:var(--ink);width:100%;pointer-events:none;border-radius:2px';
      next.append(marker);
      const anim=move34(marker,[{transform:'translateX('+(previous.left-currentRect.left+(previous.width-currentRect.width)/2)+'px) scaleX('+(previous.width/currentRect.width)+')'},{transform:'none'}],170);
      if(anim){next.classList.add('vsShift34');const end=()=>{marker.remove();next.classList.remove('vsShift34')};anim.onfinish=end;setTimeout(end,230)}
      else marker.remove()
     }
    }
   }break;
   case 'lists':await savedLists();break;
   case 'load':case 'loadConfirmed':{
    const {sources}=await jsonPost('/api/agency/saved-groups',{action:'load',id:lists[i].id});
    if(active!==api||!b.isConnected)return;
    const next=sources.map(x=>members.find(m=>m.id===x.id&&m.passport===x.passport&&m.expiry===x.expiry&&nationalityCode(m.nationality)===x.nationality&&nameKey(m.name)===nameKey(x.name))||fromProfile(x));
    if(a==='load'&&members.some(m=>!next.includes(m)&&(containsWork6(m)||pendingIdentity.has(m)))){
     openVS('Mes groupes','<h2>'+esc(lists[i].label)+'</h2><p class="vsNote">Les fichiers des voyageurs absents de cette liste seront retirés de la demande.</p>'+btn('loadConfirmed','Utiliser cette liste','btn primary',i)+btn('lists','Annuler','btn vsDone'));break
    }
    members=next;current=0;closeDrawer(false);draw(false,'member');agencyJourney.signal('start',sel());break
   }
   case 'rename':id('vsList').value=lists[i].label;id('vsList').dataset.index=String(i);id('vsList').focus();q('[data-vs=saveGroup]',overlay).textContent='Enregistrer le nom';break;
   case 'deleteList':openVS('Mes groupes','<h2>'+esc(lists[i].label)+'</h2><p class="vsNote">Supprimer cette liste enregistrée ? Les voyageurs restent dans votre carnet.</p>'+btn('confirmDeleteList','Supprimer','btn primary',i)+btn('lists','Annuler','btn vsDone'));break;
   case 'confirmDeleteList':await savedLists('remove',{id:lists[i].id,version:lists[i].version});break;
   case 'saveGroup':
    g=id('vsList').value.trim();k=id('vsList').dataset.index;
    if(!g)return err('Donnez un nom à cette liste.',id('vsList'));
    if(k===undefined){
     if(members.some(p=>!p.id||legal(p,true)))return err('Enregistrez chaque voyageur dans votre carnet avant de créer une liste.');
     if(lists.length>=6)return err('Six listes enregistrées. Supprimez-en une pour continuer.');
    }
    const existing=lists[Number(k)];
    await savedLists('save',{group:{id:existing?.id||crypto.randomUUID(),label:g,profiles:existing?.profiles||members.map(x=>x.id),version:existing?.version}});
    toast('Liste enregistrée');break;

   case 'fileHints':{
    const hints=sel().requirements.map(item=>'<div class="vsLine">'+paper(filename(item.label),28)+'<span>'+esc(item.label)+
       '<small translate="no">'+esc(filename(item.label))+'</small>'+(item.notes?'<small>'+esc(item.notes)+'</small>':'')+'</span></div>').join('');
    openVS('Exemples','<h2>'+esc(sel().name)+'</h2><p class="vsNote">Exemples de noms de fichiers</p>'+hints+
     btn('batch',icon('Upload',18)+'Importer depuis cet appareil','btn primary')+btn('done','Retour','btn vsDone'));
    break
   }
   case 'native35':{
    const native=id('vsNative35');native.value='';native.dataset.slot=String(i);native.click();break
   }
   case 'preview35':batchSlot=i;preview(0);break;
   case 'vault35':{
    const entries=fromVault35().map(reuseFile);
    for(const row of entries)p.files[row.slot]=[row];
    if(entries.length){agencyJourney.signal('start',sel());agencyJourney.signal('documents',sel())}
    refresh(-1);undoFiles35(p,entries,'Pièces reprises depuis le coffre');break
   }
   case 'add':staged=[];target=-1;batchSlot=i;showBatch();break;
   case 'file':fileConfig(i);break;


   case 'del':openVS('Retirer ce fichier','<h2>'+esc(ownFiles(batchSlot)[i].name)+'</h2><p class="vsNote">Seule la copie de cette demande sera retirée.</p>'+btn('confirmDel','Retirer ce fichier','btn primary',i)+btn('file','Annuler','btn vsDone',batchSlot));break;
   case 'confirmDel':ownFiles(batchSlot).splice(i,1);fileConfig(batchSlot);refresh(batchSlot);break;
   case 'reuse':if(vault(i)){const old=ownFiles(i);if(old.length>=3)return err('Retirez une pièce pour en réutiliser une autre.');if(!old.some(x=>x.vault&&x.name===vault(i).name))p.files[i]=old.concat(reuseFile(i));agencyJourney.signal('start',sel());agencyJourney.signal('documents',sel())}closeDrawer(false);refresh(i);toast('Pièce reprise depuis le coffre');break;
   case 'share':if(!canShare(i)||!ownFiles(i).length)break;members.forEach(a=>{if(a!==p&&!(a.files[i]||[]).length)a.files[i]=ownFiles(i).map(x=>({...x,shared:true}))});closeDrawer(false);refresh(i);toast('Pièce commune ajoutée aux voyageurs concernés');break;
   case 'zoom':preview(i);break;
   case 'fit':case 'plus':case 'minus':
    f=id('vsScale');xx=a==='fit'?100:Math.min(250,Math.max(50,parseInt(f.textContent)+(a==='plus'?25:-25)));f.textContent=xx+' %';id('vsZoomTarget').style.width=xx+'%';if(q('.vsPaper',overlay))q('.vsPaper',overlay).style.fontSize=xx+'%';break;
   case 'replace':staged=[];target=i;showBatch();break;
   case 'batch':case 'pickFiles':staged=[];target=-1;batchSlot=a==='pickFiles'?i:-1;showBatch();break;

   case 'unstage':staged.splice(i,1);showBatch([],i);break;
   case 'commit':assign();break;
   case 'replaceOne6':assign('one');break;
   case 'replaceAll6':assign('all');break;


   case 'inspect':showCase(v);break;
   case 'pause':agencyJourney.signal('pause',sel());kept36=true;go('home');toast(copy6('Brouillon conservé dans cet onglet jusqu’à son actualisation ou à la déconnexion.','Draft kept in this tab until you refresh or sign out.','يُحفظ الطلب في هذه الصفحة حتى تحديثها أو تسجيل الخروج.'));break;
   case 'send':submit();break;
   case 'confirmed':case 'retry':closeDrawer(false);submit(a==='confirmed');break;
   case 'reloadOffer':await reloadOffer();break;
   case 'done':closeDrawer();break;
  }
 }
 function changes(el){
  if(/^vsCompare[01]$/.test(el.id)){
   const a=+id('vsCompare0').value,b=+id('vsCompare1').value,side=el.id==='vsCompare0';
   compare(a===b&&!side?(a+1)%offers.length:a,a===b&&side?(b+1)%offers.length:b);
   id(el.id).focus();return
  }
  if(el.matches('#vsName,#vsPass,#vsNat,#vsMemo')){
   trackIdentity();
   if(el.getAttribute('aria-describedby')==='vsError')clearError();
   return
  }
  if(el.id==='vsList'&&el.getAttribute('aria-describedby')==='vsError')clearError();
  if(el.id==='vsFind'){const refreshMatches=()=>{id('vsMatches').innerHTML=searchPeople(el.value)};searchPassport(el,refreshMatches);refreshMatches();return}
  if(el.id==='vsImport'){importFiles(el.files,batchSlot);return}
  if(el.id==='vsNative35'&&shell.contains(el)&&!freezed&&!checkout&&!topLayer){
   const files=Array.from(el.files);el.value='';if(!files.length)return;
   staged=[];target=-1;batchSlot=Number(el.dataset.slot);
   importFiles(files,batchSlot,true);return
  }
  if(el.hasAttribute('data-map')){staged[Number(el.dataset.map)].slot=Number(el.value);clearError();return}
  if(el.id==='vsSearch')search=el.value;
  else if(el.id==='vsCategory')category=el.value;
  else if(el.id==='vsSort')order=el.value;
  else return;
  const destination=q('.vsOfferList',shell);
  if(!destination)return;
  destination.innerHTML=offerRows();
  watchPrices();
  if(el.id!=='vsSearch')qa('.vsOffer',destination).forEach(x=>x.classList.add('vsChange34'))
 }
 function drag(e){
  const hot=q('.vsOver34');
  const clear=()=>{hot?.classList.remove('vsOver34');q('.vsDrag35')?.classList.remove('vsDrag35')};
  if(e.type==='dragleave'){
   if(!e.relatedTarget||!hot?.contains(e.relatedTarget))clear();
   return
  }
  if(!e.dataTransfer||!Array.from(e.dataTransfer.types||[]).includes('Files')&&!e.dataTransfer.files.length)return;
  e.preventDefault();
  if(freezed||checkout||pick<0){clear();return}
  const dest=e.target.closest(topLayer?'.vsDrop':'.vsDocuments');
  if(!dest){clear();e.dataTransfer.dropEffect='none';return}
  e.dataTransfer.dropEffect='copy';
  const row=e.target.closest('[data-slot]');
  const marker=row||dest;
  if(hot!==marker)clear();
  if(e.type==='drop'){
   clear();
   const direct=dest.matches('.vsDocuments');
   if(undo34)hideAlert34();
   if(direct){target=-1;staged=[];batchSlot=row?Number(row.dataset.slot):-1}
   importFiles(e.dataTransfer.files,batchSlot,direct)
  }else{
   marker.classList.add('vsOver34');
   if(dest.matches('.vsDocuments'))dest.classList.add('vsDrag35')
  }
 }
 const api={click,changes,drag,balance35:()=>{
   if(pick>=0&&shell.isConnected&&!freezed){
    const aside=q('aside',shell);
    if(aside)aside.outerHTML=summary()
   }
  },
  id36,
  selection:()=>({id36,count:members.length,offer:pick>=0?sel().id:null}),
  draft:()=>{
   if(lastPick<0||freezed)return null;
   const entries=members.reduce((a,p)=>a+safeFiles(p).length,0);
   const names=members.map(p=>p.name).filter(Boolean);
   return {country,draftRef,personId:members[0].id,program:offers[lastPick].name,name:names[0]||'',group:group(),count:members.length,
    id36,entries,names,departure:date,keep:!!(kept36||date||names.length||entries||draftRef||members.some(p=>p.note||pendingIdentity.has(p)))}
  },
  leave(){cycle++;releasePreview6();if(!freezed&&!api.draft()?.keep)drafts.delete(id36)},
  mount(opts={}){
   draftRef=opts.draftRef||draftRef;
   if(opts.travellers32&&!members.some(x=>x.name||safeFiles(x).length)){
    const n=Math.max(1,Math.min(live.can.maxParty,opts.travellers32));
    members=Array.from({length:n},(_,i)=>vacant(opts.identity34?.[i]));current=0;
    if(opts.departure34)date=opts.departure34
   }
   view.innerHTML='';view.appendChild(shell);
   if(opts.personId&&profile(opts.personId)&&!members[0].name)members[0]=vacant(profile(opts.personId));
   members.forEach((m,i)=>{if(m.id&&!m.source&&profile(m.id))hydrateMember(i)});
   if(live.can.groups&&opts.group&&members.length===1){members.push(vacant());current=members[0].name?1:0}

   const i=offers.findIndex(o=>o.name===opts.program);
   if(i>=0)choose(i);
   else if(opts.resume&&lastPick>=0&&pick<0)choose(lastPick);
   else if(offers.length===1&&pick<0)choose(0);
   else draw(true)
  }
 };
 return api
}
window.currentVisaSelection=()=>active?.selection();
window.syncVisaBalance35=()=>{if(route==='visa'&&active)active.balance35()};
window.rememberVisa3=()=>{if(active){active.leave();active=null}};
window.drafts36=()=>Array.from(drafts.values()).reverse().map(s=>s.draft()).filter(d=>d&&(d.keep||d.id36===active?.id36));
window.draft32=p=>drafts36().find(d=>d.country===p);
window.removeLocal36=key=>{
 const memo=drafts.get(key);
 if(!memo||memo===active)return;
 drafts.delete(key);
 return ()=>{if(!drafts.has(key))drafts.set(key,memo)}
};
window.startVisa=country=>{
 if(!catalog3[country])return;
 const opts=window.nextVisa3||{};window.nextVisa3=null;
 let same=null;
 if(opts.resume){
  same=drafts36().find(d=>d.country===country&&(opts.id36?opts.id36===d.id36:opts.draftRef?opts.draftRef===d.draftRef:true));
 }
 const item=same&&drafts.get(same.id36);
 if(active)active.leave();
 active=item||session(country);
 agencyJourney.signal('destination',catalog3[country][0]);
 drafts.delete(active.id36);drafts.set(active.id36,active);active.mount(opts);
 if(item)agencyJourney.signal('resume',catalog3[country].find(o=>o.id===item.selection().offer))
};

window.visaDraft3=()=>drafts36()[0]||null;
document.addEventListener('click',e=>{
 if(!(e.target instanceof Element))return;
 const b=/** @type {HTMLButtonElement} */(e.target.closest('[data-vs]'));
 if(blobs.length&&b&&!['fit','plus','minus'].includes(b.dataset.vs))releasePreview6();
 if(active&&route==='visa'&&b&&!b.disabled&&b.isConnected)active.click(b).catch(e=>reportFailure(e,id('vsError')))
});
document.addEventListener('input',e=>{if(active&&route==='visa'&&e.target instanceof Element&&e.target.matches('input:not([type=file]),textarea'))active.changes(e.target)});
document.addEventListener('change',e=>{if(active&&route==='visa'&&(e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement&&e.target.type==='file'))active.changes(e.target)});
for(const t of ['dragover','drop','dragleave'])document.addEventListener(t,e=>{if(active&&route==='visa')active.drag(e)});
})();

window.extraTranslations3=(window.extraTranslations3||'')+('\n'+[
'Recharger le portefeuille|Top up wallet|شحن المحفظة',
'Réutiliser les pièces|Reuse files|إعادة استخدام الملفات',
'Reprendre les pièces du coffre|Reuse matching files from the vault|استخدام الملفات المطابقة من الخزنة',
'Fichier ajouté à la demande|File added to the application|تمت إضافة الملف إلى الطلب',
'Pièces reprises depuis le coffre|Files added from the vault|تمت إضافة الملفات من الخزنة',
'Déposez vos fichiers ici · PDF, JPG, PNG · 2 Mo par fichier|Drop files here · PDF, JPG, PNG · 2 MB each|أفلت الملفات هنا · PDF، JPG، PNG · 2 ميغا لكل ملف',
'Choisir un fichier|Choose file|اختيار ملف',
'Tarifs pour 2 voyageurs|Prices for 2 travellers|الأسعار لمسافرين اثنين',
...Array.from({length:3},(_,i)=>'Tarifs pour '+(i+3)+' voyageurs|Prices for '+(i+3)+' travellers|الأسعار لـ '+(i+3)+' مسافرين'),
'Retour aux fichiers|Back to files|العودة إلى الملفات',
'Gérer les fichiers|Manage files|إدارة الملفات',
'PDF local. Aucun transfert.|Local PDF. No data transferred.|ملف PDF محلي. لم يتم إرساله.',
'Ouvrir le PDF|Open PDF|فتح ملف PDF',
'Taille initiale|Actual size|الحجم الأصلي',
'Passer au voyageur|Continue to traveller|الانتقال إلى المسافر',
'Continuer avec|Continue with|المتابعة مع',
'Pour tous|Share with group|للجميع',
'Copier aux voyageurs sans pièce dans cette rubrique|Use for travellers missing this document|نسخ للمسافرين الذين تنقصهم هذه الوثيقة',
'prêt|ready|جاهز',
'prêts|ready|جاهزون',
'Changer de voyageur|Switch traveller|تغيير المسافر',
'Retirer ce voyageur|Remove traveller|إزالة المسافر',
'Ses pièces seront retirées de cette demande.|Their documents will be removed from this application.|سيتم حذف وثائقه من هذا الطلب.',
'Retirer ce fichier|Remove file|إزالة الملف',
'Seule la copie de cette demande sera retirée.|Only the copy in this application will be removed.|سيتم حذف النسخة الخاصة بهذا الطلب فقط.',

'Modifier le passeport|Edit passport|تعديل الجواز',
'11 pièces + 1 en option et conditions|11 required, 1 optional and terms|11 وثيقة إلزامية وواحدة اختيارية والشروط',
...Array.from({length:20},(_,k)=>(k?'Ajouter '+(k+1)+' pièces|Add '+(k+1)+' documents|إضافة '+(k+1)+' وثائق':'Ajouter 1 pièce|Add 1 document|إضافة وثيقة واحدة')),
...Array.from({length:5},(_,k)=>'Passer au voyageur '+(k+1)+'|Continue to traveller '+(k+1)+'|الانتقال إلى المسافر '+(k+1))
].join('\n')+'\n')

window.extraTranslations3+=`
Saisissez 6 à 20 lettres ou chiffres, dont au moins un chiffre.|Enter 6 to 20 letters or digits, with at least one digit.|أدخل من 6 إلى 20 حرفًا أو رقمًا، مع رقم واحد على الأقل.
Les fichiers des voyageurs absents de cette liste seront retirés de la demande.|Files for travellers outside this list will be removed from this application.|ستتم إزالة ملفات المسافرين غير المدرجين في هذه القائمة من الطلب.
Utiliser cette liste|Use this list|استخدام هذه القائمة
Supprimer cette liste enregistrée ? Les voyageurs restent dans votre carnet.|Delete this saved list? The travellers will remain in your contacts.|هل تريد حذف هذه القائمة المحفوظة؟ سيبقى المسافرون في سجلك.
Fichier vide. Choisissez une autre copie.|This file is empty. Choose another copy.|الملف فارغ. اختر نسخة أخرى.
Plus de 2 Mo. Choisissez une copie plus légère.|Over 2 MB. Choose a smaller copy.|يتجاوز الحجم 2 ميغابايت. اختر نسخة أصغر.
Utilisez un PDF, JPG ou PNG.|Choose a PDF, JPG or PNG file.|اختر ملفًا بصيغة PDF أو JPG أو PNG.
Trois fichiers maximum par rubrique. Changez la rubrique ou retirez ce fichier.|Up to three files per section. Pick another section or remove this file.|ثلاثة ملفات كحد أقصى لكل قسم. اختر قسمًا آخر أو أزل هذا الملف.
Glissez ou choisissez un fichier|Drop a file here or select one|اسحب ملفًا أو اختره
Glissez ou choisissez des fichiers|Drop files here or select them|اسحب الملفات أو اخترها
`;

window.extraTranslations3+=`
Aucune marge avant le départ.|No time to spare before departure.|لا يوجد وقت احتياطي قبل المغادرة.
`;

;
