/* Panorama 03.6 · Voyageurs et portefeuille. */
(function(){
'use strict';
const today=live.today, asRef=v=>String(v==null?'':v);
let order36, current,filter,query,personTab,topups,wt,wq,ws,wfrom,wto,page,showPass;
const x=(key,label,cls='sbtn',extra='')=>'<button type="button" class="'+cls+'" data-cx="'+esc(key)+'" '+extra+'>'+label+'</button>';
const mini=(key,name,label)=>x(key,icon(name,19),'ico-btn','aria-label="'+esc(label)+'" title="'+esc(label)+'"');
const empty=text=>'<div class="cxEmpty">'+text+'</div>';
const title=(label,other='')=>'<div class="cxTitle between"><h1>'+label+'</h1>'+other+'</div>';
const tabs=(items,active,key)=>'<div class="cxTabs">'+items.map(([k,l])=>x(key+':'+k,l,'','aria-pressed="'+(active===k)+'"')).join('')+'</div>';
const callout=(header,str,warn=false)=>'<div class="cxNotice'+(warn?' cxWarn':'')+'">'+icon(warn?'Clock3':'Info',20)+'<div><b>'+header+'</b><p>'+str+'</p></div></div>';
const shortdate=iso=>iso?iso.split('-').reverse().join('/'):'';
const namestr=(v,fallback='À renseigner')=>v?esc(v):fallback;
const field=(label,key,val='',attr='')=>'<label class="cxField"><span>'+label+'</span><input class="field" id="cx'+key+'" autocomplete="off" value="'+esc(val)+'" '+attr+'></label>';
const date=(label,key,val,min='1900-01-01',max='2100-12-31')=>'<div class="cxField"><span>'+label+'</span>'+x('date:'+key,'<span>'+(val?shortdate(val):'Choisir')+'</span>'+icon('CalendarDays',17),'field cxDate','id="cx'+key+'" data-val="'+esc(val||'')+'" data-min="'+min+'" data-max="'+max+'" aria-label="'+esc(label)+'"')+'</div>';
const sel=(label,key,pairs,value)=>'<label class="cxField">'+(label?'<span>'+label+'</span>':'')+'<select class="field" id="cx'+key+'">'+pairs.map(([v,s])=>'<option value="'+esc(v)+'" '+(String(value)===String(v)?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>';
const input=key=>/** @type {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement} */(id('cx'+key)).value.trim(), iso=key=>id('cx'+key).dataset.val;
const search=(key,label,v)=>'<label class="cxSearch">'+icon('Search',19)+'<input id="cx'+key+'" type="search" autocomplete="off" value="'+esc(v)+'" placeholder="'+label+'" aria-label="'+label+'"></label>';
const sheet=(name,body)=>drawer(name,'<div class="cxSheet">'+body+'<p class="warn" role="alert" id="cxErr"></p></div>','clients');

// Form drafts are local to this signed-in tab.
const cache34 = new Map();
const profileForms6=new WeakMap();
const draftVersions6=new Map();

let pendingRecharge6=null;
let peopleIndex6, indexedRows6;
// Clearing a form also clears its pending proof.
let pendingFile36=null;
window.pendingClient6=()=>!!pendingFile36||cache34.size>0;
const walletFilters35 = new Map();
function switchWallet35(next,clear=false){
 walletFilters35.set(wt,{order36,wq,wfrom,wto,ws,page});
 wt=next;
 const memory=walletFilters35.get(next);
 if(clear||!memory)resetW();
 else ({order36,wq,wfrom,wto,ws,page}=memory)
}

const normalDigits = s => String(s).replace(/[٠-٩۰-۹]/g, c=>String(c.charCodeAt(0)%16));
/** @template {string} K @param {K} k */
const named = k => /** @type {K extends 'amount'|'file'|'name'|'note'|'search'|'wsearch'?HTMLInputElement:HTMLElement} */(id('cx'+k));
function clearErr34(el){
 const out=named('Err');if(!out)return;
 const old=q('[aria-invalid=true]',q('.cxSheet',overlay));
 if(el&&old&&old!==el)return;
 if(old){old.removeAttribute('aria-invalid');old.removeAttribute('aria-describedby');old.closest('.cxField,.cxFile')?.classList.remove('hasIssue34')}
 out.textContent='';
}
function err(message,k){
 const out=named('Err'),el=k&&named(k);
 if(!out){toast(message,'error');return}
 clearErr34();
 const block=el?.closest('.cxField,.cxFile');
 if(block){
   block.insertAdjacentElement('afterend',out);block.classList.add('hasIssue34');
   el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby',out.id);
   el.focus({preventScroll:true});
   shake34(block)
 }
 out.textContent=message;
 out.scrollIntoView({block:'nearest'});
 if(block&&block.getBoundingClientRect().top<0)block.scrollIntoView({block:'center'})
}
function bindDraft34(k,keys,restart){
 const base=q('.cxSheet',overlay);base.dataset.draft=k;
 const controls=keys.map(named),stored=cache34.get(k);
 const save=()=>cache34.set(k,controls.map(el=>el.classList.contains('cxDate')?el.dataset.val:el.value));
 controls.forEach((el,i)=>{
  if(stored){
   if(el.classList.contains('cxDate')){el.dataset.val=stored[i];q('span',el).textContent=shortdate(stored[i])||'Choisir'}
   else el.value=stored[i];
  }
  el.addEventListener('input',save);el.addEventListener('change',save)
 });
 if(stored){
  const reset=document.createElement('button');
  reset.type='button';reset.className='cxReset34';
  reset.innerHTML=icon('RotateCcw',16)+(k==='recharge'?'Effacer la saisie':'Annuler les modifications');
  reset.onclick=()=>{cache34.delete(k);if(k==='recharge')pendingFile36=null;restart()};;
  (q('.cxSave35',base)||q('.btn.primary',base)).insertAdjacentElement('afterend',reset)
 }
 controls[0].focus({preventScroll:true});
 if(k==='recharge')controls[0].select()
}
function tabFocus34(k,old){
 focusCX(k);
 const el=q('[data-cx="'+k+'"]',view);if(!el||!old||motion34.matches)return;
 const r=el.getBoundingClientRect();if(!r.width||!old.width||Math.abs(r.top-old.top)>20)return;
 const marker=document.createElement('i');marker.setAttribute('aria-hidden','true');
 el.classList.add('cxSlide34');el.appendChild(marker);
 const dx=old.x+old.width/2-r.x-r.width/2;
 const job=move34(marker,[{transform:'translateX('+dx+'px) scaleX('+old.width/r.width+')'},{transform:'none'}],215);
 const done=()=>{marker.remove();el.classList.remove('cxSlide34')};
 if(job)job.onfinish=done;else done()
}
function focusCX(k){
 const el=q('[data-cx="'+k+'"]',view);
 if(el&&keyMode){el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',inline:'nearest'})}
}
const find=id=>people3.find(p=>asRef(p.id)===asRef(id));
function personCases(p){
 if(!p)return [];
 // applyState assigns the same reference list to every linked traveller.
 if(indexedRows6!==rows){
   indexedRows6=rows;
   peopleIndex6=new Map(rows.map(r=>[r.ref,r]));
 }
 return (p.refs||[]).map(ref=>peopleIndex6.get(ref)).filter(Boolean)
}
const getDocs=p=>p.vault||(p.vault=[]);

const latest=p=>getDocs(p).filter((d,i,a)=>d.latest);
function reset(){
 walletFilters35.clear();cache34.clear();draftVersions6.clear();pendingFile36=null;pendingRecharge6=null;current=null;filter='all';personTab='history';query='';showPass=false;
 topups=readTopups(live.finance);
 wt='transactions';order36='new';wq='';ws='all';wfrom='';wto='';page=0
}
reset();

function downloadFile(name,data,type){
 const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),45000)
}
window.syncFinance=()=>{topups=readTopups(live.finance)};
const profileApi='/api/agency/travellers';
const profileData=new WeakMap();
const personalLabel=type=>type.name_fr||type.name;
async function loadProfile(p,full=false){
 if(!p)throw bookingError('NOT_FOUND');
 if(!full&&p.loaded)return p;
 if(!full&&profileData.has(p))return profileData.get(p);
 const request=operation(full?'person':'personSummary',{id:p.id}).then(info=>{
   if(p.version!==info.version)throw bookingError('TRAVELLER_CHANGED');
   p.dob=info.dob;
   p.types=info.types;
   p.vault=info.vault.map(row=>({...row,type:personalLabel(info.types.find(t=>t.id===row.type_id)||{name:row.label}),
     name:row.filename,day:row.issued_at||isoDay(row.created_at),url:linkedAttachment(p.id,{id:row.id,vault:true}).url}));
   p.loaded=true;
   return full?{...p,passport:info.passport||''}:p;
 }).finally(()=>profileData.delete(p));
 if(!full)profileData.set(p,request);
 return request
}
async function changeProfile(p,action,source){
 await operation('activity');
 await jsonPost(profileApi,{action,id:p.id,version:p.version,sourceId:source?.id,sourceVersion:source?.version});
 cache34.delete('person:'+(source?.id||p.id));
 await refreshWorkspace('people','cases');
 closeDrawer(false);
 showPerson3(p.id,source?'vault':'history');
 if(action==='archive')toast('Profil archivé','success',()=>{
   const updated=find(p.id);
   if(updated?.archived)changeProfile(updated,'restore').catch(e=>reportFailure(e))
 });
 else toast(source?'Profils rapprochés':'Profil restauré');
}

window.resetClients3=reset;

const missing=p=>!p.expiry||!p.passport;
const renew=p=>p.expiry&&p.expiry<live.minimumExpiry;
function visaRows(p){
 return personCases(p).filter(r=>r.status==='ready'&&r.decision)
}
const upcoming=p=>visaRows(p).filter(v=>v.validTo>=today&&Date.parse(v.validTo)<=Date.parse(today)+30*864e5).sort((a,b)=>a.validTo.localeCompare(b.validTo));
function myPeople(){
 const needle=refTerm34(normalDigits(query)),tokens=needle.split(/\s+/).filter(Boolean);
 return people3.filter(p=>{
   if(p.merged||!(filter==='archived'?p.archived:!p.archived&&(filter==='all'||filter==='renew'&&renew(p)||filter==='incomplete'&&missing(p)||filter==='visas'&&upcoming(p).length>0)))return false;
   if(!needle||matchedPassport('cxsearch',query,p))return true;
   const name=norm(p.name);
   if(tokens.every(t=>name.includes(t)))return true;
   return norm([name,p.passport,p.nationality,translate3(p.nationality||''),...personCases(p).map(r=>r.ref+' '+r.country+' '+translate3(r.country))].join(' ')).includes(needle)
 })
}
const avatar=p=>'<span class="cxAvatar" aria-hidden="true">'+esc(p.name.split(/\s+/).slice(0,2).map(t=>t.charAt(0).toUpperCase()).join(''))+'</span>';
window.renderPeople=function(){
 showPass=false;
 view.innerHTML='<section class="cx">'+title('Voyageurs',x('add',icon('UserPlus')+'Ajouter un voyageur','sbtn'))+
 '<div class="between cxControls">'+search('search','Nom, passeport, pays ou dossier',query)+tabs([['all','Tous'],['renew','À renouveler'],['incomplete','À compléter'],['visas','Visas à échéance'],['archived','Archives']],filter,'filter')+'</div>'+
 '<div class="cxSplit"><div id="cxList"></div><section id="cxDetail"></section></div></section>';list()
};
function linkPerson(){
 selectedLink('people',current,{tab:personTab==='history'?null:personTab})
}
window.showPerson3=function(pid=current,tab='history'){
 const p=find(pid);if(!p)return;
 current=pid;filter=p.archived?'archived':'all';query='';personTab=tab==='merge'?'history':tab;showPass=false;go('people');linkPerson();if(tab==='merge')merge().catch(e=>reportFailure(e))
};
function list(skipStable=false){
 const previous=current,choices=myPeople();
 if(!choices.includes(find(current))){current=choices.length?choices[0].id:null;personTab=filter==='visas'?'visas':'history';showPass=false}
 const pane=id('cxList'),y=pane.scrollTop;
 pane.innerHTML=choices.map(p=>x('person:'+p.id,avatar(p)+'<div><strong>'+esc(p.name)+'</strong><small class="'+(renew(p)?'warn':'')+'">'+(p.passport?'<bdi dir="ltr">•••• '+esc(p.passport.slice(-4))+'</bdi> · ':'')+(p.archived?'Archivé':filter==='visas'?'Visa au '+shortdate(upcoming(p)[0].validTo):missing(p)?'Passeport à compléter':renew(p)?'À renouveler · '+shortdate(p.expiry):'Passeport au '+shortdate(p.expiry))+'</small></div>'+icon('ChevronRight',17),'cxPerson','aria-pressed="'+(current===p.id)+'"')).join('')||empty('Aucun profil dans cette vue.');
 pane.scrollTop=y;const selected=q('[aria-pressed=true]',pane);
 if(selected){const b=selected.getBoundingClientRect(),a=pane.getBoundingClientRect();if(b.top<a.top||b.bottom>a.bottom)pane.scrollTop+=b.top-a.top}
 if(!skipStable||!current||current!==previous||!id('cxDetail').children.length)person()
}
const candidates=p=>people3.filter(b=>!b.archived&&b.id!==p.id&&!b.merged&&((p.passport&&p.passport.slice(-4)===b.passport?.slice(-4))||norm(b.name)===norm(p.name)));
const eligible=(a,b)=>a&&b&&!a.archived&&!b.archived&&a.id!==b.id&&a.passport&&a.passport===b.passport&&
 norm(a.name)===norm(b.name)&&a.nationality===b.nationality&&!getDocs(b).length&&
 (!a.dob||!b.dob||a.dob===b.dob)&&(!a.expiry||!b.expiry||a.expiry===b.expiry)&&
 (a.dob&&a.dob===b.dob||a.expiry&&a.expiry===b.expiry);
function sameOffer35(p,r){
 return !p.archived&&r.status!=='draft'&&catalog3[r.country]?.some(x=>x.id===r.visaId)
}
function caseLine35(p,r){
 const same=sameOffer35(p,r);
 const canStart=!p.archived&&catalog3[r.country]&&r.status!=='draft';
 const start=canStart?x('repeat:'+r.ref,icon(same?'RotateCcw':'MapPin',16)+(same?'Même formule':'Même pays'),'cxRepeat35','title="'+esc(translate3('Nouvelle demande')+' · '+translate3(r.country)+(same?' · '+translate3(r.program):''))+'"'):!p.archived&&r.status==='draft'?action('dsResume:'+r.ref,icon('FilePenLine',16)+'Reprendre','cxRepeat35'):'';
 return '<div class="cxCase35">'+x('record:'+r.ref,'<div><strong>'+esc(r.country)+'</strong><small>'+esc(r.ref)+' · '+esc(r.program)+'</small></div><span class="cxValue" style="color:'+stage[r.status].tone+'">'+icon(stage[r.status].sign,17)+esc(dsLabel(r))+'</span>'+icon('ChevronRight',17),'cxLine')+start+'</div>'
}
function person(onlyTab=false){
 const p=find(current),holder=id('cxDetail');if(!p){holder.innerHTML='<div class="cxRecover34">'+icon('Search',24)+empty(query?'Aucun voyageur trouvé.':'Sélectionnez un voyageur ou changez de filtre.')+x('clearPeople',icon('RotateCcw',17)+'Effacer les filtres')+'</div>';return}
 const note=p.archived?callout('Profil archivé','Restaurez la fiche pour l’utiliser dans une demande.'):missing(p)?callout('Compléter la fiche','Ajoutez le numéro et la date d’expiration du passeport.',true):renew(p)?callout(p.expiry<today?'Passeport expiré':'Renouvellement à prévoir','Le passeport doit encore être valable sept mois à la date de la demande.',true):'';
 let pass=esc(p.passport||'');showPass=false;
 const history=personCases(p),same=live.me.admin&&!p.archived&&candidates(p).length>0;
 holder.innerHTML='<div class="'+(onlyTab?'cxSwitch34':'cxArrive')+'"><div class="between cxPersonHead"><div><h2>'+esc(p.name)+'</h2><p class="muted">'+namestr(p.nationality)+(p.dob?' · '+shortdate(p.dob):'')+'</p></div><div class="row">'+(p.archived?live.me.admin?x('restore',icon('RotateCcw')+'Restaurer'):'':x('start',icon('Plus')+'Nouvelle demande','btn primary')+(live.me.admin?mini('menu','Ellipsis','Actions du voyageur'):''))+'</div></div>'+
 '<div class="cxIdentity">'+paper('passeport.pdf',47)+'<div><span class="muted">Passeport</span><strong id="cxPassValue" dir="ltr">'+(p.passport?pass:'À compléter')+'</strong></div>'+(p.passport?mini('reveal',showPass?'EyeOff':'Eye',showPass?'Masquer le numéro':'Voir le numéro'):'')+'<div><span class="muted">Expiration</span><strong>'+(p.expiry?when(p.expiry):'À compléter')+'</strong></div>'+(p.archived?'':x('edit',icon('Pencil',17)+'Modifier','tiny'))+'</div>'+note+
 (same?x('compare',icon('Copy',17)+'Comparer les fiches similaires'+icon('ArrowRight',16),'inklink cxCompare'):'')+
 tabs([['history','Dossiers · '+history.length],['vault','Coffre · '+(p.loaded?latest(p).length:'…')],['visas','Visas · '+visaRows(p).length]],personTab,'tab')+
 '<div class="cxTabBody">'+(personTab==='history'?history.map(r=>caseLine35(p,r)).join('')||empty('Aucune demande pour ce voyageur.'):personTab==='vault'?p.loaded?vault(p):empty('Chargement…'):visas(p))+'</div></div>';
 if(!p.loaded)loadProfile(p).then(()=>{
  if(route==='people'&&current===p.id&&find(current)===p&&holder.isConnected&&!showPass){
    const target=q('[data-cx="tab:vault"]',holder);
    if(target)target.textContent=translate3('Coffre')+' · '+latest(p).length;
    if(personTab==='vault')q('.cxTabBody',holder).innerHTML=vault(p);
    if(p.dob){const header=q('.cxPersonHead .muted',holder);if(header)header.textContent=translate3(p.nationality)+' · '+shortdate(p.dob)}
  }
 }).catch(e=>{if(current===p.id&&holder.isConnected){
  if(personTab==='vault')q('.cxTabBody',holder).innerHTML=empty(esc(failureText(e)));
  else reportFailure(e)
 }});
}
function vault(p){
 const docs=getDocs(p);
 return '<div class="cxActions between"><span class="muted">Ces pièces restent dans l’agence jusqu’au dépôt.</span>'+(p.archived||!live.can.vault?'':x('addDoc',missing(p)?icon('Pencil',17)+'Compléter le passeport':icon('Plus',17)+'Ajouter une pièce'))+'</div>'+
 (latest(p).map(d=>{
 const rowsV=docs.filter(u=>u.type_id===d.type_id);
 return '<div class="cxLine">'+paper(d.name,38)+'<div><strong>'+esc(d.type)+'</strong><small>'+esc(d.name)+' · '+(d.day?shortdate(d.day):'')+(rowsV.length>1?' · <span>Version active</span>':'')+'</small></div><span class="cxValue '+(!d.reusable?'warn':'green')+'">'+(!d.reusable?'À actualiser':'Réutilisable')+'</span>'+mini('getDoc:'+d.id,'Download','Télécharger')+(p.archived||!p.types.some(t=>t.id===d.type_id)?'':mini('addDoc:'+d.id,'RefreshCw','Ajouter une version'))+'</div>'+
 (rowsV.length>1?'<details><summary><span>Autres versions</span> ('+(rowsV.length-1)+')</summary>'+rowsV.slice(1).map(z=>x('getDoc:'+z.id,esc(z.name)+' · '+shortdate(z.day)+icon('Download',16),'cxLine')).join('')+'</details>':'')
 }).join('')||empty('Le coffre est vide.'))+
 (personCases(p).some(r=>r.files.length)?'<details><summary>Documents des anciens dossiers</summary>'+personCases(p).map(r=>r.files.map((f,i)=>x('historic:'+r.ref+':'+r.fileMeta[i].id,icon('FileText',16)+esc(f)+' · '+esc(r.ref)+icon('ArrowUpRight',16),'cxLine')).join('')).join('')+'</details>':'')
}
function visas(p){
 return visaRows(p).map(r=>{
 const left=Math.round((Date.parse(r.validTo)-Date.parse(today))/86400000);
 const caption=!r.validTo?'Dates à renseigner':left<0?'Expiré':left===0?'Expire aujourd’hui':left===1?'Expire demain':left<=30?'<span>Expire dans</span> '+left+' <span>jours</span>':'Valide';
 return '<div class="cxLine">'+paper('visa.pdf',38)+'<div><strong>'+esc(r.country)+' · '+esc(r.ref)+'</strong><small>'+(r.validTo?shortdate(r.validFrom)+' – '+shortdate(r.validTo):'')+'</small></div><span class="cxValue '+(left<=30?'warn':'green')+'">'+caption+'</span>'+mini('getVisa:'+r.ref+':'+r.decision.id,'Download','Télécharger le visa')+(!p.archived&&live.can.vault?mini('valid:'+r.ref+':'+r.decision.id,'CalendarDays','Modifier les dates'):'')+'</div>'
 }).join('')||empty('Aucun visa disponible sur ce profil.')
}

window.editVisaTraveller6=async(pid,onSaved)=>{
 const token=currentVisaSelection()?.id36,prior=topLayer;
 const full=await loadProfile(find(pid),true);
 if(!token||route!=='visa'||topLayer!==prior||token!==currentVisaSelection()?.id36)return;
 if(full.archived||full.version!==find(pid)?.version)throw bookingError('TRAVELLER_CHANGED');
 edit(full,false,async()=>{if(token===currentVisaSelection()?.id36)await onSaved()})
};
function edit(p={},prefill=true,after=null,resume=false){
 const k='person:'+(p.id||'');
 const stored=cache34.get(k);
 if(!p.id&&stored&&!resume){
  return sheet('Nouveau voyageur','<h2>Une fiche est en cours</h2><p translate="no">'+esc(stored[0]||'')+'</p><div class="row">'+x('resumePerson','Reprendre la fiche','btn primary')+x('freshPerson','Nouvelle fiche')+'</div><p class="muted">Une nouvelle fiche efface ce brouillon.</p>')
 }
 if(p.id&&stored&&draftVersions6.get(k)!==p.version){
   cache34.delete(k);
   toast('La fiche a changé. Vérifiez les informations à jour.','info')
 }
 if(p.id)draftVersions6.set(k,p.version);

 sheet(p.id?'Modifier la fiche':'Nouveau voyageur','<h2>'+(p.id?esc(p.name):'Identité du voyageur')+'</h2><p class="muted">Recopiez les informations du passeport.</p>'+
  field('Nom complet','name',p.id?p.name:(prefill&&!myPeople().length&&filter==='all'&&!/[0-9٠-٩۰-۹]/.test(query)?query.trim().slice(0,60):''),'maxlength="60" required')+
  '<div class="cxPair34">'+field('Nationalité','nation',nationalityInput(p.nationality||prefs3.nationality),'maxlength="80" required list="cxNations"')+'<datalist id="cxNations">'+live.nationalities.map(n=>'<option value="'+esc(n[prefs3.lang==='ar'?3:prefs3.lang==='en'?2:1])+'"></option>').join('')+'</datalist>'+date('Date de naissance','dob',p.dob,'1900-01-01',today)+'</div>'+
  field('Numéro de passeport','passport',p.passport,'maxlength="24" dir="ltr" autocapitalize="characters" spellcheck="false"')+
  date('Expiration du passeport','expiry',p.expiry)+x('savePerson:'+(p.id||''),'Enregistrer','btn primary')+(!p.id?x('saveBooking',icon('ArrowRight',17)+'Enregistrer et demander un visa','cxSave35'):''));

 bindDraft34(k,['name','nation','dob','passport','expiry'],()=>edit(p,false,after));
 profileForms6.set(named('name'),{id:p.id||'',version:p.version,after});
 if(after)named(!p.passport?'passport':'expiry').focus();
 if(prefill&&!p.id&&named('name').value)named('name').dispatchEvent(new Event('input'))
}
async function savePerson(v,book=false){
 const el=named('name'),form=profileForms6.get(el);
 if(!form||form.id!==v||form.busy)return;
 if(v&&form.version!==find(v)?.version)throw bookingError('TRAVELLER_CHANGED');

 const name=input('name'),passport=normalDigits(input('passport')).toUpperCase().replace(/\s/g,''),nationality=nationalityCode(input('nation')),expiry=iso('expiry'),dob=iso('dob');
 if(!name)return err('Indiquez le nom complet.','name');
 if(!nationality)return err('Choisissez une nationalité.','nation');
 if(passport&&(!/^(?=.*[0-9])[A-Z0-9]{6,20}$/.test(passport)||/^([A-Z0-9])\1+$/.test(passport)))return err('Saisissez 6 à 20 lettres ou chiffres, dont au moins un chiffre.','passport');
 if(dob&&expiry&&dob>=expiry)return err('La date d’expiration doit suivre la naissance.','expiry');
 showPass=false;
 const version=form.version;
 form.busy=true;
 try{
 await operation('activity');
 const reply=await jsonPost(profileApi,{action:v?'update':'create',id:v||undefined,version,name,passport,nationality,expiry,dob});
 await refreshWorkspace('people');
 const p=find(reply.id);
 if(!p)throw bookingError('STALE');


 if(!el.isConnected||el!==named('name'))return;
 cache34.delete('person:'+v);draftVersions6.delete('person:'+v);
 if(form.after){
   closeDrawer(false);toast('Fiche mise à jour');await form.after();return
 }
 if(!v){
  current=p.id;query='';filter='all';personTab='history';showPass=false;
  closeDrawer(false);renderPeople();
  if(book)choose3({personId:p.id});else focusCX('start');
  toast('Fiche créée');return
 }
 closeDrawer(false);const remains=myPeople().includes(p);
 if(!remains){filter='all';query='';renderPeople()}else list();
 focusCX('edit')
 toast('Fiche mise à jour')
 }finally{form.busy=false}
}
async function merge(){
 const target=find(current),others=candidates(target);
 const [p,...list]=await Promise.all([target,...others].map(entry=>loadProfile(entry,true)));
 if(current!==p.id||route!=='people')return;
 sheet('Rapprochement des profils','<h2>Comparer les fiches</h2><p>Fiche à garder</p>'+snapshot(p)+list.map(other=>'<p>Fiche à rapprocher</p>'+snapshot(other)+(eligible(p,other)?x('confirmMerge:'+other.id,'Continuer','btn primary'):callout('Correspondance insuffisante','Vérifiez la nationalité, la naissance et les informations des deux passeports.',true))).join('')+(list.length?'':empty('Aucun profil similaire.')))
}
function snapshot(p){return '<div class="cxSnapshot"><strong>'+esc(p.name)+'</strong><p>'+esc(p.nationality)+' · '+shortdate(p.dob)+'</p><p>'+namestr(p.passport)+' · '+shortdate(p.expiry)+'</p></div>'}
async function combine(b){
 const [a,other]=await Promise.all([find(current),b].map(entry=>loadProfile(entry,true)));
 if(!eligible(a,other))return err('Ces profils ne peuvent pas être fusionnés.');
 await changeProfile(a,'merge',other)
}

function pickFile(){return '<label class="cxFile">'+icon('Upload',18)+'<span>Choisir ou déposer un fichier</span><input id="cxfile" type="file" accept=".jpg,.jpeg,.png,.pdf"></label><p class="sub">PDF, JPG ou PNG · maximum 2 Mo</p>'}
function validFile(f){return f&&/\.(pdf|png|jpe?g)$/i.test(f.name)&&f.size<=2097152&&f.size>0}
async function addDoc(key){
 const p=find(current);
 if(!p||!live.can.vault||p.archived)return;
 const file=key&&getDocs(p).find(d=>d.id===key);
 if(key&&!file)return unavailableLink();
 if(missing(p)){
   const full=await loadProfile(p,true);
   if(route!=='people'||find(current)!==p||personTab!=='vault')return;
   return edit(full,false,async()=>{
     if(route!=='people'||current!==p.id)return;
     const saved=find(p.id);
     if(!saved)return;
     await loadProfile(saved);
     if(current!==p.id||route!=='people'||find(current)!==saved)return;
     person(true);
     if(!missing(saved))await addDoc(key)
   })
 }

  const types=p.types;

  if(!types?.length)return toast('Aucune rubrique disponible.','info');
 sheet('Coffre documentaire','<h2>'+(file?'Nouvelle version':'Ajouter une pièce')+'</h2><p>'+esc(p.name)+'</p>'+sel('Type de pièce','type',types.map(t=>[t.id,personalLabel(t)]),file?.type_id||types[0].id)+date('Émission ou prise de vue','issued',today,'1900-01-01',today)+pickFile()+x('saveDoc:'+p.id+':'+p.version,'Enregistrer dans le coffre','btn primary'))
}
async function saveDoc(){
 const p=find(current),f=id('cxfile').files[0],type=input('type'),day=iso('issued');
 if(!day)return err('Indiquez la date d’émission.','issued');
 if(!validFile(f))return err('Choisissez un PDF, JPG ou PNG de 2 Mo maximum.','file');
 await operation('activity');
 const params=new URLSearchParams({type,issued:day,version:String(p.version)});
 await post(profileApi+'/'+encodeURIComponent(p.id)+'/vault?'+params,f,{'Content-Type':f.type,'x-file-name':encodeURIComponent(f.name)});
 await refreshWorkspace('people');
 await loadProfile(find(p.id));
 closeDrawer(false);person(true);reveal34(q('.cxTabBody .cxLine'));toast('Pièce ajoutée au coffre')

}

const pending=()=>topups.find(t=>t.status==='pending'), statusText={pending:'En attente',credit:'Créditée',reject:'Refusée',cancel:'Annulée'};
function ledger(){
 return live.finance.ledger.map((entry,i)=>{
  const before=Number(entry.before),after=Number(entry.after),amount=Math.round((after-before)*100)/100;
  const ref=entry.ref||entry.topup||entry.reference;
  const r=getCase(entry.ref);
  const type=amount<0?'Débit':entry.ref?'Remboursement':'Recharge';
  const label=r?r.country+' · '+r.name:entry.topup?'Virement bancaire':entry.reference;
  return {id:entry.id,ref,number:entry.reference,date:isoDay(entry.at),before,after,amount,type,label,i}
 })

}
function filtered(){
 const data=wt==='topups'?topups.map((t,i)=>({...t,i,date:t.day,ref:t.id,type:statusText[t.status],label:t.note||'Virement bancaire'})):ledger();
 const raw=normalDigits(wq).trim();
 const needle=refTerm34(raw);
 const match=/^([+-]?)([0-9]+(?:[\s\u066c]+[0-9]{3})*(?:[,.\u066b][0-9]{1,2})?)\s*(?:DA|DZD|د\.?\s*ج\.?)?$/i.exec(raw);
 const exact=match?Number(match[2].replace(/[\s\u066c]+/g,'').replace(/[,\u066b]/,'.')):null;
 const visible=data.filter(d=>{
   if(wfrom&&d.date<wfrom||wto&&d.date>wto||ws!=='all'&&d.type!==ws)return false;
   if(match)return Math.abs(d.amount)===exact&&(!match[1]||(match[1]==='-'?d.amount<0:d.amount>=0));
   if(!needle)return true;
   return norm([d.ref,d.number,d.type,translate3(d.type),d.label,translate3(d.label)].join(' ')).includes(needle)
 });
 if(order36==='old')visible.reverse();
 if(order36==='low'||order36==='high')visible.sort((a,b)=>(a.amount-b.amount)*(order36==='low'?1:-1));
 return visible
}
const resetW=()=>{order36='new';wq=wfrom=wto='';ws='all';page=0};
window.renderWallet=function(){
 if(!live.can.ledger)return go("home");const pend=pending();
 view.innerHTML='<section class="cx cxWallet">'+title('Portefeuille',x('bank',icon('Landmark')+'Coordonnées bancaires'))+
 '<div class="cxBalance between"><div><span>Solde disponible</span><h2>'+money(account)+'</h2></div><div class="row">'+x('capacity',icon('Calculator')+'Capacité de réservation','btn')+(live.can.fund?x('recharge',icon(pend?'Clock3':'Plus')+(pend?'Suivre la recharge':'Recharger'),'btn primary'):'')+'</div></div>'+
 (pend?callout('<span>Recharge</span> · <bdi>'+money(pend.amount)+'</bdi> · <span>En attente</span>','La somme sera créditée après confirmation des fonds.',true):'')+
 '<div class="cxActions between">'+tabs([['transactions','Transactions'],['topups','Recharges']],wt,'wt')+(wt==='transactions'?x('export',icon('Download',18)+'Exporter'+icon('ChevronDown',16)):'')+'</div>'+
 '<div class="cxWF">'+search('wsearch','Référence, voyageur ou montant',wq)+sel('','kind',[['all','Tous les types'],...(wt==='topups'?Object.values(statusText):['Recharge','Débit','Remboursement']).map(k=>[k,k])],ws)+x('wrange',icon('CalendarDays',18)+(wfrom?shortdate(wfrom)+' – '+shortdate(wto):'Période'))+mini('clearW','RotateCcw','Effacer les filtres')+'</div><div id="cxTx"></div>'+'</section>';
 id('cxkind').setAttribute('aria-label','Type d’opération');finance()
};
function transaction35(r){
 const top=wt==='topups'?r:topups.find(t=>t.id===r.ref);
 const shortcut=top?.proof?mini('downloadProof:'+top.key,'Download','Télécharger le justificatif'):getCase(r.ref)?mini('record:'+r.ref,'ArrowUpRight','Voir le dossier'):'';
 const receipt=wt==='transactions'?mini('receipt:'+r.id,'FileDown','Télécharger le reçu PDF · '+r.ref):'';
 return '<div class="cxTx35">'+x(wt==='transactions'?'tx:'+r.id:'proof:'+r.key,'<span>'+shortdate(r.date)+'</span><b>'+esc(r.ref)+'</b><div><b class="'+(r.status==='pending'?'warn':r.status==='credit'?'green':'')+'">'+r.type+'</b><small>'+esc(r.label)+'</small></div><strong class="'+(r.amount>0&&!r.status?'green':'')+'">'+(r.amount>0&&!r.status?'+ ':'')+money(r.amount)+'</strong><span>'+(r.status?esc(r.proof):money(r.after))+'</span>'+(!shortcut?icon('ChevronRight',17):''),'cxGrid')+'<div class="cxTools36">'+receipt+shortcut+'</div></div>'
}
function sort36(label,key,first,last){
 const active=order36===first||order36===last,next=order36===first?last:first;
 return x('sort:'+next,'<span>'+label+'</span>'+icon(!active?'ArrowUpDown':order36===first?'ArrowDown':'ArrowUp',15),'cxSort36','aria-pressed="'+active+'" title="'+esc({old:'Du plus ancien au plus récent',new:'Du plus récent au plus ancien',high:'Du montant le plus élevé au plus faible',low:'Du montant le plus faible au plus élevé'}[next])+'" data-sort="'+key+'"')
}
function finance(){
 const data=filtered(),count=data.length;page=Math.max(0,Math.min(page,Math.ceil(count/7)-1));
 const labels=wt==='transactions'&&count&&(wq||wfrom||ws!=='all')?'<div class="cxScope36" role="status"><span><b>'+count+'</b> <span>'+(count===1?'opération':'opérations')+'</span></span><span><span>Variation nette</span> <b dir="ltr">'+money(data.reduce((sum,r)=>sum+r.amount,0))+'</b></span></div>':'';
 id('cxTx').innerHTML=labels+'<div class="cxGrid cxColumns"><div>'+sort36('Date','date','new','old')+'</div><span>Référence</span><span>'+(wt==='transactions'?'Opération':'État')+'</span><div class="cxEnd36">'+sort36('Montant','amount','high','low')+'</div><span>'+(wt==='transactions'?'Solde après':'Justificatif')+'</span></div>'+
 (data.slice(page*7,page*7+7).map(transaction35).join('')||'<div class="cxRecover34">'+empty('Aucun mouvement ne correspond à ces critères.')+x('clearW','Effacer les filtres')+'</div>')+
 (count>7?'<div class="row cxPager">'+x('prev',icon('ChevronLeft'), 'ico-btn','aria-label="Page précédente" '+(page?'':'disabled'))+'<span>'+(page+1)+' / '+Math.ceil(count/7)+'</span>'+x('next',icon('ChevronRight'),'ico-btn','aria-label="Page suivante" '+((page+1)*7<count?'':'disabled'))+'</div>':'')
}
function bankInfo6(){
 const banks=live.finance.banks;
 return banks.map(bank=>'<div class="cxBank6">'+detail('Titulaire',esc(bank.holderName))+detail('Banque',esc(bank.bankName))+
    '<div class="cxSnapshot"><small>RIB</small><b dir="ltr">'+esc(bank.rib)+'</b></div>'+x('rib',icon('Copy')+'Copier le RIB')+'</div>').join('')||empty('Aucun compte bancaire disponible.')
}
window.openBank3=function(){
 if(waitForSection('finance',()=>openBank3()))return;
 if(!live.can.ledger)return;
 sheet('Coordonnées bancaires','<h2>Virement bancaire</h2>'+bankInfo6()+
   (live.can.fund?x('recharge',pending()?'Suivre la recharge':'Déclarer un virement','btn primary'):''))
};
const getDraft=()=>window.visaDraft3&&window.visaDraft3();
function capacity(){
 if(waitForSection('finance',capacity))return;
 if(!countries3.length)return toast('Aucun programme disponible.','info');const d=getDraft(),dest=d&&catalog3[d.country]?d.country:countries3[0];
 sheet('Capacité de réservation','<h2>'+money(account)+'</h2><p class="muted">Estimation au tarif sélectionné.</p>'+sel('Destination','country',Object.keys(catalog3).map(c=>[c,c]),dest)+'<div id="cxOffers"></div><div id="cxCapacity" aria-live="polite"></div>');offers()
}
window.openCapacity35=capacity;
function offers(){
 const d=draft32(input('country')),items=catalog3[input('country')],idx=d&&d.country===input('country')?items.findIndex(o=>o.name===d.program):0;
 id('cxOffers').innerHTML=sel('Formule','offer',items.map((o,i)=>[i,o.name]),Math.max(0,idx));estimate()
}
function quoteCapacity(){
 const d=draft32(input('country')),o=catalog3[input('country')][+input('offer')],same=d&&d.country===input('country')&&o.name===d.program;
 const n=same?d.count||1:1,p=o.price,short=Math.max(0,n*p-account);
 return {p,n,same,short}
}
function estimate(){
 const {p,n,same,short}=quoteCapacity();
 id('cxCapacity').innerHTML=detail('Tarif par voyageur',money(p))+
 (p?detail('Dossiers finançables',Math.floor(account/p)):'')+
 (same&&draft32(input('country'))?.name?detail('Voyageur',esc(draft32(input('country')).name)):'')+
 (same?detail('Demande en cours',n+' × '+money(p)):'')+
 (short?detail('Montant manquant',money(short)):detail('Solde après envoi',money(account-n*p)))+
 (short?live.can.fund?x('cover',pending()?'Suivre la recharge':'Recharger le portefeuille','btn primary'):callout('Solde insuffisant','Contactez le responsable de votre agence.'):x('book',same?'Reprendre la demande':'Nouvelle demande','btn primary'))
}

window.openRecharge3=function(proposed=0,retryNote=null){
 const visa=route==='visa'?currentVisaSelection():null;
 if(waitForSection('finance',()=>{
   const now=route==='visa'?currentVisaSelection():null;
   if(!visa||visa.id36===now?.id36&&visa.offer===now?.offer&&visa.count===now?.count)openRecharge3(proposed,retryNote)
 }))return;
 if(!live.can.ledger||!live.can.fund)return;
 if(pending())return proof(pending().key);
 if(proofAttempt?.sent){
   return sheet('Vérifier la recharge','<h2>'+money(proofAttempt.request.amount)+'</h2><p>Vérifiez la réception avant de déclarer un autre virement.</p>'+x('deposit','Vérifier la recharge','btn primary'))
 }
 const d=getDraft(), offer=d&&catalog3[d.country]?.find(o=>visa?.offer?o.id===visa.offer:o.name===d.program);
 const short=offer?Math.max(0,offer.price*(d.count||1)-account):0;
 if(proposed>0&&visa?.offer&&retryNote===null&&offer&&!short){
   closeDrawer(false);window.syncVisaBalance35?.();toast('Solde suffisant. Vous pouvez continuer.','info');return
 }
 const suggestion=visa?.offer&&retryNote===null&&offer?short:proposed||short;
 const stored=cache34.get('recharge');
 if(stored||pendingFile36){
   pendingRecharge6=()=>openRecharge3(proposed,retryNote);
   return sheet('Nouvelle recharge','<h2>Un virement est en brouillon</h2>'+
    (stored?.[0]?'<p dir="ltr">'+esc(stored[0])+' DZD</p>':'')+
    (pendingFile36?'<p translate="no">'+esc(pendingFile36.file.name)+'</p>':'')+
    '<div class="row">'+x('resumeRecharge','Reprendre le virement','btn primary')+x('freshRecharge','Nouvelle recharge')+'</div><p class="muted">Une nouvelle recharge efface ce brouillon et son justificatif.</p>')
 }
 rechargeForm6(suggestion,retryNote)
};
function rechargeForm6(suggestion,retryNote){
 if(!live.can.ledger||!live.can.fund)return;
 if(pending())return proof(pending().key);
 sheet('Nouvelle recharge','<h2>Déclarer un virement</h2><p class="muted">La somme sera créditée après confirmation des fonds.</p><details><summary>Coordonnées bancaires</summary>'+bankInfo6()+'</details>'+field('Montant en DZD','amount',String(suggestion||''),'inputmode="numeric" maxlength="14" dir="ltr" required')+(suggestion&&retryNote===null?'<div class="cxMissing"><span>Montant manquant pour la demande</span>'+x('amount:'+suggestion,money(suggestion),'cxFill35')+'</div>':'')+'<div class="cxPresets">'+[10000,20000,50000].map(n=>x('amount:'+n,money(n),'tiny')).join('')+'</div><div id="cxNet" aria-live="polite" aria-atomic="true"></div>'+field('Note facultative','note',retryNote||'','maxlength="90"')+'<strong>Justificatif du virement</strong>'+pickFile()+x('deposit','Envoyer la demande','btn primary'));bindDraft34('recharge',['amount','note'],()=>openRecharge3(suggestion,retryNote));
 if(pendingFile36)showFile34(named('file'),pendingFile36.file,true);
 if(valid(amount())){named('amount').value=money(amount()).split('DZD')[0].trim();named('amount').select()}net()
};
const amount=()=>{
 const digits=normalDigits(input('amount'));
 return /^(?:\d{1,9}|\d{1,3}(?:[\s\u066c]\d{3}){1,2})$/.test(digits)?Number(digits.replace(/[\s\u066c]/g,'')):NaN
};
function net(){let sum=amount();qa('.cxPresets [data-cx]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cx==='amount:'+sum)));
 if(q('.cxFill35'))q('.cxFill35').hidden=sum===Number(id('cxamount').defaultValue);
 id('cxNet').innerHTML=detail('Solde après confirmation',valid(sum)?money(account+sum):'—')}
const valid=n=>Number.isSafeInteger(n)&&n>=1&&n<1000000000;
/** @type {PanoramaTransfer|null} */
let proofAttempt=null;
async function deposit(){
 if(!live.can.ledger||!live.can.fund)return;
 if(pending())return proof(pending().key);
 if(!proofAttempt?.sent){
 const a=amount(),f=id('cxfile').files[0]||pendingFile36?.file;if(!valid(a))return err('Saisissez un montant entier positif, de neuf chiffres maximum.','amount');
 if(!validFile(f))return err('Ajoutez un justificatif valable.','file');
 const note=input('note');
 const previous=proofAttempt?.request;
 if(!previous||previous.file!==f||previous.amount!==a||previous.note!==note)
   proofAttempt={request:{attempt:crypto.randomUUID(),amount:a,note,file:f},sent:false};
 }
 let reference;
 try{reference=await confirmTransfer(proofAttempt)}
 catch(e){
   if(e?.code==='NO_TRANSFER'){openRecharge3();toast('Aucune recharge trouvée. Vérifiez avant de renvoyer.','info');return}
   if(proofAttempt?.sent)openRecharge3();
   throw e
 }
 await refreshWorkspace('finance','agency','notices');
 const i=topups.findIndex(t=>t.id===reference);
 if(i<0)throw bookingError('UNAVAILABLE');
 cache34.delete('recharge');pendingFile36=null;proofAttempt=null;
 reflect35(i);toast('Demande de recharge reçue')

}
function reflect35(i){
 if(route==='wallet'){
  switchWallet35('topups',true);renderWallet();
  if(topups[i]?.status==='credit')pulse34(q('.cxBalance h2'))
 }else if(route==='visa'&&topups[i]?.status==='credit')window.syncVisaBalance35?.();
 proof(topups[i].key)
}
window.showTransactions=(reference='')=>{
 if(!live.can.ledger)return go('home');
 switchWallet35('transactions',true);
 // Resolve the exact operation only inside this member's authorized ledger.
 const entry=reference?ledger().find(row=>row.number===reference):null;
 if(entry)wq=entry.number;
 go('wallet');
 if(entry)tx(entry.id);
 else if(reference)unavailableLink()
};
window.openRecharge33=function(ref=''){
 if(waitForSection('finance',()=>openRecharge33(ref)))return;
 switchWallet35('topups',true);
 const i=topups.findIndex(t=>t.id===ref);
 if(i>=0)page=Math.floor(i/7);
 go('wallet');selectedLink('wallet',null,{tab:'recharges'});
 if(i>=0)proof(topups[i].key);
 else if(ref)unavailableLink()
};
function proof(key){
 const t=topups.find(row=>row.key===key);if(!t)return unavailableLink();
 const posted=t.status==='credit'?ledger().find(row=>row.ref===t.id&&row.amount>0):null;
 const comparison=posted&&posted.amount<t.amount?detail('Montant demandé',money(t.amount)):'';
 sheet('Recharge · '+t.id,'<h2>'+money(posted?posted.amount:t.amount)+'</h2>'+comparison+'<p class="muted">'+when(t.day)+'</p>'+callout(statusText[t.status],t.status==='pending'?'Demande reçue. La confirmation des fonds est en attente.':t.status==='cancel'?'Demande annulée.':t.status==='credit'?'Fonds confirmés et portefeuille crédité.':'Cette demande n’a donné lieu à aucun crédit.',t.status!=='credit')+
 (t.status==='credit'?window.receiptAction36(t.id):'')+(t.note?detail('Note',esc(t.note)):'')+(t.proof?'<div class="cxLine">'+paper(t.proof,35)+'<div><b>Justificatif</b><small>'+esc(t.proof)+'</small></div>'+mini('downloadProof:'+t.key,'Download','Télécharger le justificatif')+'</div>':'')+
 (route==='visa'?x('continueVisa',icon('ArrowLeft',17)+'Retour à la demande','btn primary'):
  t.status==='pending'||!live.can.fund?'':t.status==='reject'&&!pending()&&!cache34.has('recharge')?x('correct:'+t.key,'Corriger la demande','btn primary'):
    x('recharge',pending()?'Suivre la recharge':'Nouvelle recharge','btn primary')))
}

function tx(key){
 const t=ledger().find(row=>row.id===key);if(!t)return unavailableLink();const top=topups.find(v=>v.id===t.ref);
 sheet('Transaction · '+esc(t.ref),'<h2>'+money(t.amount)+'</h2><p>'+t.type+' · '+when(t.date)+'</p>'+detail('Référence',esc(t.number))+detail('Motif',esc(t.label))+detail('Solde avant',money(t.before))+detail('Solde après',money(t.after))+'<div class="cxCopy36">'+x('copyTx:'+t.id,icon('Copy',17)+'Copier la référence','tiny')+'</div>'+x('receipt:'+t.id,icon('FileDown',18)+'Télécharger le reçu PDF','sbtn cxReceipt36')+
 (top?x('proof:'+top.key,'Voir la recharge','btn primary'):getCase(t.ref)?x('record:'+t.ref,'Voir le dossier','btn primary'):''))
}
/* Minimal OOXML writer, STORE-only ZIP. All strings are written as inline text. */
function workbook(table) {
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const ns='http://schemas.openxmlformats.org/',sheet=ns+'spreadsheetml/2006/main',doc=ns+'officeDocument/2006/relationships',rels=target=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+doc+'/'+(target.startsWith('xl/')?'officeDocument':'worksheet')+'" Target="'+target+'"/></Relationships>';
 const data=table.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((t,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" '+(typeof t==='number'?'><v>'+t+'</v>':'t="inlineStr"><is><t>'+esc(t).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')+'</t></is>')+'</c>').join('')+'</row>').join('');
 const parts=[
 ['[Content_Types].xml','<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
 ['_rels/.rels',rels('xl/workbook.xml')],
 ['xl/workbook.xml','<workbook xmlns="'+sheet+'" xmlns:r="'+doc+'"><sheets><sheet name="Opérations" sheetId="1" r:id="rId1"/></sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels',rels('worksheets/sheet1.xml')],
 ['xl/worksheets/sheet1.xml','<worksheet xmlns="'+sheet+'"><cols><col min="1" max="3" width="22" customWidth="1"/><col min="4" max="4" width="44" customWidth="1"/><col min="5" max="8" width="23" customWidth="1"/></cols><sheetData>'+data+'</sheetData><autoFilter ref="A1:H'+table.length+'"/></worksheet>']
 ];
 const b16=n=>[n&255,(n>>>8)&255],b32=n=>b16(n).concat(b16(n>>>16)),enc=s=>new TextEncoder().encode(s);
 const files=[],dir=[];let pos=0;
 for(const [name,content] of parts){
 const payload=enc(xml+content),size=payload.length;let crc=-1;
 for(let c of payload){crc^=c;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const entry=[20,0,0,0,0,0,0,0,...b16(((Number(today.slice(0,4))-1980)<<9)+(Number(today.slice(5,7))<<5)+Number(today.slice(-2))),...b32(~crc),...b32(size),...b32(size),...b16(name.length),0,0];
 const head=new Uint8Array([80,75,3,4,...entry,...enc(name)]);
 files.push(head,payload);dir.push(80,75,1,2,20,0,...entry,0,0,0,0,0,0,0,0,0,0,...b32(pos),...enc(name));pos+=head.length+size;
 }
 return new Blob([...files,new Uint8Array(dir),new Uint8Array([80,75,5,6,0,0,0,0,...b16(parts.length),...b16(parts.length),...b32(dir.length),...b32(pos),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
async function downloadRecord(path,filename,pdf=false){
 if(!live.can.ledger)return;
 return withDeadline(async signal=>{
 const response=await fetch(path,{signal,cache:'no-store',redirect:'error',headers:{'x-panorama-scope':live.scope}});
 if(response.status===401||response.status===409)return endSession();
 if(response.status===429)throw bookingError('RATE_LIMITED');
 if(!response.ok||response.headers.get('content-type')?.includes('json'))throw bookingError('UNAVAILABLE');
 const blob=await response.blob();
 if(!blob.size||pdf&&await blob.slice(0,5).text()!=='%PDF-')throw bookingError('UNAVAILABLE');
 downloadFile(filename,blob)
 });
}
async function receipt36(key){
 const t=ledger().find(row=>row.id===key);if(!t)return unavailableLink();
 await downloadRecord('/api/agency/wallet/receipt?'+new URLSearchParams({id:t.id,lang:prefs3.lang}),'ESSAFARIA-'+t.number+'.pdf',true)
}

window.receiptFromCase=id=>{
 const index=ledger().findIndex(t=>t.id===id);
 if(index<0)return reportFailure(bookingError('NOT_FOUND'));
 void receipt36(id).catch(e=>reportFailure(e));
};
window.receiptAction36=ref=>{
 const txRow=ledger().find(r=>r.ref===ref&&(!getCase(ref)||r.amount<0));
 const accessible=esc('Télécharger le reçu PDF · '+ref);
 return !txRow?'':x('receipt:'+txRow.id,icon('FileDown',18)+'Reçu PDF','sbtn cxReceipt36','title="'+accessible+'" aria-label="'+accessible+'"')
};

async function exportList(type){

 const data=filtered(),all=ledger().filter(d=>(!wfrom||d.date>=wfrom)&&(!wto||d.date<=wto));
 if(!type)return sheet('Exporter','<h2>Résultats filtrés</h2><p class="muted">'+data.length+' · <span>Recherche et filtres actifs</span></p><div class="row">'+x('export:csv',icon('Download',17)+'CSV','sbtn',data.length?'':'disabled')+x('export:xlsx',icon('Download',17)+'Excel','sbtn',data.length?'':'disabled')+'</div><h3>Relevé complet</h3><p class="muted">'+all.length+' · <span>Toutes les opérations de la période</span></p>'+x('export:pdf',icon('Download',18)+(prefs3.lang==='ar'?'Relevé PDF en français':'Télécharger le relevé PDF'),'btn primary',all.length?'':'disabled'));
 if(!(type==='pdf'?all:data).length)return err('Aucune opération à exporter.');
 const table=[['Date','Transaction','Référence','Opération','Motif','Montant (DZD)','Avant (DZD)','Après (DZD)'],...data.map(r=>[r.date,r.number,r.ref,r.type,r.label,r.amount,r.before,r.after])];
 const fn='ESSAFARIA-Transactions.'+type;
 if(type==='csv')csv3(fn,table);
 if(type==='xlsx')downloadFile(fn,workbook(table));
 if(type==='pdf'){
  const from=wfrom||all.at(-1).date,to=wto||today;
  if(Date.parse(to)-Date.parse(from)>=399*864e5)return err('Sélectionnez une période plus courte pour le relevé.');
  await downloadRecord('/api/agency/wallet/statement?'+new URLSearchParams({from,to,lang:prefs3.lang==='ar'?'fr':prefs3.lang}),'ESSAFARIA-Releve-'+from+'-'+to+'.pdf',true);
 }
 closeDrawer(false);toast('Export généré')

}

document.addEventListener('focusout',e=>{
 if(!(e.target instanceof HTMLInputElement)||e.target.id!=='cxamount'||!e.target.isConnected)return;
 const n=amount();if(!valid(n))return;
 e.target.value=new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f/g,' ')
});
function showFile34(el,file,restored=false){
 const container=el.closest('.cxFile'),ready=Boolean(file),label=file?file.name:'Choisir ou déposer un fichier';
 clearErr34(el);
 el.previousElementSibling.textContent=label;
 container.classList.toggle('cxReady34',ready);container.classList.remove('cxOver34');
 q('svg',container).outerHTML=icon(ready?'CircleCheck':'Upload',18);
 if(ready&&!restored)reveal34(container);
 if(named('amount')){
   if(!restored&&ready&&validFile(file)){
     pendingFile36={file};
     cache34.set('recharge',[named('amount').value,named('note').value]);
   }else if(!ready)pendingFile36=null;
   const clean=q('[data-cx=clearProof]',overlay);
   if(clean)clean.remove();
   if(ready)container.insertAdjacentHTML('afterend',x('clearProof',icon('X',15)+'Retirer','tiny cxRemove36'))
 }

}
document.addEventListener('keydown',async e=>{
 if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||q('.evcal')||!(e.target instanceof Element)||topLayer||popup)return;
 if(e.target instanceof HTMLInputElement&&['cxsearch','cxwsearch'].includes(e.target.id)){
  const people=e.target.id==='cxsearch';
  if(e.key==='Escape'&&e.target.value){e.preventDefault();e.target.value='';e.target.dispatchEvent(new Event('input',{bubbles:true}));return}
  const first=q(people?'.cxPerson':'button.cxGrid');
  if(e.key==='ArrowDown'&&first){e.preventDefault();keyMode=true;focus34(first,true);return}
  if(e.key==='Enter'&&e.target.value.trim()){
   if(people){
     e.preventDefault();
     const target=e.target,term=target.value;
     const ready=await window.waitPassport6(target);
     if(!target.isConnected||route!=='people'||document.activeElement!==target||term!==target.value||topLayer||popup)return;
     if(!ready)return toast('Recherche incomplète. Réessayez.','info');
     const choices=qa('.cxPerson');
     if(!choices.length)return;
     keyMode=true;
     if(choices.length===1){choices[0].click();id('cxDetail').scrollTop=0}
     focus34(choices[0],true);return
   }
   if(!first)return;
   e.preventDefault();keyMode=true;
   if(filtered().length===1)first.click();
   else focus34(first,true);
   return
  }
 }
 if(e.key==='/'&&!e.target.matches('input,textarea,select,[contenteditable]')&&['people','wallet'].includes(route)){
  e.preventDefault();const field=named(route==='people'?'search':'wsearch');if(field){field.focus();field.select()}return
 }


 const row=e.target.closest('.cxPerson,.cxTabs button,button.cxGrid');if(!row)return;
 const horiz=row.closest('.cxTabs'),prev=horiz?(document.dir==='rtl'?'ArrowRight':'ArrowLeft'):'ArrowUp',next=horiz?(document.dir==='rtl'?'ArrowLeft':'ArrowRight'):'ArrowDown';
 if(![prev,next].includes(e.key))return;
 const items=row.classList.contains('cxGrid')?qa('button.cxGrid'):qa('button',row.parentElement),i=items.findIndex(el=>el===row),el=items[i+(e.key===prev?-1:1)];
 if(el){e.preventDefault();keyMode=true;el.focus();if(horiz||row.classList.contains('cxPerson'))el.click()}
});
document.addEventListener('dragenter',e=>{if(e.target instanceof HTMLInputElement&&e.target.id==='cxfile')e.target.closest('.cxFile').classList.add('cxOver34')});
for(const k of ['dragleave','drop'])document.addEventListener(k,e=>{if(e.target instanceof HTMLInputElement&&e.target.id==='cxfile')e.target.closest('.cxFile').classList.remove('cxOver34')});
document.addEventListener('input',e=>{
 if(!isFormControl(e.target))return;
 const {id,value}=e.target;
 if(id==='cxsearch'){query=value;searchPassport(e.target,()=>list(true));list(true)}
 if(e.target.closest('.cxSheet')&&id!=='cxfile')clearErr34(e.target)
 if(id==='cxamount')net();
 if(id==='cxwsearch'){wq=value;page=0;finance()}
});
document.addEventListener('change',e=>{
 const f=e.target;
 if(!isFormControl(f))return;
 if(f instanceof HTMLInputElement&&f.id==='cxfile'){
  const file=f.files[0];if(!file&&named('amount')&&pendingFile36)return;
  showFile34(f,file);
  if(f.files.length>1||file&&!validFile(file)){
   f.value='';showFile34(f);err(file?.size>2097152?file.name+' · '+translate3('Ce fichier dépasse 2 Mo. Choisissez une copie plus légère.'):'Sélectionnez un seul PDF, JPG ou PNG non vide de 2 Mo maximum.','file')
  }
 }
 if(f.closest('.cxSheet')&&f.id!=='cxfile')clearErr34(f);
 if(f.id==='cxkind'){ws=f.value;page=0;finance()}
 if(f.id==='cxcountry')offers();
 if(f.id==='cxoffer')estimate();
 if(f.id==='cxcountry'||f.id==='cxoffer')reveal34(named('Capacity'))
});
document.addEventListener('click',async e=>{
 if(!(e.target instanceof Element))return;
 const b=/** @type {HTMLButtonElement} */(e.target.closest('[data-cx]'));if(!b||b.disabled)return;
 const [k,v,z]=b.dataset.cx.split(':'),p=find(current);
 const tabPos=b.closest('.cxTabs')?.querySelector('[aria-pressed=true]')?.getBoundingClientRect();
 if(popup){const same=b===anchor;closePop(false,true);if(same)return}
 if(k==='date'){openCalendar(b,{min:b.dataset.min,max:b.dataset.max,value:b.dataset.val,onSelect:day=>{b.dataset.val=day;q('span',b).textContent=shortdate(day)||'Choisir';b.dispatchEvent(new Event('change',{bubbles:true}));clearErr34();reveal34(q('span',b))}});return}
 if(k==='record'){closeDrawer(false);showCase(v);return}
 const pendingAction=['savePerson','saveBooking','saveDoc','archiveYes','restore','merge','validSave','deposit','export','downloadProof'].includes(k);
 if(pendingAction){b.disabled=true;b.setAttribute('aria-busy','true')}
 try{


 switch(k){
 case 'clearPeople':query='';filter='all';personTab='history';showPass=false;renderPeople();named('search').focus();break;
 case 'person': if(current===v){linkPerson();break}current=v;showPass=false;list();id('cxDetail').scrollTop=0;linkPerson();focusCX('person:'+v);break;
 case 'filter':if(filter===v)break;filter=v;personTab=v==='visas'?'visas':'history';showPass=false;renderPeople();selectedLink('people');tabFocus34('filter:'+v,tabPos);break;
 case 'tab':if(personTab===v)break;personTab=v;person(true);linkPerson();tabFocus34('tab:'+v,tabPos);break;
 case 'reveal':{
   const full=showPass?null:await loadProfile(p,true);
   if(!b.isConnected)return;
   showPass=!showPass;const pass=named('PassValue');
   pass.textContent=showPass?full.passport:p.passport;
   b.innerHTML=icon(showPass?'EyeOff':'Eye',19);
   b.setAttribute('aria-label',b.title=showPass?'Masquer le numéro':'Voir le numéro');reveal34(pass);break
 }
 case 'add':edit();break;
 case 'resumePerson':edit({},false,null,true);break;
 case 'freshPerson':cache34.delete('person:');edit();break;
 case 'edit':{const full=await loadProfile(p,true);if(b.isConnected)edit(full);break}
 case 'start':choose3({personId:p.id});break;
 case 'repeat':{
  const r=personCases(p).find(r=>r.ref===v);
  if(r&&!p.archived&&catalog3[r.country]&&r.status!=='draft')launch3(r.country,{personId:p.id,...(sameOffer35(p,r)?{program:r.program}:{})});
  break
 }
 case 'savePerson':await savePerson(v);break;
 case 'saveBooking':await savePerson('',true);break;
 case 'menu':e.stopImmediatePropagation();pop(b,'cxmenu',x('compare',icon('Copy')+'Comparer les profils','pick')+x('archive',icon('Archive')+'Archiver la fiche','pick'),245);break;
 case 'archive':sheet('Archivage','<h2>'+esc(p.name)+'</h2><p>Le profil restera dans les archives avec ses documents et ses dossiers.</p>'+x('archiveYes','Confirmer l’archivage','btn primary'));break;
 case 'archiveYes':await changeProfile(p,'archive');break;
 case 'restore':await changeProfile(p,'restore');break;
 case 'compare':await merge();break;

 case 'confirmMerge':sheet('Confirmer le rapprochement','<h2>Garder '+esc(p.name)+' ?</h2><p>La fiche '+esc(find(v).name)+' sera regroupée avec celle-ci. Les documents seront réunis, les références des dossiers resteront distinctes.</p>'+x('merge:'+v,'Fusionner les fiches','btn primary')+x('compare','Revenir à la comparaison','tiny'));break;
 case 'merge':await combine(find(v));break;
 case 'addDoc':await addDoc(v);break;
 case 'saveDoc':if(!p||p.id!==v||String(p.version)!==z)throw bookingError('TRAVELLER_CHANGED');await saveDoc();break;
 case 'getDoc':{
   const doc=getDocs(p).find(d=>d.id===v);if(doc)openAttachment(doc,false);else unavailableLink();break
 }
 case 'historic':{
   const doc=getCase(v)?.fileMeta.find(d=>d.id===z);if(doc)openAttachment(doc);else unavailableLink();break
 }
 case 'getVisa':{
   const doc=getCase(v)?.decision;if(doc&&doc.id===z)openAttachment(doc,false);else unavailableLink();break
 }
 case 'valid':{
   const r=getCase(v);
   if(!r?.decision||r.decision.id!==z)return unavailableLink();
   sheet('Validité du visa','<h2>'+esc(r.country)+'</h2><p>'+esc(p.name)+' · '+esc(r.ref)+'</p>'+date('Valable à partir du','from',r.validFrom)+date('Valable jusqu’au','to',r.validTo)+x('validSave:'+v+':'+r.decision.id,'Enregistrer','btn primary'));break}
 case 'validSave':{
   const r=getCase(v);if(!r?.decision||r.decision.id!==z)return unavailableLink();
   if(!iso('from')||!iso('to')||iso('to')<iso('from'))return err('La date de fin doit être égale ou postérieure à la date de début.',!iso('from')?'from':'to');
  await operation('activity');
  await jsonPost(profileApi,{action:'visaDates',profileId:p.id,documentId:r.decision.id,from:iso('from'),until:iso('to'),version:r.decision.validity?.version||0});
  await refreshWorkspace('cases','people');closeDrawer(false);showPerson3(p.id,'visas');toast('Dates enregistrées');break}

 case 'bank':openBank3();break;
 case 'rib':{
   const rib=b.closest('.cxBank6')?.querySelector('.cxSnapshot b')?.textContent;
   if(rib&&live.finance.banks.some(bank=>bank.rib===rib))copyRef(rib);
   else unavailableLink();
   break
 }
 case 'capacity':capacity();break;
 case 'cover':{const quote=quoteCapacity();if(quote.short)openRecharge3(quote.short);else estimate();break}
 case 'book':if(quoteCapacity().same){const d=draft32(input('country'));launch3(d.country,{resume:true,draftRef:d.draftRef});break}launch3(input('country'),{program:catalog3[input('country')][+input('offer')].name});break;
 case 'wt':if(wt===v)break;switchWallet35(v);renderWallet();selectedLink('wallet',null,{tab:v==='topups'?'recharges':null});tabFocus34('wt:'+v,tabPos);reveal34(named('Tx'));break;
 case 'recharge':openRecharge3();break;
 case 'continueVisa':closeDrawer();window.syncVisaBalance35?.();break;
 case 'resumeRecharge':{
   if(!pendingRecharge6)return;
   pendingRecharge6=null;rechargeForm6(0,null);break
 }
 case 'freshRecharge':{
   const restart=pendingRecharge6;
   if(!restart||proofAttempt?.sent)return;
   cache34.delete('recharge');pendingFile36=null;proofAttempt=null;pendingRecharge6=null;restart();break
 }
 case 'correct':{const t=topups.find(row=>row.key===v);if(t?.status==='reject')openRecharge3(t.amount,t.note||'');break}
 case 'amount':named('amount').value=money(Number(v)).split('DZD')[0].trim();named('amount').dispatchEvent(new Event('input',{bubbles:true}));pulse34(q('#cxNet b'));break;
 case 'deposit':await deposit();break;
 case 'proof':proof(v);break;
 case 'clearProof':{
   const el=named('file');el.value='';showFile34(el);if(keyMode)focus34(el,true);break
 }
 case 'downloadProof':{
  const item=topups.find(row=>row.key===v);if(!item?.proof)return unavailableLink();await downloadRecord('/api/topups/'+encodeURIComponent(item.key)+'/proof',item.proof);break
 }

 case 'tx':tx(v);break;
 case 'receipt':{
  if(b.disabled)return;
  b.disabled=true;
  try{await receipt36(v)}catch(e){toast('Le reçu est indisponible. Réessayez.','error')}
  setTimeout(()=>b.disabled=false,470);break
 }
 case 'sort':{
  const key=b.dataset.sort;
  order36=v;page=0;finance();
  if(keyMode)focus34(q('[data-sort="'+key+'"]'),true);
  break
 }
 case 'copyTx':{const entry=ledger().find(row=>row.id===v);if(entry)copyRef(entry.number);else unavailableLink();break}
 case 'wrange':openRangeCalendar(b,{from:wfrom,to:wto,onSelect:(a,d)=>{wfrom=a;wto=d;page=0;renderWallet()}});break;
 case 'clearW':resetW();renderWallet();named('wsearch').focus({preventScroll:true});break;
 case 'prev':case 'next':page+=k==='prev'?-1:1;finance();reveal34(named('Tx'));focusCX(k);break;
 case 'export':await exportList(v);break;
 }
 }catch(error){reportFailure(error,named('Err'))}
 finally{if(pendingAction){b.disabled=false;b.removeAttribute('aria-busy')}}
});
})();
window.extraTranslations3=(window.extraTranslations3||'')+`
Compléter le passeport|Complete passport details|إكمال بيانات جواز السفر
Une fiche est en cours|A profile is in progress|هناك ملف قيد الإعداد
Reprendre la fiche|Resume profile|متابعة الملف
Nouvelle fiche|New profile|ملف جديد
Une nouvelle fiche efface ce brouillon.|A new profile clears this draft.|يؤدي إنشاء ملف جديد إلى حذف هذه المسودة.
La fiche a changé. Vérifiez les informations à jour.|This profile has changed. Check the updated details.|تغيّر الملف. راجع المعلومات المحدثة.
Recherche incomplète. Réessayez.|Search incomplete. Try again.|لم يكتمل البحث. أعد المحاولة.
Un virement est en brouillon|You have a transfer draft|لديك مسودة تحويل
Reprendre le virement|Resume transfer|متابعة التحويل
Une nouvelle recharge efface ce brouillon et son justificatif.|A new top-up clears this draft and its transfer proof.|ستحذف عملية الشحن الجديدة هذه المسودة وإثبات التحويل.
Solde suffisant. Vous pouvez continuer.|You have enough funds. You can continue.|الرصيد كافٍ. يمكنك المتابعة.
Vérifier la recharge|Check top-up|التحقق من الشحن
Vérifiez la réception avant de déclarer un autre virement.|Check receipt before reporting another transfer.|تحقق من الاستلام قبل التصريح بتحويل آخر.
Aucune recharge trouvée. Vérifiez avant de renvoyer.|No top-up found. Check before resubmitting.|لم يتم العثور على أي شحن. تحقق قبل إعادة الإرسال.
Relevé PDF en français|PDF statement in French|كشف PDF بالفرنسية
Ce fichier dépasse 2 Mo. Choisissez une copie plus légère.|This file exceeds 2 MB. Choose a smaller copy.|حجم الملف يتجاوز 2 ميغابايت. اختر نسخة أصغر.
Même formule|Same option|نفس الصيغة
Même pays|Same country|نفس البلد
Reprendre|Resume|متابعة
Enregistrer et demander un visa|Save and apply for a visa|حفظ وطلب تأشيرة
Retour à la demande|Back to application|العودة إلى الطلب
Avant l’ajout au coffre|Before adding a document|قبل إضافة وثيقة
Complétez le passeport. Vous reviendrez ensuite à la pièce choisie.|Add the passport details to continue with this document.|أكمل بيانات جواز السفر للمتابعة إلى الوثيقة المحددة.
Continuer vers la pièce|Continue to document|متابعة إلى الوثيقة
Fiche créée|Profile created|تم إنشاء الملف
Fiche mise à jour|Profile updated|تم تحديث الملف
Versions à utiliser|Versions to keep active|النسخ المعتمدة
Version active|Active version|النسخة المعتمدة
Autres versions|Other versions|نسخ أخرى
La plus récente est présélectionnée. Les autres restent dans le coffre.|The latest is selected by default. Other versions stay in the vault.|تم اختيار أحدث نسخة تلقائيًا. تبقى النسخ الأخرى في الخزنة.
Expire dans|Expires in|ينتهي خلال
jours|days|أيام
Expire aujourd’hui|Expires today|ينتهي اليوم
Expire demain|Expires tomorrow|ينتهي غدًا
Estimation au tarif sélectionné.|Estimate based on the selected rate.|تقدير حسب السعر المحدد.
Demande en cours|Current application|الطلب الحالي
Montant manquant|Amount needed|المبلغ المتبقي
Montant manquant pour la demande|Amount needed for this application|المبلغ المتبقي لهذا الطلب

Résultats filtrés|Filtered results|النتائج المصفاة
Recherche et filtres actifs|Active search and filters|البحث وعوامل التصفية الحالية
Relevé complet|Full statement|كشف كامل
Toutes les opérations de la période|All transactions in this period|جميع المعاملات خلال الفترة
Télécharger le relevé PDF|Download PDF statement|تنزيل كشف PDF
`;
window.extraTranslations3+=`
Choisir ou déposer un fichier|Choose or drop a file|اختر ملفًا أو اسحبه هنا
Ajout annulé|Addition undone|تم إلغاء الإضافة
Effacer la saisie|Clear draft|مسح البيانات المدخلة
Annuler les modifications|Discard changes|إلغاء التعديلات
Corriger la demande|Correct request|تصحيح الطلب
Sélectionnez un seul PDF, JPG ou PNG non vide de 2 Mo maximum.|Choose one non-empty PDF, JPG or PNG up to 2 MB.|اختر ملفًا واحدًا غير فارغ بصيغة PDF أو JPG أو PNG لا يتجاوز 2 ميغابايت.
Sélectionnez un voyageur ou changez de filtre.|Select a traveller or change the filter.|اختر مسافرًا أو غيّر التصفية.
Aucun profil dans cette vue.|No profiles to show.|لا توجد ملفات شخصية للعرض.
Aucun mouvement ne correspond à ces critères.|No matching transactions.|لا توجد معاملات مطابقة.
Saisissez un montant entier positif, de neuf chiffres maximum.|Enter a positive whole amount of up to nine digits.|أدخل مبلغًا صحيحًا موجبًا من تسعة أرقام كحد أقصى.
Le numéro doit contenir entre 6 et 20 lettres ou chiffres.|Enter 6 to 20 letters or digits.|أدخل ما بين 6 و20 حرفًا أو رقمًا.
La date d’expiration doit suivre la naissance.|Expiry must be after date of birth.|يجب أن يكون تاريخ الانتهاء بعد الميلاد.
La date de fin doit être égale ou postérieure à la date de début.|End date must be on or after the start date.|يجب أن يكون تاريخ الانتهاء في تاريخ البدء أو بعده.
Indiquez la date d’émission.|Enter the issue date.|أدخل تاريخ الإصدار.
Restaurez la fiche pour l’utiliser dans une demande.|Restore this profile to use it in an application.|استعد الملف الشخصي لاستخدامه في طلب.
Compléter la fiche|Complete profile|استكمال البيانات
Ajoutez le numéro et la date d’expiration du passeport.|Add passport number and expiry date.|أضف رقم جواز السفر وتاريخ انتهاء صلاحيته.
Le passeport doit encore être valable sept mois à la date de la demande.|Your passport must remain valid for seven months after applying.|يجب أن يبقى جواز السفر صالحًا لمدة سبعة أشهر من تاريخ الطلب.
Renouvellement à prévoir|Renewal due|يلزم التجديد
Passeport expiré|Expired passport|جواز السفر منتهي الصلاحية
Aucune demande pour ce voyageur.|No applications for this traveller.|لا توجد طلبات لهذا المسافر.
Aucun visa disponible sur ce profil.|No visas available for this traveller.|لا توجد تأشيرات متاحة لهذا المسافر.
Le coffre est vide.|This vault is empty.|خزنة الوثائق فارغة.
Pièce ajoutée au coffre|Document saved to vault|تم حفظ الوثيقة في الخزنة
Ajouter une version|Add a version|إضافة نسخة
Actions du voyageur|Traveller actions|خيارات المسافر
Voir le numéro|Show number|إظهار الرقم
Masquer le numéro|Hide number|إخفاء الرقم
Rapprochement des profils|Merge profiles|دمج الملفات الشخصية
Fiche à garder|Profile to keep|الملف المراد الاحتفاظ به
Fiche à rapprocher|Profile to merge|الملف المراد دمجه
Aucun profil similaire.|No similar profiles.|لا توجد ملفات مشابهة.
Vérifiez la nationalité, la naissance et les informations des deux passeports.|Check both passports, date of birth and nationality.|راجع بيانات جوازي السفر وتاريخ الميلاد والجنسية.
Ces profils ne peuvent pas être fusionnés.|These profiles cannot be merged.|لا يمكن دمج هذين الملفين.
Profils rapprochés|Profiles merged|تم دمج الملفين
Le profil restera dans les archives avec ses documents et ses dossiers.|The profile and all associated files will remain in the archive.|سيبقى الملف الشخصي مع وثائقه وطلباته في الأرشيف.
Profil restauré|Profile restored|تمت استعادة الملف الشخصي
Dates enregistrées|Dates saved|تم حفظ التواريخ
Aucune opération à exporter.|No transactions to export.|لا توجد معاملات للتصدير.
Type d’opération|Transaction type|نوع المعاملة
Télécharger le justificatif|Download transfer proof|تحميل إثبات التحويل
Télécharger le reçu PDF|Download PDF receipt|تحميل الإيصال بصيغة PDF
Retirer|Remove|إزالة
Reçu PDF|PDF receipt|إيصال PDF
Reçu PDF généré|PDF receipt ready|تم تجهيز إيصال PDF
Le reçu est indisponible. Réessayez.|Receipt unavailable. Try again.|تعذّر إنشاء الإيصال. أعد المحاولة.
Variation nette|Net change|صافي التغير
opération|transaction|عملية
opérations|transactions|عمليات
Du plus ancien au plus récent|Oldest first|الأقدم أولاً
Du plus récent au plus ancien|Newest first|الأحدث أولاً
Du montant le plus élevé au plus faible|Highest amount first|الأعلى أولاً
Du montant le plus faible au plus élevé|Lowest amount first|الأقل أولاً
Solde avant|Previous balance|الرصيد السابق
Solde après|New balance|الرصيد الجديد
Virement bancaire|Bank transfer|تحويل مصرفي
Demande de recharge reçue|Top-up request received|تم استلام طلب الشحن
Demande reçue. La confirmation des fonds est en attente.|Request received. Awaiting confirmation of funds.|تم استلام الطلب في انتظار تأكيد المبلغ.
La somme sera créditée après confirmation des fonds.|Your balance will be updated once funds are confirmed.|سيتم تحديث الرصيد بعد تأكيد المبلغ.
Fonds confirmés et portefeuille crédité.|Funds confirmed and wallet credited.|تم تأكيد المبلغ وشحن المحفظة.
Cette demande n’a donné lieu à aucun crédit.|No funds were credited for this request.|لم يُضف أي مبلغ إلى الرصيد لهذا الطلب.
Montant demandé|Requested amount|المبلغ المطلوب
Recharge refusée|Top-up declined|رُفض طلب الشحن
Portefeuille crédité|Wallet credited|تم شحن المحفظة
Export généré|Export ready|تم إنشاء التصدير
Voir la recharge|View top-up|عرض عملية الشحن
`;

;
