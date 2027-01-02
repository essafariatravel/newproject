/* Raccourcis liés à la tâche en cours. Ne jamais copier l’identité vers une nouvelle demande sans action explicite. */
let pick35=null, inlineThread35=null;
function recent35(){
 const last=rows.find(r=>!['draft','refused','cancelled'].includes(r.status)&&catalog3[r.country]?.some(o=>o.id===r.visaId));
 const p=brief3.country||last?.country,program=brief3.program||last?.program;
 const i=flatCatalog3.findIndex(o=>o.p===p&&o.name===program);
 return i<0?'':action('recent35:'+i,icon('History',18)+'<span>Dernière formule</span><b>'+esc(p)+'</b><i></i><strong>'+esc(program)+'</strong>'+icon('ArrowUpRight',17),'recent35')
}
function allCountries35(){
 dismiss32();selectCountry3({travellers32:size32,group:size32>1})
}
function options35(p,opts={}){
 const list=catalog3[p];if(!list)return;
 if(list.length===1||opts.resume||opts.program||route==='visa')return launch3(p,opts);
 const n=opts.travellers32||1;
 pick35={p,opts};
 const name=opts.personId&&people3.find(o=>o.id===opts.personId)?.name;
 let memo=draft32(p);
 const detail=list.map((o,i)=>{
  const a=o.min||1,b=o.max||a,delay=a===b?(a===1?'1 jour ouvré':a+' jours ouvrés'):a+' à '+b+' jours ouvrés';
  const copy='<span><b>'+esc(o.name)+'</b><small>'+esc(delay)+'</small></span><strong dir="ltr">'+money(n*o.price)+'</strong>'+icon('ArrowRight',18);
  return action('pickOffer35:'+i,copy,'offer35')
 }).join('');
 const pic='<div data-highlight="'+esc(p)+'" class="orig35"><img alt="" src="'+photos[p]+'"><div><b>'+esc(p)+'</b><span>'+esc(name|| (n===1?'1 personne':partyCount35(n)))+'</span></div></div>';
 const top='<div class="bar35"><h2>Choisir une formule</h2>'+ib('close','X','Fermer')+'</div>';
 const resume=memo?B3('resumeBy33:'+p,'Reprendre le brouillon','Bookmark','miniResume35'):'';
 const foot='<div class="ofFoot35">'+B3('reviseCountry35','Autre pays','ArrowLeftRight','miniResume35')+action('compareOffer35','Comparer les formules'+icon('ArrowRight',17),'miniResume35')+'</div>';
 modal3('Nouvelle demande',pic+'<div class="choices35">'+top+resume+detail+foot+'</div>','options35');
 const el=q('.options35');q('.between',el).remove();
 agencyJourney.signal('destination',list[0]);
 qa('.offer35 strong',el).forEach((node,i)=>agencyJourney.price(node,list[i]));
 const first=q('.offer35',el);focus34(first);
 if(keyMode)first.scrollIntoView({block:'nearest'});
 el.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key)||e.isComposing)return;
  e.preventDefault();const all=qa('.offer35',el),i=all.findIndex(item=>item===e.target);
  focus34(all[(i+(e.key==='ArrowDown'?1:-1)+all.length)%all.length],true)
 }
}
function partyCount35(n){return n+' personnes'}
function showReady35(){
 const list=rows.filter(r=>r.status==='ready'&&r.decision&&!r.cancelPending);
 if(!list.length)return renderHome();
 if(list.length===1){
  const r=list[0],doc=dsFiles(r).find(x=>x.slot==='d');
  if(doc)dsPreview35(doc);else showCase(r.ref);return
 }
 drawer('Visas disponibles','<div class="readyList35">'+list.map(r=>'<div>'+opt3('dsOpen:'+r.ref+'_d',r.name,'FileCheck2',translate3(r.country)+' · '+r.ref)+ib('dsDownload:'+r.ref+'_d','Download','Télécharger le visa')+'</div>').join('')+'</div>')
}
function showDrafts35(){showDrafts36()}
function flowAction35(b,a,v,inside){
 const cmds={
  recent35:()=>{let o=flatCatalog3[+v];launch3(o.p,{program:o.name,travellers32:size32,group:size32>1})},
  allCountries35,ready35:showReady35,draftList35:showDrafts35,
  needs35:()=>{const r=getCase(v);if(r&&dsTodo(r))dsRequest(r)},
  pickOffer35:()=>{if(pick35){let {p,opts}=pick35;launch3(p,{...opts,program:catalog3[p][+v].name})}},
  reviseCountry35:()=>selectCountry3(pick35.opts),
  compareOffer35:()=>{if(pick35){let {p,opts}=pick35;launch3(p,opts);if(route==='visa'&&!topLayer)q('[data-vs=compare]',view)?.click()}},
  quickMsg35:()=>thread35(v),receipt35:receiptPanel35
 };
 if(!Object.prototype.hasOwnProperty.call(cmds,a))return false;
 if(inside)closePop(false,true);
 cmds[a]();return true
}
window.afterRequest35=(r,next)=>{
 if(route==='home'){
   const node=q('.strip32');if(node&&urgent32())node.outerHTML=urgent32();else renderHome();
   reveal34(q('.strip32'),3);
 }else if(route==='messages'){room3()}
 else if(route==='notices')drawNotes3();
 if(next)dsRequest(next);
 else if(keyMode)focus34(q('[data-do^="needs35:"],.track32,#writeBody3,#noteSearch3',view));
};
window.extraTranslations3+=
'\nVos destinations|Your destinations|وجهاتك\nToutes les destinations|All destinations|كل الوجهات\nDernière formule|Last option|آخر صيغة\nChoisir une formule|Choose a visa option|اختيار نوع التأشيرة\nComparer les formules|Compare options|مقارنة الأنواع\nReprendre|Resume|متابعة\n';

/* Le fil garde le même brouillon depuis le dossier ou la messagerie. */
function thread35(ref){
 if(waitForSection('messages',()=>thread35(ref)))return;
 const r=getCase(ref);if(!r)return;
 if(route==='messages'){if(!conv3[ref])conv3[ref]=[];openThread3(ref);return}
 const prior={msgId,ma3,msgMode3,pinnedMsg31,matchPos3,lastRoom34};
 if(!conv3[ref])conv3[ref]=[];
 // Snapshot before marking the thread. Only the recipient's matching notice
 // may identify the first unread message. Never guess from the timestamp.
 const unread=new Set(notice3.filter(n=>n.ref===ref&&n.kind==='message'&&!n.read).map(n=>n.id));
 const firstUnread=conv3[ref].findIndex(m=>!m[0]&&m[6]&&unread.has(m[6]));
 markThread3(ref);
 if(route==='notices')drawNotes3();
 drawer('Messages','<div id="room3"></div>','reply35');
 inlineThread35=prior;
 msgId=ref;ma3='';msgMode3='Tous';pinnedMsg31=ref;matchPos3=0;lastRoom34='';
 q('.sheet',overlay).classList.add('reply35');
 room3();
 const start=firstUnread<0?null:qa('#threadflow3 .note3')[firstUnread];
 if(start){
  const label=document.createElement('strong');
  label.className='mini3';label.textContent=translate3('Premier message non lu');
  start.prepend(label);start.tabIndex=-1;
  start.dataset.firstUnread='true';start.focus({preventScroll:true});
  requestAnimationFrame(()=>{if(start.isConnected)start.scrollIntoView({block:'nearest',inline:'nearest'})})
 }else focus34(id('writeBody3'));
}
function restoreRoom35(){
 const saved=inlineThread35;
 inlineThread35=null;
 if(!saved)return;
 ({msgId,ma3,msgMode3,pinnedMsg31,matchPos3,lastRoom34}=saved);
 if(route==='cases'&&chosen&&getCase(chosen)&&q('#record .rec')){
  const prior=document.activeElement;
  const dest=lastFocus?.dataset?.do;
  selectRecord(chosen,false);
  if(lastFocus&&!lastFocus.isConnected&&dest)lastFocus=qa('[data-do]',view).find(x=>x.dataset.do===dest)||q('#record .dsName')
 }
}
let recentReceipt35=null;
function sentSummary35(r){
 const z=recentReceipt35;
 if(!z||r.status!=='sent'||r.cancelPending||!z.refs.includes(r.ref))return '';
 const many=z.refs.length>1;
 return '<div class="recState sent35" role="status"><span class="confirmed35">'+icon('Check',22)+'</span><div class="recBody"><h3>'+(many?z.refs.length+' demandes envoyées':stage.sent.title)+'</h3><p>'+stage.sent.next+'</p>'+
 action('receipt35','<span>Débit</span><span dir="ltr">'+money(z.total)+'</span>'+icon('ChevronRight',15),'seeReceipt35')+'</div>'+B3('again3','Même formule','Plus','nextVisa35')+'</div>'
}
function receiptPanel35(){
 const z=recentReceipt35;if(!z)return;
 drawer('Envoi confirmé','<div class="pay35">'+z.refs.map(k=>'<div class="receiptLine36">'+opt3('case:'+k,getCase(k).name,'UserRound',k+' · '+money(getCase(k).price))+(window.receiptAction36?.(k)||'')+'</div>').join('')+detail('Débit',money(z.total))+detail('Nouveau solde',money(z.balance))+'</div>')
}
window.extraTranslations3+='\nDemande envoyée|Application submitted|أُرسل الطلب\nMême formule|Same option|نفس الصيغة\n';

;
function resumeTop36(){
 if(['cases','visa','home'].includes(route))return '';
 const list=drafts36();if(!list.length)return '';
 const l=list.length===1?translate3('Reprendre le brouillon')+' · '+(list[0].name||translate3(list[0].country)):translate3('Brouillons')+' · '+list.length;
 return action(list.length===1?'resume36:'+list[0].id36:'draftList35',icon('Bookmark',18)+(list.length===1?'':('<b>'+list.length+'</b>')),'ico-btn resumeTop36','title="'+esc(l)+'" aria-label="'+esc(l)+'"')
}
function draftButton36(){
 const n=drafts36().length;
 return n?action('draftList35',icon('Bookmark',18)+'<span>Brouillons</span><b>'+n+'</b>','sbtn draftBtn36'):''
}
function action36(b,a,v,inside){
 if(inside&&['resume36','draftList35'].includes(a))closePop(false,true);
 switch(a){
 case 'restoreView36':return useView36(),true;
 case 'forgetView36':{
  const old=savedView36;savedView36=null;beforeView36=null;
  viewShortcut36();id('forgetView36')?.remove();
  const h=id('saveViewLabel36');if(h)h.textContent='Mémoriser cette vue';
  toast('Vue retirée','info',()=>{savedView36=old;viewShortcut36();if(id('saveViewLabel36'))id('saveViewLabel36').textContent='Remplacer la vue enregistrée'});
  return true
 }
 case 'resume36':return resume36(v),true;
 case 'remove36':return discard36(v,b),true;
 case 'searchFile36':{
  const text=id('glob3').value,ref=v.split('_')[0];
  const d=dsFiles(getCase(ref)).find(x=>String(x.slot)===v.split('_')[1]);if(!d)return true;
  openAttachment(d);
  const header=q('.sheet>.between',overlay);
  const back=document.createElement('button');
  back.type='button';back.className='sbtn';back.innerHTML=icon('ArrowLeft',17)+'Retour aux résultats';
  back.onclick=()=>command3(text);
  header.replaceChild(back,header.firstElementChild);
  q('.sheet',overlay).insertAdjacentHTML('beforeend',action('case:'+ref,'<span>Ouvrir le dossier</span>'+icon('ArrowRight',17),'sbtn openFile36'));
  return true
 }
 case 'filesFor36':{
  dsLib={page:0,status:'all',q:search36};go('docs');return true
 }
 case 'createIn36':options35(v);return true;
 case 'newsStart36':{const o=stories3[Number(v)];if(o)launch3(o[2],{program:catalog3[o[2]][o[3]].name});return true}
 default:return false;
 }
}
function resumeCountry36(country){
 const list=drafts36().filter(d=>d.country===country);
 if(list.length===1)resume36(list[0].id36);
 else if(list.length>1)showDrafts36(country)
}
function resume36(key){
 const d=drafts36().find(x=>x.id36===key);if(!d)return;
 launch3(d.country,{resume:true,id36:d.id36,draftRef:d.draftRef})
}
function draftRow36(d,edit=true){
 const who=d.name||translate3('Voyageur à choisir'),g=d.count>1?' · '+d.count+' '+translate3('voyageurs'):'';
 const t=translate3(d.country)+' · '+translate3(d.program);
 return '<div class="workRow36">'+
 action('resume36:'+d.id36,'<img alt="" src="'+photos[d.country]+'"><span><b dir="auto">'+esc(who+g)+'</b><small>'+esc(t)+'</small><small class="saved36">'+icon('Paperclip',15)+d.entries+(d.departure?'　'+icon('CalendarDays',15)+esc(when(d.departure)):'')+(d.draftRef?' · '+esc(d.draftRef):'')+'</small></span>'+icon('ArrowUpRight',17),'pick draftRow36')+
 (edit&&!(route==='visa'&&visaDraft3()?.id36===d.id36)?ib('remove36:'+d.id36,'Trash2',translate3('Retirer le brouillon')+' · '+who,17):'')+'</div>'
}
function showDrafts36(country=''){
 const list=drafts36().filter(d=>!country||d.country===country);
 drawer('Brouillons','<div class="memo36" data-country="'+esc(country)+'"><p class="mini3">Les brouillons restent disponibles dans cet onglet jusqu’à son actualisation.</p>'+
 (list.map(d=>draftRow36(d)).join('')||'<p class="empty">Aucun brouillon dans cet onglet.</p>')+'</div>');
}
function discard36(key,btn){
 const country=btn.closest('.memo36')?.dataset.country||'';
 const restore=window.removeLocal36(key);
 if(!restore)return;
 const redraw=()=>{
  if(route==='home')renderHome();
  if(route==='cases'){
    q('.deskAct .draftBtn36')?.remove();
    q('.deskAct').insertAdjacentHTML('afterbegin',draftButton36())
  }
  if(route!=='home'&&route!=='cases')head();
  if(topLayer&&q('.memo36',overlay))showDrafts36(country)
 };
 redraw();toast('Brouillon retiré','info',()=>{restore();redraw()})
}
function quickCase36(r,detail=''){
 const k=r.status,act=dsTodo(r)?['reprompt:'+r.ref,'Upload','Compléter le dossier']:r.decision&&(k==='ready'||k==='refused')?['dsDownload:'+r.ref+'_d','Download',k==='ready'?'Télécharger le visa':'Télécharger la décision']:k==='draft'?['dsResume:'+r.ref,'FilePenLine','Reprendre le brouillon']:['quickMsg35:'+r.ref,'MessageCircle','Écrire à ESSAFARIA'];
 const iconTag='<i style="color:'+stage[k].tone+';background:'+stage[k].wash+'">'+icon(stage[k].sign,19)+'</i>';
 const note=[detail||r.ref,translate3(r.country),translate3(dsLabel(r))].join(' · ');
 const row=action('case:'+r.ref,iconTag+'<span><b dir="auto">'+esc(r.name)+'</b><small>'+esc(note)+'</small></span>','pick');
 return '<div class="workRow36">'+row+ib(act[0],act[1],translate3(act[2])+' · '+r.name,18)+'</div>'
}
function follow36(){
 const last=getCase(lastSeen3),unsent=drafts36(),linked=new Set(unsent.map(d=>d.draftRef).filter(Boolean));
 const batch=pred=>rows.filter(pred).map(r=>quickCase36(r)).join('');
 const title=(t,b)=>b?'<h3>'+t+'</h3>'+b:'';
 const unread=notice3.filter(n=>n.kind==='message'&&!n.read).length;
 const priority=batch(dsTodo);
 const drafts=unsent.map(d=>draftRow36(d,false)).join('')+batch(r=>r.status==='draft'&&!linked.has(r.ref));
 const decisions=batch(r=>['ready','approved','refused','cancelled'].includes(r.status));
 const resume=last&&!dsTodo(last)&&!['draft','approved','refused','ready','cancelled'].includes(last.status)?title('Dernier dossier',quickCase36(last)):'';
 drawer('Mon suivi','<section class="timeline36">'+(unread?opt3('unread3','Messages non lus','MailOpen',String(unread)):'')+title('À compléter',priority)+resume+title('Brouillons',drafts)+title('Décisions récentes',decisions)+'</section>');
}
window.extraTranslations3+='\nRetirer le brouillon|Remove draft|إزالة المسودة\nBrouillon retiré|Draft removed|تمت إزالة المسودة\nVoyageur à choisir|Choose a traveller|اختر المسافر\nLes brouillons restent disponibles dans cet onglet jusqu’à son actualisation.|Drafts stay in this tab until you refresh it.|تبقى المسودات في علامة التبويب هذه حتى إعادة تحميلها.\nAucun brouillon dans cet onglet.|No drafts in this tab.|لا توجد مسودات في علامة التبويب.\n';
let search36='';
function results36(term,finds,actions,countries,cases,people,variants){
 const section=(name,html)=>html?'<section class="result36"><h3>'+name+'</h3>'+html+'</section>':'';
 const lines=rows=>rows.map(parts=>opt3(...parts)).join('');
 const renderDrafts=list=>list.map(d=>draftRow36(d,false)).join('');
 search36=id('glob3').value;
 const working=drafts36().filter(d=>route!=='visa'||d.id36!==visaDraft3()?.id36);
 if(!term){
  const last=getCase(lastSeen3);
  const recent=working.length?renderDrafts(working.slice(0,2)):last?quickCase36(last):'';
  return section('Reprendre',recent)+section('Actions',lines(actions))
 }
 const local=working.filter(d=>finds([d.country,translate3(d.country),d.names.join(' '),d.program,translate3(d.program),d.draftRef].join(' ')));
 const list=dsLibList().filter(d=>!d.missing&&finds([d.owner,d.ref,d.name,d.title,translate3(d.title),getCase(d.ref).country,translate3(getCase(d.ref).country)].join(' ')));
 const files=list.slice(0,4).map(d=>{
  const k=d.ref+'_'+d.slot;
  return '<div class="workRow36">'+action('searchFile36:'+k,paper(d.name,34)+'<span><b>'+esc(d.title)+'</b><small dir="auto">'+esc(d.owner+' · '+d.ref+' · '+d.name)+'</small></span>','pick')+ib('dsDownload:'+k,'Download',translate3('Télécharger')+' · '+d.ref+' · '+d.name,17)+'</div>'
 }).join('')+(list.length>4?action('filesFor36','<span>Tous les documents</span>'+icon('ArrowRight',16),'sbtn more36'):'');
 return section('Brouillons',renderDrafts(local))+section('Destinations',lines(countries.map(row=>['createIn36:'+row[0].slice(5),...row.slice(1)])))+section('Dossiers',cases.map(r=>quickCase36(r)).join(''))+
 section('Voyageurs',lines(people))+section('Actions',lines(actions))+section('Formules',lines(variants))+section('Documents',files)
}
window.extraTranslations3+='\nVoyageur, dossier, document ou action|Traveller, case, file or action|مسافر أو ملف أو وثيقة أو إجراء\nRetour aux résultats|Back to results|العودة إلى النتائج\nTous les documents|All documents|كل الوثائق\nFormules|Visa options|صيغ التأشيرة\nActions|Actions|إجراءات\nDemande|Apply|طلب\n';
let savedView36=null,beforeView36=null;
window.clearView36=()=>{savedView36=beforeView36=null};
const snapView36=()=>({filters:{...filters},order:caseOrder,density:prefs3.density});
function rememberView36(){
 savedView36=snapView36();
 beforeView36=null;
}
function memoryPanel36(){
 return '<div class="keep36"><label><input type="checkbox" id="keep36"><span id="saveViewLabel36">'+(savedView36?'Remplacer la vue enregistrée':'Mémoriser cette vue')+'</span></label>'+
 (savedView36?action('forgetView36',icon('Trash2',18),'ico-btn','id="forgetView36" title="Retirer la vue" aria-label="Retirer la vue"'):'')+'</div>'
}
function viewIsSet36(){
 if(!savedView36)return false;
 const {filters:f,order,density}=savedView36;
 return caseOrder===order&&prefs3.density===density&&['status','scope','country','filed','from','to','search'].every(k=>(f[k]||(k==='scope'?'all':''))===(filters[k]||(k==='scope'?'all':'')))
}
function viewShortcut36(){
 const host=id('returnView36');if(!host)return;
 if(!savedView36){host.hidden=true;host.innerHTML='';host.dataset.last='';return}
 const active=viewIsSet36(),f=savedView36.filters;
 const title=[f.scope&&f.scope!=='all'&&dsScopes[f.scope],f.country,f.status!=='all'&&statusOpts[f.status],f.search&&'Recherche',f.from,f.to,savedView36.density==='compact'&&'Compact'].filter(Boolean).map(x=>translate3(x)).join(' · ');
 host.hidden=false;
 const html=action('restoreView36',icon('Star',18)+'<span>Ma vue</span>','sbtn savedFilter36','aria-pressed="'+active+'" aria-label="Ma vue" title="'+esc((active?translate3('Quitter la vue'):translate3('Ma vue'))+(title?' · '+title:''))+'"');
 if(host.dataset.last!==html){host.innerHTML=html;host.dataset.last=html}
}
function useView36(){
 if(!savedView36)return;
 const active=viewIsSet36();
 const next=active?beforeView36||{filters:newState(),density:'standard',order:prefs3.sort||'recent'}:savedView36;
 beforeView36=active?null:snapView36();
 filters={...next.filters};prefs3.density=next.density;caseOrder=next.order;
 chosen='';dsPage=0;updateTable(true);if(keyMode)dsFocus34(q('.savedFilter36'))
}
window.extraTranslations3+='\nMa vue|My view|عرضي\nQuitter la vue|Exit saved view|مغادرة العرض المحفوظ\nVue retirée|Saved view removed|تم حذف العرض المحفوظ\nRetirer la vue|Remove saved view|حذف العرض المحفوظ\nMémoriser cette vue|Save this view|حفظ هذا العرض\nRemplacer la vue enregistrée|Replace saved view|استبدال العرض المحفوظ\nVue enregistrée pour cette session|View saved for this session|تم حفظ العرض لهذه الجلسة\n';

;
