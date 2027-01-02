/* Decorative document thumbnails. The textual label beside each drawing carries its meaning. */
function paper(fileName, size = 40) {
  const src = String(fileName || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const w = Number.isFinite(+size) && +size > 0 ? +size : 40;
  const white='#fff', graphite='#536b80', slate='#94aabc', navy='#123556', teal='#24756c', coral='#bc5741';
  const p=(d,f='none',s='none',t=1)=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+t+'"/>';
  const pen=(d,s=slate,t=1.45)=>p(d,'none',s,t);
  const rect=(x,y,w,h,r,c,s='none',t=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+t+'"/>';
  const disc=(x,y,r,c,s='none',t=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+t+'"/>';
  const plane=p('M21 0 Q20 -1.3 17 -1.3 H13.5 L8 -8 H5.5 L9.2 -1.3 H4 L1.5 -3.8 H0 L1.3 0 L0 3.8 H1.5 L4 1.3 H9.2 L5.5 8 H8 L13.5 1.3 H17 Q20 1.3 21 0',navy);
  const page=rect(6.5,5.5,28,35,3,'#112f490d')+rect(6.5,3.5,27,35,2.8,'#fefdfb','#91a8b8',1.2);
  let art;
  if(/passe?port|passport/.test(src)){
    art=rect(5,4.5,29,36,4,'#0c2842')+rect(7,4,27,34.5,3,'#c6d4dc')+
      rect(6,3,29,36,3.5,navy)+p('M9 3V39 Q5 38.5 5 35V7 Q5 3.4 9 3','#0b2139')+
      pen('M9.5 4.5V37.5','#51708a',.8)+pen('M16 8H27','#dbe6ec',1.35)+
      '<g stroke="#edf3f7" stroke-width="1.22" fill="none"><circle cx="21.5" cy="19.5" r="7.55"/><ellipse cx="21.5" cy="19.5" rx="3.5" ry="7.55"/><path d="M14 19.5H29M15.5 15Q21.5 18 27.5 15M15.5 24Q21.5 21 27.5 24"/></g>'+
      rect(17,30.4,9,5,.8,'#e0ecf1')+pen('M17 32.9H26',navy,.95)+disc(21.5,32.9,1.55,white,navy,1);
  }else if(/photo|portrait|identite/.test(src)){
    art='<g transform="rotate(-7 20 22)">'+rect(5.5,6.5,27,33,2,'#d8e1e7','#a6b7c5')+'</g>'+
      rect(7.5,4.5,27,34,2,white,'#96acbd',1.2)+rect(10,7,22,28,1.25,'#cedfeb')+
      p('M11 35V32Q11 28.8 16.5 27L18.2 26V22H23.8V26L25.5 27Q31 28.8 31 32V35Z','#6c8fa8')+
      p('M15.1 17.6 Q14.5 11.4 21 11.4 Q27.5 11.4 26.9 17.6 V19 Q26 24.7 21 25.2 Q16 24.7 15.1 19Z','#7396ad')+
      p('M15.2 18.9Q13.3 11.2 19.5 10.7Q24 9.8 25.7 13Q28.1 14 26.7 19Q26 15.5 23.4 15.1Q20 17 16.4 16.1Z','#385671')+
      p('M10 35V32Q10 29 17 26.8L21 31.1L25 26.8Q32 29 32 32V35Z','#365674')+p('M17 26.6L21 29.5L25 26.6L21 33Z','#eff5f8');
  }else if(/casier|record|judiciaire/.test(src)){
    art=page+rect(10,8,9,4,1,'#d8e5eb')+pen('M23 9H29M23 12H29',graphite,1.2)+
      pen('M10.8 17H29M10.8 20.5H26M10.8 24H29M10.8 27.5H19')+
      '<g transform="rotate(-21 27 32)">'+disc(27,32,6.3,'#fff1e8',coral,1.5)+disc(27,32,4.2,'none',coral,.8)+
      rect(19.5,30,15,4,.7,coral)+pen('M23.5 32H30.5',white,1.05)+'</g>';
  }else if(/justificatif|attestation|work|activite|emploi|commerce/.test(src)){
    art=page+rect(10,7,7,7,1.4,'#486c8a')+p('M11.5 12.5V10.3H12.7V12.5ZM14 12.5V8.6H15.3V12.5Z',white)+
      pen('M20.8 9H29',graphite,1.7)+pen('M20.8 12.4H26.5M10.7 19H29M10.7 22.6H29M10.7 26.2H21.5')+
      pen('M17.5 34Q27 24 22.4 32Q20.1 36.5 25.9 31.7Q25.2 34.5 29.5 32','#285e9c',1.4)+pen('M11 34H14.7');
  }else if(/bank|bancaire|releve/.test(src)){
    art=page+p('M10 11L15.5 7.5L21 11Z',teal)+pen('M12 12.7V15M15.5 12.7V15M19 12.7V15M10.5 16.7H20.5',teal,1.45)+
      pen('M24.5 10H29.3M24.5 13.2H29.3',graphite,1.3)+
      rect(9.8,20.6,20.4,3.3,.7,'#dceeea')+pen('M11 26H18M11 29.5H15.5M23 26H29M25 29.5H29')+pen('M21 34H29',teal,1.8);
  }else if(/billet|flight|ticket|vol\b/.test(src)){
    art='<g transform="rotate(-10 20 22)">'+
      p('M5 10H26Q28.5 14.5 31 10H35Q38 10 38 13V31Q38 34 35 34H31Q28.5 29.5 26 34H5Q2 34 2 31V13Q2 10 5 10Z','#fffefa','#8aa3b7',1.2)+
      p('M2 15V13Q2 10 5 10H26Q28.5 14.5 31 10H35Q38 10 38 13V15Z',navy)+
      pen('M28.5 16V17.5M28.5 20V21.5M28.5 24V25.5M28.5 28V29.5','#7990a3',1.05)+
      '<g transform="translate(6.8 22.2) scale(.8)">'+plane+'</g>'+
      pen('M6 30H13M17 30H22',slate,1.3)+pen('M31.6 18H35M31.6 20H35M31.6 25H35M31.6 27H35M31.6 29H35',graphite,.9)+pen('M31.6 22.4H35',navy,1.6)+'</g>';
  }else if(/ancien|previous|visa/.test(src)){
    art=rect(2.6,8.5,34.8,27,3,'#e3eef4','#7896ac',1.12)+
      rect(5,11,30,2,1,'#517389')+rect(6,16,10.5,11.3,1,'#bdd4df')+disc(11.2,20,2.2,graphite)+
      p('M7.3 26.6Q7.3 23 11.2 23Q15 23 15 26.6Z',graphite)+pen('M20 17H33M20 20.5H26M20 24H29M6 31H21',graphite,1.3)+
      '<g transform="rotate(-25 29 28)"><ellipse cx="29" cy="28" rx="8" ry="5.4" fill="#d4ece7" stroke="#267268" stroke-width="1.2"/><g transform="translate(24 28) scale(.47)">'+plane+'</g></g>';
  }else if(/reservation|hebergement|hotel/.test(src)){
    art=page+rect(10,7.5,20,14,2,'#e3eef4')+pen('M13 11V18M13 16H27V18',navy,1.35)+disc(16,13.5,1.45,navy)+
      p('M18.5 16V12H24Q27 12 27 15V16',navy)+pen('M11 26H29M11 29.5H24M11 33H19');
  }else {
    art=page+pen('M11 10H21',navy,2)+pen('M11 16H29M11 20H29M11 24H24M11 28H26M11 32H18');
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" class="ev-paper" width="'+w+'" height="'+(w*11/10)+'" viewBox="0 0 40 44" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">'+art+'</svg>';
}

;
// Four milestones for every destination. A pending request still takes precedence.
function agencyStage(r){
 if(r.status==='embassy')return r.code==='AWAITING_DECISION'?'review':'filed';
 if(r.status==='processing')return r.code==='IN_PROCESS'&&r.confirmedAt?'filed':'review';
 return r.status
}
const stage={
 draft:{level:0,short:'Brouillon',sign:'FilePenLine',title:'Votre demande est en préparation',next:'Le dossier n’a pas encore été envoyé. Aucun débit effectué.',who:'Votre agence',tone:'#495d74',wash:'#f1f5f8'},
 filed:{level:3,short:'Demande déposée',sign:'Landmark',title:'Demande déposée',next:'Nous attendons la décision du service compétent.',who:'Service des visas',tone:'#5446a5',wash:'#eeecfe'},
 approved:{level:4,short:'Approuvé · fichier à venir',sign:'BadgeCheck',title:'Visa approuvé',next:'Le fichier sera disponible ici dès sa réception.',who:'ESSAFARIA',tone:'#10577e',wash:'#e8f4fa'},
 refused:{level:4,short:'Refusé',sign:'CircleX',title:'Demande refusée',next:'Consultez la décision jointe au dossier.',who:'Votre agence',tone:'#a12c36',wash:'#fdeef0'},
 cancelled:{level:4,short:'Annulé',sign:'CircleSlash',title:'Dossier annulé',next:'Consultez l’historique de la demande d’annulation.',who:'Clôturé',tone:'#515769',wash:'#eff1f4'},
 sent:{level:1,short:'Demande reçue',sign:'Send',title:'Demande reçue',next:'ESSAFARIA a reçu votre demande et va vérifier les pièces.',who:'ESSAFARIA',tone:'#455c73',wash:'#eef2f7'},
 review:{level:2,short:'En préparation',sign:'ScanSearch',title:'En préparation',next:'Nous vérifions vos documents et préparons votre demande.',who:'ESSAFARIA',tone:'#155bbb',wash:'#eaf3ff'},
 replace:{level:2,short:'À compléter',sign:'FileWarning',title:'À compléter',next:'Consultez les instructions de notre équipe.',who:'Votre agence',tone:'#a33717',wash:'#fff0e8'},
 ready:{level:4,short:'Visa disponible',sign:'CircleCheck',title:'Visa disponible',next:'Téléchargez le visa pour le remettre au voyageur.',who:'Votre agence',tone:'#06704f',wash:'#e4f6ee'}
};
const tones=k=>'--tone:'+stage[k].tone+';--wash:'+stage[k].wash;
const icoStage=(k,s=19)=>'<span aria-hidden="true" class="stIcon">'+icon(stage[k].sign,s)+'</span>';
const dsTodo=r=>r.status==='replace'&&!r.cancelPending;
const nActive=()=>rows.filter(dsTodo).length;

let chosen='',caseOrder='recent',filesExpanded=true,prevView='home',pinned='',homeScroll=0;
let dsToday=live.today;
const dsPageSize=15;
let casePosition=null;
function rememberCasePosition(){
 const queue=id('caseTable'),record=id('record');
 if(!queue||!record)return;
 casePosition={ref:chosen,page:dsPage,selection:JSON.stringify(filters),sort:caseOrder,preference:prefs3.sort,
   top:queue.scrollTop,detail:record.scrollTop,y:window.scrollY,ids:queue.dataset.ids};
}
function openAgencyCases(view='active'){
 const status=view==='ready'?'ready':'all';
 const scope=view==='todo'||view==='active'&&rows.some(r=>dsScopeMatch(r,'active'))?view:'all';
 if(route!=='cases'){capture33();prevView=route}
 filters=newState();filters.scope=scope;filters.status=status;
 chosen='';casePosition=null;dsPage=0;dsMulti=false;dsSel.clear();dsBatch=false;recentReceipt35=null;
 go('cases')
}
function restartCases(){
 if(route!=='cases')return;
 chosen='';dsPage=0;id('caseTable').scrollTop=0;
 updateTable();
 selectedLink('cases',null)
}

const dsDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const dsEnd=r=>['cancelled','approved','refused','ready'].includes(r.status);
let dsPage=0,dsSel=new Set(),dsMulti=false,dsLib={},dsSession='',dsBatch=false;
// Per-case input survives an accidental dismissal, not a page reload.
// Pending files are tied to immutable request IDs, including after a live
// refresh, a partial upload or changing the order of outstanding requests.
const dsScratch34=new Map();
function dsMemo34(r){
 if(!dsScratch34.has(r.id))dsScratch34.set(r.id,{reason:'',files:new Map()});
 return dsScratch34.get(r.id)
}
function pruneScratch34(){
 const byId=new Map(rows.map(r=>[r.id,r]));
 for(const [key,memo] of dsScratch34){
  const record=byId.get(key);
  if(!record){dsScratch34.delete(key);continue}
  for(const id of memo.files.keys())if(!record.needs.some(n=>n.id===id&&n.available!==false))memo.files.delete(id)
 }
}
function dsFocus34(el){
 if(el?.isConnected && !el.disabled)el.focus({preventScroll:true})
}
function dsMotion34(el,frames,duration=170){
 if(!el?.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 el._transition34?.cancel();
 el._transition34=el.animate(frames,{duration,easing:'cubic-bezier(.19,.74,.2,1)'})
}
function dsPop34(el){
 dsMotion34(el,[{transform:'scale(.88)',opacity:.6},{transform:'scale(1.06)',opacity:1,offset:.64},{transform:'scale(1)',opacity:1}],195)
}
function dsRefresh34(el){
 dsMotion34(el,[{opacity:.5,transform:'translateY(4px)'},{opacity:1,transform:'none'}])
}
function resetDesk(){
 casePosition=null;
 chosen='';caseOrder='recent';filesExpanded=true;prevView='home';pinned='';homeScroll=0;dsMulti=false;dsSel.clear();dsPage=0;dsSession='';dsBatch=false;dsLib={page:0,q:'',status:'all'};
}

function localDate(r){return r.day===dsToday?r.time:r.day===dsDays(dsToday,-1)?'Hier':shortDay(r.day)}
function dsPerson(r){
 if(r.personId)return people3.find(p=>p.id===r.personId)||{};
 if(!r.passport?.trim())return {};
 const found=people3.filter(p=>!p.merged&&norm(p.passport)===norm(r.passport));
 return found.length===1?found[0]:{}
}
const dsScopes={all:'Tous les dossiers',active:'En cours',todo:'À compléter',closed:'Dossiers clos',unread:'Messages non lus',cancel:'Annulations en attente',stale:'Sans activité depuis 7 jours',decision:'Décisions'};
function dsScopeMatch(r,k){
 if(!k||k==='all')return true;
 if(k==='active')return isRunning(r)&&!r.cancelPending;
 if(k==='todo')return dsTodo(r);
 return ({
  closed:dsEnd(r),unread:hasUnread3(r.ref),
  cancel:r.cancelPending,stale:!dsEnd(r)&&r.status!=='draft'&&r.day<=dsDays(dsToday,-7),decision:['approved','refused','ready'].includes(r.status)
 })[k]
}
// Search terms can come in any order.
function dsMatches34(parts,term){
 const key=s=>norm(s).replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace(/\bevt?[ -]?(?=\d)/g,v=>v.startsWith('evt')?'evt':'ev');
 const text=key(parts.join(' '));return key(refTerm34(term)).split(/\s+/).every(word=>text.includes(word))
}
// The standalone ordering tests load this file without the catalogue script.
const dsCountryNames6=name=>typeof destinationAliases6==='function'?destinationAliases6(name):'';
const dsStatus6=(r,status)=>status==='all'||(!r.cancelPending&&r.status===status);
function filterList(f){
 return rows.filter(r=>{
  const d=f.filed?r.filed||r.day:r.day;
  return (!f.search||matchedPassport("caseSearch",f.search,r)||dsMatches34([r.name,r.ref,r.country,translate3(r.country),dsCountryNames6(r.country),r.program,translate3(r.program),r.passport||dsPerson(r).passport,r.vfs],f.search))&&(!f.country||r.country===f.country)&&(!f.from||d>=f.from)&&(!f.to||d<=f.to)&&dsScopeMatch(r,f.scope)
 })
}
function remaining(r){
 if(r.cancelPending)return '<span class="stLabel" style="--tone:#914408">'+icon('Hourglass',19)+'Annulation en attente</span>';
 let s=stage[r.status],steps=dsSteps(r),d=dsStep(r,steps);
 return '<div class="level" style="'+tones(r.status)+'" aria-label="'+s.short+', étape '+d+' sur '+steps.length+'"><span class="stLabel">'+icon(s.sign,19)+s.short+'</span><span class="meter" style="grid-template-columns:repeat('+steps.length+',1fr)">'+steps.map((_,a)=>'<i class="'+(a<d?'done':'')+'"></i>').join('')+'</span></div>'
}
function emptyResults(done=false){
 return '<div class="empty"><h3>'+(done?'Tout est à jour':'Aucun dossier trouvé')+'</h3><p>'+(done?'Aucune pièce à fournir pour le moment.':'Essayez un autre nom ou élargissez la recherche.')+'</p>'+(filters.search?action('clear:caseSearch','Effacer la recherche','sbtn'):action('resetFilters',done?'Voir tous les dossiers':'Effacer les filtres','sbtn'))+'</div>'
}
function homeRows(){
 let f=homeFilters,list=filterList(f).filter(isRunning);
 let sortKey=r=>f.sort==='date'?r.day+r.time:f.sort==='status'?String(stage[r.status].level):f.sort==='who'?stage[r.status].who:r[f.sort];
 list.sort((a,b)=>f.dir*sortKey(a).localeCompare(sortKey(b),'fr'));
 id('count').textContent=list.length;
 function col(k,label){const sorted=k===f.sort;
 return '<th scope="col" aria-sort="'+(!sorted?'none':f.dir>0?'ascending':'descending')+'">'+action('sort:'+k,label+'<span class="'+(sorted?'':'sorticon')+'">'+icon(sorted&&f.dir>0?'ArrowUp':'ArrowDown',16)+'</span>')+'</th>'}
 id('caseTable').innerHTML=!list.length?emptyResults():
 '<table class="gridcase"><colgroup><col style="width:22%"><col style="width:16%"><col style="width:25%"><col style="width:19%"><col style="width:14%"><col style="width:4%"></colgroup><thead><tr>'+col('name','Voyageur')+col('country','Destination')+col('status','Étape actuelle')+col('who','Qui intervient ?')+col('date','Mis à jour')+'<th aria-label="Ouvrir"></th></tr></thead><tbody>'+
 list.map(r=>'<tr data-record="'+esc(r.ref)+'"><td>'+action('case:'+r.ref,'<b>'+esc(r.name)+'</b><small>'+esc(r.ref)+'</small>','trav')+'</td><td>'+esc(r.country)+'</td><td>'+remaining(r)+'</td><td>'+(r.cancelPending?'ESSAFARIA':stage[r.status].who)+'</td><td class="time">'+localDate(r)+'</td><td>'+ib('case:'+r.ref,'ArrowUpRight','Ouvrir '+r.ref,18)+'</td></tr>').join('')+'</tbody></table>';
}
function renderCases(){
 const saved=casePosition;casePosition=null;
 const resume=saved&&saved.ref===chosen&&saved.selection===JSON.stringify(filters)&&saved.preference===prefs3.sort&&!recentReceipt35;
 caseOrder=recentReceipt35?'recent':resume?saved.sort:prefs3.sort||'recent';
 const scopes=[['all','Tous'],['active','En cours'],['todo','À compléter']].map(([key,label])=>
  action('dsScope:'+key,'<span>'+label+'</span><bdi>0</bdi>','dsScope','data-ds-scope="'+key+'" aria-pressed="false" aria-controls="caseTable"')
 ).join('');
 view.innerHTML='<section class="desk"><div class="deskTop">'+returnButton33()+'<h1>Dossiers</h1><div class="deskAct"><span id="returnView36"></span>'+draftButton36()+action('dsMode',icon('ListChecks',20)+'<span id="dsModeTxt">Sélectionner</span>','sbtn')+action('menu:country',icon('Plus',21)+'Nouvelle demande','btn primary','aria-expanded="false"')+'</div></div>'+
 '<div class="query">'+searchField('caseSearch','Nom, passeport ou référence',filters.search)+
 action('caseStatus',icon('ListFilter',19)+'<span id="statusval"></span>'+icon('ChevronDown',16),'qbutton','aria-expanded="false"')+
 action('menu:dest',icon('MapPin',18)+'<span id="destval"></span>'+icon('ChevronDown',16),'qbutton','aria-expanded="false"')+
 action('range',icon('CalendarDays',18)+'<span id="dateval"></span>'+icon('ChevronDown',16),'qbutton','aria-expanded="false"')+
 action('dsFilters',icon('SlidersHorizontal',18)+'<span id="dsAdvanced">Filtres</span>','qbutton','aria-label="Filtres avancés"')+
 action('resetFilters',icon('RotateCcw',18),'resetq','id="resetFilters" aria-label="Effacer les filtres" title="Effacer les filtres"')+'</div>'+
 '<div class="workspace"><div class="queueHead dsListHead"><div class="dsScopes" role="group" aria-label="Dossiers">'+scopes+'</div>'+
 '<div class="dsResultCount" role="status" aria-live="polite" aria-atomic="true"><strong id="count"></strong><span id="plural"></span></div>'+
 action('order','<span id="sortby"></span>'+icon('ArrowDownWideNarrow',17),'tiny','aria-expanded="false" aria-label="Trier les dossiers"')+'</div>'+
 '<section class="inbox" aria-label="Liste des dossiers"><div id="dsSelect" role="status" aria-live="polite"></div><div id="caseTable" role="group" aria-label="Liste des dossiers"></div><div id="dsPage"></div></section><section id="record" aria-label="Dossier sélectionné"></section></div></section>';
 const restore=()=>{
   if(!resume||route!=='cases'||chosen!==saved.ref||dsPage!==saved.page||id('caseTable').dataset.ids!==saved.ids)return;
   id('caseTable').scrollTop=saved.top;id('record').scrollTop=saved.detail;
   window.scrollTo(0,saved.y)
 };
 if(filters.search)searchPassport(id('caseSearch'),()=>{if(resume&&!chosen)chosen=saved.ref;updateTable();restore()});
 updateTable(true);restore()
}
const orderOpts={recent:'Plus récents',priority:'Priorité',name:'Nom du voyageur'};
const statusOpts={all:'Tous les statuts',replace:'À compléter',ready:'Visa disponible',sent:'Demande reçue',review:'En préparation',filed:'Demande déposée',approved:stage.approved.short,refused:'Refusé',cancelled:'Annulé',draft:'Brouillon'};
function dateText(){
 const short=d=>shortDay(d);
 return filters.from&&filters.to?(filters.from===filters.to?when(filters.from):short(filters.from)+' – '+when(filters.to)):filters.from?'Depuis le '+short(filters.from):filters.to?'Au '+short(filters.to):filters.filed?'Date d’envoi':'Période'
}
// Compare full instants before pagination; the minute shown on a row is only a label.
function dsRecent(a,b){
 const activity=r=>r.activityMs||Date.parse(r.activity)||Date.parse(r.submitted||r.created)||0;
 const sent=r=>r.sentMs||Date.parse(r.submitted||r.created)||0;
 return activity(b)-activity(a)||sent(b)-sent(a)||String(b.id||b.ref).localeCompare(String(a.id||a.ref))
}
function dsScopeCounts(pool){
 const counts={all:pool.length,active:0,todo:0};
 for(const r of pool){
  if(dsScopeMatch(r,'active'))counts.active++;
  if(dsTodo(r))counts.todo++;
 }
 return counts
}
function ordered(pool=filterList({...filters,scope:'all'})){
 const list=pool.filter(r=>dsScopeMatch(r,filters.scope)&&
   (dsStatus6(r,filters.status)));
 // Prioritise only requests that still need an agency response.
 return list.sort((a,b)=>{
   if(caseOrder==='name')return a.name.localeCompare(b.name,'fr')||dsRecent(a,b);
   if(caseOrder==='priority'&&dsTodo(a)!==dsTodo(b))return dsTodo(a)?-1:1;
   return dsRecent(a,b)
 })
}
const dsNeeds=r=>r.needs||[];
function dsLabel(r){
 if(r.cancelPending)return 'Annulation en attente';
 if(r.status==='replace'&&dsNeeds(r).length)return dsNeeds(r).length>1?dsNeeds(r).length+' pièces à compléter':dsNeeds(r)[0].title+((dsNeeds(r)[0].at<r.files.length)?' à remplacer':' à ajouter');
 return stage[r.status].short
}
function queueRow(r){
 const k=r.status;
 const task=dsMulti||r.cancelPending?null:dsTodo(r)?['reprompt:'+r.ref,'Upload','Compléter le dossier']:k==='ready'?['dsDownload:'+dsDocKey6(r.ref,r.decision),'Download','Télécharger le visa']:k==='draft'?['dsResume:'+r.ref,'FilePenLine','Reprendre le brouillon']:null;
 const quick=task?action(task[0],icon(task[1],17),'dsQuick35','aria-label="'+task[2]+'" aria-describedby="dsRow35-'+esc(r.ref)+'" title="'+task[2]+'" style="'+tones(k)+'"'):'';
 return '<div class="dsSlot'+(quick?' dsActive35':'')+'">'+(dsMulti?'<input type="checkbox" aria-label="Sélectionner '+esc(r.ref)+'" data-dsbox="'+esc(r.ref)+'" '+(dsSel.has(r.ref)?'checked':'')+'>':'')+
 action('pick:'+r.ref,'<span class="qrowname" id="dsRow35-'+esc(r.ref)+'">'+esc(r.name)+'</span><time>'+(r.overdue&&isRunning(r)&&!r.cancelPending?'<b class="caseLate">Délai dépassé</b>':localDate(r))+'</time><span class="origin">'+esc(r.country)+'<span> · '+esc(r.ref)+'</span></span><span class="queueState">'+icon(r.cancelPending?'Hourglass':stage[k].sign,18)+esc(dsLabel(r))+'</span><i>'+icon('ChevronRight',17)+'</i>','queueRow','style="'+(r.cancelPending?'--tone:#914408':tones(k))+'" aria-pressed="'+(r.ref===chosen)+'"')+quick+'</div>'
}
function dsNav(a,sign,title,disabled=false){
 return action(a,icon(sign,17),'ico-btn','title="'+title+'" aria-label="'+title+'"'+(disabled?' disabled':''))
}
function dsPages(n,p,k,size=dsPageSize){
 if(n<=size)return '';
 return '<div class="dsPages">'+dsNav(k+':'+(p-1),'ChevronLeft','Page précédente',!p)+'<span>Page '+(p+1)+' sur '+Math.ceil(n/size)+'</span>'+dsNav(k+':'+(p+1),'ChevronRight','Page suivante',(p+1)*size>=n)+'</div>'
}
function dsSelection(){
 const boxes=qa('[data-dsbox]'),onPage=boxes.length&&boxes.every(e=>e.checked);
 const active=dsMulti?ordered().filter(r=>dsSel.has(r.ref)).length:0;
 const other=dsSel.size-active;
 const before=q('#dsSelect .dsCount34')?.textContent;
 const focusPage=document.activeElement instanceof HTMLElement&&document.activeElement.dataset.do==='dsSelectPage';
 id('dsModeTxt').textContent=dsMulti?'Terminer':'Sélectionner';
 q('[data-do=dsMode]').setAttribute('aria-pressed',String(dsMulti));
 id('dsSelect').innerHTML=dsMulti?'<div class="dsSelect">'+action('dsSelectPage',onPage?'Décocher la page':'Toute la page','tiny',boxes.length?'':'disabled')+action('dsExport',icon('Download',17)+'CSV <b class="dsCount34">'+active+'</b>','sbtn',(active?'':'disabled ')+'title="Exporter la sélection visible"')+'</div>'+(other?'<div class="dsAside34"><b>'+other+'</b><span>Hors filtre, exclus du CSV</span></div>':''):'';
 if(before&&String(active)!==before)dsPop34(q('#dsSelect .dsCount34'));
 if(focusPage)dsFocus34(q('[data-do=dsSelectPage]'))
}
function updateTable(reveal=false){
 if(route!=='cases'||!id('record'))return;
 const f=filters,pool=filterList({...f,scope:'all'}),list=ordered(pool),counts=dsScopeCounts(pool);
 const scope=f.scope||'all';
 for(const button of qa('[data-ds-scope]')){
   const key=button.dataset.dsScope;
   button.setAttribute('aria-pressed',String(scope===key));
   q('bdi',button).textContent=String(counts[key])
 }
 const was=id('count').textContent;
 if(was!==''&&was!==String(list.length)&&document.activeElement!==id('caseSearch'))dsPop34(id('count'));
 id('count').textContent=list.length;id('plural').textContent=list.length>1?' dossiers':' dossier';id('sortby').textContent=orderOpts[caseOrder];
 const extra=scope!=='all',advanced=extra&&scope!=='active'&&scope!=='todo';
 q('.dsResultCount').classList.toggle('dsCountVisible',advanced||f.status!=='all');
 viewShortcut36();
 for(let [k,txt,sel] of [['statusval',statusOpts[f.status],f.status!=='all'],['destval',f.country||'Destination',f.country],['dateval',dateText(),f.from||f.to],['dsAdvanced',advanced?dsScopes[scope]:'Filtres',advanced||f.filed]]){
  id(k).textContent=txt;id(k).parentElement.title=k==='dateval'?(filters.filed?'Date d’envoi':'Dernière activité'):txt;id(k).parentElement.classList.toggle('filtered',!!sel)
 }
 const field=id('caseSearch');
 if(field.value!==f.search)field.value=f.search;
 field.parentNode.querySelector('button').hidden=!f.search;field.parentElement.classList.toggle('filled',!!f.search);
 id('resetFilters').disabled=!(f.country||f.status!=='all'||f.search||f.from||f.to||extra||f.filed);
 if(!list.some(r=>r.ref===chosen))chosen=list.length?list[0].ref:'';
 dsPage=Math.max(0,Math.floor(list.findIndex(r=>r.ref===chosen)/dsPageSize));
 let oldY=id('caseTable').scrollTop;
 q('.desk').classList.toggle('dsCompact',prefs3.density==='compact');
 const queue=id('caseTable'),next=list.slice(dsPage*dsPageSize,(dsPage+1)*dsPageSize);
 const ids=next.map(r=>r.ref).join('|'),change=queue.dataset.ids!==ids;
 const revision=JSON.stringify(next.map(r=>[r.status,r.statusAt,r.cancelPending,r.name,r.country,r.activity,r.needs,r.decision?.id,r.decision?.version]));
 if(change||queue.dataset.revision!==revision||queue.dataset.mode!==String(dsMulti)||reveal){
   queue.innerHTML=next.map(queueRow).join('');
   if(change&&queue.dataset.ids!==undefined&&field!==document.activeElement)dsRefresh34(queue);
   queue.dataset.ids=ids;queue.dataset.mode=String(dsMulti);queue.dataset.revision=revision
 }
 id('dsPage').innerHTML=dsPages(list.length,dsPage,'dsPage');dsSelection();
 if(!list.length){id('record').innerHTML=emptyResults((scope==='todo'||f.status==='replace')&&!f.search&&!f.from&&!f.to&&!f.country&&!nActive());return}
 if(change)queue.scrollTop=reveal?oldY:0;
 selectRecord(chosen,change||!reveal)
}
function selectRecord(ref,reveal){
 chosen=ref;let scroll=id('caseTable');
 qa('.queueRow').forEach(el=>{
 let on=el.dataset.do==='pick:'+ref;
 el.setAttribute('aria-pressed',String(on));if(on&&reveal){
 const a=el.getBoundingClientRect(),b=scroll.getBoundingClientRect();
 if(a.top<b.top||a.bottom>b.bottom)scroll.scrollTop+=a.top-b.top-6;
 }});
 const target=id('record'),rec=getCase(ref);
 const old=q('.rec',target),same=old?.dataset.ref===ref;
 const key=JSON.stringify([ref,rec.status,rec.statusAt,rec.overdue,rec.day,rec.time,rec.cancelPending,rec.replaced,rec.refund,rec.netPaid,filesExpanded,hasUnread3(ref),dsNeeds(rec),rec.files,rec.fileMeta,rec.decision,rec.versions]);
 if(same&&target.dataset.key===key){
  const list=ordered(),i=list.indexOf(rec);
  q('[data-do="dsStep:-1"]',target).disabled=i===0;
  q('[data-do="dsStep:1"]',target).disabled=i===list.length-1;
  return
 }
 const y=same?target.scrollTop:0;
 target.innerHTML=recordMarkup(rec);target.dataset.key=key;target.scrollTop=y;
 const article=q('.rec',target);article.dataset.ref=ref;
 if(same)article.classList.add('dsStable34');
 else if(document.activeElement===id('caseSearch'))article.classList.add('dsSearch34');
 if(same)dsRefresh34(q('.recState',target));
}
function showCase(ref){
 let r=getCase(ref);if(!r)return;
 closeDrawer(false);closePop(false,true);
 if(route==='cases'){if(!ordered().includes(r))filters=newState();chosen=ref;updateTable(true);selectedLink('cases',r.id);return}
 if(route==='home')homeScroll=window.scrollY;
 capture33();prevView=route;chosen=ref;
 if(!ordered().includes(r))filters=newState();
 go('cases');selectedLink('cases',r.id)
}
function dsSteps(r){
 const k=r.status;
 if(k==='draft')return [['Brouillon','FilePenLine']];
 if(k==='cancelled')return [['Réception','Send'],['Annulation','CircleSlash']];
 return [['Réception','Send'],['Préparation','ScanSearch'],['Dépôt','Landmark'],['Décision','Flag']]
}
const dsStep=(r,steps)=>dsEnd(r)?steps.length:Math.max(1,stage[r.status].level);
function trackingNote(r){
 if(r.status==='draft')return '';
 const at=r.statusAt||r.submitted;
 const stamp=at?'<span>'+(r.statusAt?'Statut mis à jour':'Date d’envoi')+'</span> <bdi>'+when(isoDay(at))+' · '+timeOf(at)+'</bdi>':'';
 const late=r.overdue&&!r.cancelPending&&isRunning(r)?'<strong role="status">'+icon('Clock3',16)+'<span>Délai indicatif dépassé</span></strong>':'';
 return stamp||late?'<div class="caseTracking">'+stamp+late+'</div>':''
}
function journey(r){
 let s=stage[r.status],steps=dsSteps(r),idx=dsStep(r,steps);
 if(r.status==='draft')return '';
 return '<ol class="rail" style="'+tones(r.status)+';grid-template-columns:repeat('+steps.length+',1fr)" aria-label="Étapes du dossier">'+steps.map(([n,sign],i)=>{
 let done=idx>i+1,active=idx===i+1;
 return '<li class="'+(done?'isDone':active?'isHere':'pending')+'" '+(active?'aria-current="step"':'')+'><i>'+icon(done?'Check':active?s.sign:sign,active?18:16)+'</i><span>'+n+'</span></li>'}).join('')+'</ol>'
}
const docName=f=>norm(f).includes('passeport')?'Passeport':norm(f).includes('photo')?'Photo d’identité':norm(f).includes('billet')?'Billet d’avion':norm(f).includes('casier')?'Casier judiciaire':norm(f).includes('justificatif')?'Justificatif d’activité':norm(f).includes('bancaire')?'Relevé bancaire':norm(f).includes('reservation')?'Réservation':norm(f).includes('ancien')?'Visa précédent':norm(f).includes('invitation')?'Invitation':'Document';
function dsFiles(r){
 const k=r.status;
 const entries=r.files.map((name,i)=>{
  const requested=dsNeeds(r).find(x=>x.at===i),need=dsTodo(r)&&requested;
  const meta=r.fileMeta[i];
  const status=k==='cancelled'?'Archivée':r.cancelPending&&requested?'En attente':need?'À remplacer':k==='draft'?'Brouillon':
    ({ACCEPTED:'Acceptée',REJECTED:'Refusée',RESUBMISSION_REQUIRED:'À remplacer'})[meta.state]||'Reçue';
  return {...meta,name,ref:r.ref,owner:r.name,title:need?need.title:meta.title,status,need,slot:i}

 });
 if(dsTodo(r))for(const x of dsNeeds(r).filter(x=>!r.files[x.at]))entries.push({name:'',title:x.title,owner:r.name,day:r.day,ref:r.ref,status:'À ajouter',slot:x.at,missing:true,need:x});
 for(const [i,x] of (r.versions||[]).entries())entries.push({...x,name:x.name,title:x.title||docName(x.name),bytes:x.bytes,ref:r.ref,day:x.day,owner:r.name,status:'Archivée',slot:'v'+i});
 if(r.decision)entries.push({...r.decision,name:r.decision.filename,ref:r.ref,title:k==='ready'?'Visa disponible':'Décision de refus',
   owner:r.name,day:isoDay(r.decision.at),status:'Décision',slot:'d'});
 return entries
}
// Actions carry the file's identity, version and whether it is a current or
// archived attachment. A refresh must never retarget a visible row by index.
function dsDocKey6(ref,d){
 if(!d?.id)return ref+'_'+(d?.slot??'d');
 const kind=d.decision||d.slot==='d'?'d':String(d.slot).startsWith('v')?'v':'f';
 return ref+'_'+kind+'-'+encodeURIComponent(d.id)+'-'+String(d.version??'')
}
function dsResolveDoc6(key){
 const ref=key.split('_')[0],record=getCase(ref);
 const file=record&&dsFiles(record).find(d=>!d.missing&&(dsDocKey6(ref,d)===key||key===ref+'_d'&&d.slot==='d'));
 if(!file){
   if(route==='docs')dsLibRender();
   if(route==='cases')updateTable(true);
   toast('La liste a changé. Vérifiez le document avant de le rouvrir.','info')
 }
 return file
}
function dsDocument(r,d){
 const a=dsDocKey6(r.ref,d);
 if(d.missing)return '<div class="rf dsFile"><button class="dsFileBtn dsMissing" data-do="reprompt:'+esc(r.ref)+'"><i>'+icon('FilePlus2',21)+'</i><span><b>'+esc(d.title)+'</b><span>À ajouter</span></span></button>'+action('reprompt:'+r.ref,'Ajouter'+icon('ArrowRight',15),'replaceNote')+'</div>';
 return '<div class="rf dsFile">'+action('dsOpen:'+a,paper(d.name,36)+'<span><b>'+esc(d.title)+'</b><span>'+esc(d.name)+'</span></span>','dsFileBtn','title="Aperçu de '+esc(d.name)+'"')+
 (d.need?action('reprompt:'+r.ref,'Remplacer'+icon('ArrowRight',14),'replaceNote'):'<small class="dsDocStatus">'+d.status+'</small>')+'</div>'
}
function recordMarkup(r){
 const k=r.status,s=stage[k],req=dsNeeds(r),list=ordered(),index=list.indexOf(r),pending=r.cancelPending;
 const needsMore=dsTodo(r)&&req.length>0;
 let call=r.decision?action('dsOpen:'+dsDocKey6(r.ref,r.decision),icon('Eye',19)+(k==='ready'?'Voir le visa':'Voir la décision'),'solidAction'):needsMore?action('reprompt:'+r.ref,icon('Upload',19)+'Compléter','solidAction'):k==='draft'?action('dsResume:'+r.ref,'Reprendre'+icon('ArrowRight',18),'solidAction'):k==='cancelled'||pending?action('dsCancel:'+r.ref,'Suivi','solidAction'):'';
 const title=pending?'Annulation en attente':s.title;
 const next=pending?'ESSAFARIA examine votre demande. Le remboursement reste à confirmer.':needsMore?dsLabel(r):r.replaced&&k==='review'?'Nouvelles pièces reçues. Nous reprenons la vérification.':k==='refused'&&!r.decision?'La décision est enregistrée. Aucun fichier n’est disponible.':s.next;
 const entries=dsFiles(r),docs=entries.filter(x=>typeof x.slot==='number').sort((a,b)=>Number(!!b.need)-Number(!!a.need)),prior=entries.filter(x=>String(x.slot)[0]==='v');
 return '<article class="rec" style="'+tones(k)+'"><div class="recTop"><div class="rname"><h2>'+action('dsIdentity:'+r.ref,esc(r.name)+icon('ChevronDown',18),'dsName','title="Informations du voyageur"')+'</h2><div class="rmeta"><strong>'+esc(r.country)+'</strong><span>'+esc(r.program)+'</span></div></div><div class="rtools">'+
 action('copy:'+r.ref,esc(r.ref)+icon('Copy',15),'copyBtn','title="Copier la référence"')+dsNav('dsStep:-1','ChevronLeft','Dossier précédent',index===0)+dsNav('dsStep:1','ChevronRight','Dossier suivant',index>=list.length-1)+action('rowmenu:'+r.ref,icon('Ellipsis',21),'qbutton dots','aria-label="Actions du dossier" aria-expanded="false"')+'</div></div>'+
 (sentSummary35(r)||'<div class="recState" '+(pending?'style="--tone:#8d4713;--wash:#fff3e4"':'')+'>'+(pending?'<span class="stIcon">'+icon('Hourglass',24)+'</span>':icoStage(k,24))+'<div class="recBody"><h3>'+esc(title)+'</h3><p>'+esc(next)+'</p>'+(needsMore&&req.length===1&&req[0].reason?'<p translate="no">'+esc(req[0].reason)+'</p>':'')+'</div>'+call+'</div>')+
 trackingNote(r)+journey(r)+
 '<div class="rdata">'+action('dsHistory:'+r.ref,'<span>Historique'+icon('ChevronRight',15)+'</span><b>'+when(r.day)+' · '+r.time+'</b>','dsMinor')+
 (k!=='draft'&&live.can.ledger?action('dsMoney:'+r.ref,'<span>'+(r.refund&&dsNet6(r)===0?'Remboursé intégralement':r.refund?'Net payé':'Transaction')+icon('ChevronRight',15)+'</span><b>'+(dsNet6(r)==null?'—':money(dsNet6(r)))+'</b>','dsMinor'):'<div><span>Montant</span><b>'+money(r.price)+'</b></div>')+action('quickMsg35:'+r.ref,icon('MessageSquareText',18)+(hasUnread3(r.ref)?'Message non lu':'Écrire à ESSAFARIA'),'sbtn')+'</div>'+
 '<div class="docsGate">'+action('files',icon('Paperclip',20)+'<span>Pièces jointes</span><b>'+r.files.length+(docs.length>r.files.length?' / '+docs.length:'')+'</b>'+icon('ChevronDown',17),'rfiles','aria-expanded="'+filesExpanded+'"')+
 (prior.length?action('dsVersions:'+r.ref,'Versions précédentes'+icon('History',15),'tiny'):r.departure?'<span>Départ le '+when(r.departure)+'</span>':'')+'</div>'+
 '<div class="docpile" '+(filesExpanded?'':'hidden')+'>'+docs.map(d=>dsDocument(r,d)).join('')+(docs.length?'':'<span class="muted">Aucun fichier ajouté.</span>')+'</div></article>'
}
function dsPopup(title,r,body,modal=false){
 drawer(title,'<h2>'+esc(r.name)+'</h2><p class="muted">'+esc(r.country)+' · '+esc(r.ref)+'</p>'+body,'dsSheet');
 overlay.firstElementChild.classList.add('dsSpec');if(modal)overlay.firstElementChild.classList.add('actmodal')
}
async function dsHistory(r){
 const ticket=++navigationTicket,from=route,layer=topLayer;
 try{
  const data=await operation('history',{id:r.id});
  validScope(data);
  if(ticket!==navigationTicket||route!==from||layer!==topLayer)return;
  r={...r,steps:data.steps};
 }catch(e){if(ticket===navigationTicket)reportFailure(e);return}
 const offer=r.minDays>0&&r.maxDays>=r.minDays?{min:r.minDays,max:r.maxDays}:null;
 const start=r.filed||r.day,end=dsEnd(r)?isoDay(r.statusAt)||r.day:dsToday;
 const days=Math.max(0,(Date.parse(end)-Date.parse(start))/86400000);
 const events=[];
 const push=(at,label,sign)=>{if(at)events.push({at,label,sign})};
 for(const step of r.steps){
   const item=stage[agencyStage({status:step.status})];
   if(item)push(step.at,item.short,item.sign);
   if(step.status==='processing'&&step.confirmedAt)push(step.confirmedAt,stage.filed.short,stage.filed.sign);
 }
 if(r.submitted&&!r.steps.some(step=>step.status==='sent'))push(r.submitted,stage.sent.short,stage.sent.sign);
 if(r.confirmedAt&&!r.steps.some(step=>step.confirmedAt))push(r.confirmedAt,stage.filed.short,stage.filed.sign);
 for(const request of r.cancellations){
   push(request.at,'Annulation demandée','History');
   push(request.date,request.status==='APPROVED'?'Annulation acceptée':'Demande d’annulation refusée','History')
 }
 events.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const timeline=events.filter((event,i)=>events[i+1]?.label!==event.label);
 const showPeriod=r.status!=='draft';
 dsPopup('Historique du dossier',r,
 (showPeriod?detail(dsEnd(r)?'Durée en jours calendaires':'Jours calendaires écoulés',days?String(days):'Moins d’un jour'):'')+
 (offer?detail('Délai indicatif',(offer.min===offer.max?offer.min:offer.min+' à '+offer.max)+' jour'+(offer.max>1?'s ouvrés':' ouvré')):'')+
 (r.vfs?detail('Référence VFS Chine',action('copy:'+r.vfs,esc(r.vfs)+icon('Copy',15),'tiny')):'')+
 '<ol class="dsEvents">'+timeline.map(({at,label,sign})=>'<li><i>'+icon(sign,19)+'</i><span><b>'+esc(label)+'</b><small>'+when(isoDay(at))+' · '+timeOf(at)+'</small></span></li>').join('')+'</ol>'+
 (r.cancelReason?action('dsCancel:'+r.ref,'Suivi de l’annulation'+icon('ArrowRight',17),'sbtn'):''))
}
function dsNet6(r){
 if(!live.can.ledger||r.status==='draft')return null;
 if(r.netPaid!==undefined)return r.netPaid!=null&&Number.isFinite(Number(r.netPaid))?Number(r.netPaid):null;
 const ledger=live.finance?.ledger?.filter(e=>e.ref===r.ref);
 if(!ledger?.length)return null;
 return ledger.reduce((sum,e)=>sum+Math.round(Number(e.before)*100)-Math.round(Number(e.after)*100),0)/100;
}
function dsMoney(r){
 if(waitForSection('finance',()=>dsMoney(r)))return;
 if(r.status==='draft'||!live.can.ledger)return;
 const entries=live.finance.ledger.filter(e=>e.ref===r.ref).reverse();
 const net=dsNet6(r);
 const body=entries.map(e=>{
   const debit=Number(e.before)>Number(e.after),amount=Math.abs(Math.round((Number(e.before)-Number(e.after))*100))/100;
   return detail('Référence',esc(e.reference))+detail(debit?'Solde avant débit':'Solde avant',money(Number(e.before)))+
     detail(debit?'Débit':'Crédit',(debit?'− ':'+ ')+money(amount))+detail(debit?'Solde après débit':'Solde après',money(Number(e.after)))+
     action('receiptLive:'+e.id,icon('Download',18)+'Télécharger le reçu','sbtn')
 }).join('');
 dsPopup('Transaction du dossier',r,detail('Date d’envoi',when(r.filed||r.day))+detail('Tarif du dossier',money(r.price))+
   (body?body+detail('Montant net payé',net==null?'—':money(net)):'<p class="dsSub">Aucune transaction enregistrée pour ce dossier.</p>')+
   '<div class="receiptButtons36">'+action('go:wallet','Ouvrir le portefeuille'+icon('ArrowRight',17),'sbtn')+'</div>')

}
async function dsIdentity(r){
 const oldRoute=route,openRef=chosen;
 try{
  const info=await operation('caseIdentity',{id:r.id});
  if(oldRoute!==route||chosen!==openRef)return;
  const p=dsPerson(r),dob=info.dob||p.dob,expiry=info.expiry||p.expiry;
  const date=info.notes?.match(/^Départ le (\d{4}-\d{2}-\d{2})(?:\n|$)/);
  const notes=date?info.notes.slice(date[0].length):info.notes;
  dsPopup('Informations du voyageur',r,detail('Nationalité',esc(r.nationality||p.nationality||'Non renseignée'))+
   detail('Naissance',dob?when(dob):'Non renseignée')+detail('Passeport',esc(info.passport||p.passport||'Non renseigné'))+
   detail('Expiration',expiry?when(expiry):'Non renseignée')+
   (info.others||[]).map(other=>'<h3>'+esc(other.name)+'</h3>'+
    detail('Nationalité',esc(nationalityName(other.nationality)||'Non renseignée'))+
    detail('Naissance',other.dob?when(other.dob):'Non renseignée')+
    detail('Passeport',esc(other.passport||'Non renseigné'))+
    detail('Expiration',other.expiry?when(other.expiry):'Non renseignée')).join('')+
   (date?detail('Départ envisagé',when(date[1])):'')+(notes?detail('Notes',esc(notes)):'')+
   action('dsRepeat:'+r.ref,'Nouvelle demande'+icon('ArrowRight',18),'btn primary'))
 }catch(e){reportFailure(e)}
}
function dsCancel(r){
 if(!r)return;
 if(!r.cancelPending&&!r.cancellations?.length&&r.status==='cancelled')return dsHistory(r);
 if(r.cancelPending||r.cancelReason||r.cancellations?.length){
  const pending=r.cancelPending;
  dsPopup('Suivi de l’annulation',r,detail('Demande du',r.cancelDay?when(r.cancelDay):'—')+detail('Motif',esc(r.cancelReason||'—'))+
  detail('Décision d’ESSAFARIA',pending?'En attente':r.cancellations[0]?.status==='APPROVED'?'Acceptée':'Refusée')+detail('Remboursement',pending?'En attente de décision':money(r.refund||0))+
  (r.cancellations[0]?.decision?detail('Motif de la décision',esc(r.cancellations[0].decision)):'')+
  (r.refund&&live.can.ledger?action('dsMoney:'+r.ref,'Voir la transaction','btn primary'):''),true);return

 }
 if(!r.canCancel)return;
 const memo=dsMemo34(r);
 dsPopup('Demander l’annulation',r,'<p class="reason">L’équipe examine votre demande. Le remboursement de '+money(r.price)+' dépend de sa décision.</p>'+
 '<label class="dsLabel" for="dsReason">Motif</label><textarea class="field dsReason" id="dsReason" maxlength="240" aria-describedby="dsWarn" placeholder="Ex. Le voyage est reporté">'+esc(memo.reason)+'</textarea><p id="dsWarn" role="alert"></p>'+
 action('dsConfirmCancel:'+r.ref,'Confirmer la demande d’annulation','btn primary')+action('dsKeep34:'+r.ref,'Conserver le dossier','btn ghost'),true);
 const field=id('dsReason');field.oninput=()=>{
  memo.reason=field.value;
  if(memo.reason.trim()){field.removeAttribute('aria-invalid');id('dsWarn').textContent=''}
 };dsFocus34(field)
}
async function dsAnnul(r){
 if(!r?.canCancel||r.cancelPending||r.cancelReason||r.cancellations?.length||!id('dsReason'))return;
 const note=id('dsReason').value.trim(),button=q('[data-do^="dsConfirmCancel:"]',overlay);
 if(note.length<8){id('dsWarn').textContent='Indiquez le motif en 8 caractères au minimum.';id('dsReason').setAttribute('aria-invalid','true');id('dsReason').focus();dsRefresh34(id('dsWarn'));return}
 if(button.disabled)return;
 button.disabled=true;
 try{
   await operation('cancel',{id:r.id,reason:note});
   dsMemo34(r).reason='';
   await refreshWorkspace('cases','notices');
   if(button.isConnected){showCase(r.ref);dsCancel(getCase(r.ref))}
 }catch(e){reportFailure(e,id('dsWarn'))}finally{button.disabled=false}
}

function dsPending35(r){
 const pool=route==='cases'?ordered():route==='docs'?dsLibFiltered35().filter(d=>d.need).map(d=>getCase(d.ref)):rows;
 return pool.find(x=>x!==r&&dsTodo(x)&&dsNeeds(x).length)||null
}
function dsIssue6(file){
 const cause=!file?.size?'Ce fichier est vide. Choisissez-en un autre.':
   file.size>2097152?'Ce fichier dépasse 2 Mo. Choisissez une copie plus légère.':'Format non accepté. Choisissez un PDF, JPG, PNG, WebP, DOC ou DOCX.';
 return (file?.name?file.name+' · ':'')+translate3(cause)
}
function dsShift6(record,from,to){
 const files=dsMemo34(record).files;
 const source=files.get(from.id),other=files.get(to.id);
 if(!source||from.id===to.id||![from,to].every(slot=>dsNeeds(record).some(item=>item.id===slot.id&&item.available)))return false;
 // Moving onto a filled slot swaps the files. Never overwrite the other one.
 files.set(to.id,source);
 if(other)files.set(from.id,other);else files.delete(from.id);
 return true
}
function dsRequest(r){
 if(!r)return;
 if(r.cancelPending)return dsCancel(r);
 if(!dsTodo(r)||!dsNeeds(r).length)return;
 const requests=dsNeeds(r),memo=dsMemo34(r),more=dsPending35(r);
 dsPopup('Pièces demandées',r,'<div class="dsTop35"><p class="reason">Message de l’équipe ESSAFARIA</p>'+(requests.length>1?action('dsAddAll35',icon('Files',16)+'Joindre en lot','sbtn','aria-describedby="dsLocal34"')+'<input id="dsFiles35" type="file" multiple hidden>':'')+'</div><div id="dsHint35" role="status" hidden></div>'+requests.map((req,i)=>
  '<div class="dsReq" data-req-box="'+i+'"><b>'+esc(req.title)+'</b><p>'+esc(req.reason)+'</p><div class="dsInput34">'+
  action('dsPickFile34:'+i,icon('Upload',16)+'Choisir un fichier','sbtn','aria-describedby="dsLocal34"')+
  '<input type="file" id="dsFile34-'+i+'" hidden>'+action('dsRemove:'+i,'','tiny','data-req="'+i+'" aria-pressed="false"')+'</div>'+
  (req.available?'<div class="dsMap6"></div>':'<p class="dsBlocked6"><span>Ajout indisponible pour cette pièce. Contactez notre équipe.</span> '+action((live.can.post?'quickMsg35:':'dsHelp:')+r.ref,live.can.post?'Écrire à ESSAFARIA':'Assistance','tiny')+'</p>')+
  '<div class="dsError34" role="alert"></div></div>').join('')+
  '<label class="dsCheck dsReview6" hidden><input type="checkbox" id="dsChecked6"><span>J’ai vérifié la rubrique de chaque fichier.</span></label>'+
  (more?'<label class="dsCheck"><input id="dsBatch" type="checkbox" '+(dsBatch?'checked':'')+'>Passer au dossier suivant à compléter</label>':'')+
  '<p class="dsSub" id="dsLocal34">Une pièce par fichier, 2 Mo maximum.</p>'+action('replace:'+r.ref,'','btn primary','id="dsSend" disabled'),true);
 const card=q('.dsSpec .sheet');card.classList.add('dsReplace34');card.dataset.ref=r.ref;
 card.dataset.requests=requests.map(x=>x.id).join('/');
 if(route==='home'&&more){
  q('h2',card).outerHTML='<select class="field" id="dsSwitch35" aria-label="Pièces demandées">'+rows.filter(dsTodo).map(x=>'<option value="'+esc(x.ref)+'" '+(x===r?'selected':'')+'>'+esc(x.name)+' · '+esc(x.ref)+'</option>').join('')+'</select>';
  q('p.muted',card).textContent=r.country+' · '+r.program;
  id('dsSwitch35').onchange=()=>{dsBatch=id('dsBatch').checked;dsRequest(getCase(id('dsSwitch35').value));dsFocus34(id('dsSwitch35'))}
 }
 const batch=id('dsFiles35');
 function bulk(files){
  const hint=id('dsHint35'),empty=requests.filter(x=>x.available&&!memo.files.has(x.id));
  if(!card.isConnected||card.inert||!empty.length||!files.length)return;
  hint.hidden=false;hint.classList.add('dsErr35');
  if(files.length>empty.length){hint.textContent='Sélectionnez une pièce par emplacement libre.';dsRefresh34(hint);return}
  files.forEach((file,i)=>{if(allowedFile(file))memo.files.set(empty[i].id,{name:file.name,bytes:file.size,file,bulk:true})});
  hint.classList.remove('dsErr35');hint.hidden=true;
  dsRequestSync34(r);
  files.forEach((file,i)=>{
   if(allowedFile(file))return;
   const err=q('[data-req-box="'+requests.indexOf(empty[i])+'"] .dsError34',card);
   err.textContent=dsIssue6(file);dsRefresh34(err)
  });
 }
 if(batch)batch.onchange=()=>{bulk(Array.from(batch.files));batch.value=''};
 for(const [i,req] of requests.entries()){
  const input=id(`dsFile34-${i}`),box=q('[data-req-box="'+i+'"]',card),err=q('.dsError34',box);
  function take(files){
   if(!box.isConnected||!files?.length||!req.available||card.inert)return;
   if(files.length!==1||!allowedFile(files[0])){
    err.textContent=files.length!==1?'Ajoutez un fichier à la fois.':dsIssue6(files[0]);
    dsRefresh34(err);dsFocus34(q('button',box));return
   }

   memo.files.set(req.id,{name:files[0].name,bytes:files[0].size,file:files[0]});dsRequestSync34(r,i)
  }
  input.onchange=()=>{take(input.files);input.value=''};
  box.onchange=e=>{
   const choice=e.target;
   if(!(choice instanceof HTMLSelectElement)||!box.isConnected||card.inert)return;
   const target=requests.find(item=>item.id===choice.value);
   if(!target||target===req)return;
   const fresh=getCase(r.ref);
   if(!fresh||!dsTodo(fresh)){closeDrawer(false);redrawWorkspace();return}
   if(card.dataset.requests!==fresh.needs.map(item=>item.id).join('/')){dsRequest(fresh);return}
   if(dsShift6(fresh,req,target)){
    dsRequestSync34(fresh);
    const next=q('[data-req-box="'+requests.indexOf(target)+'"] select',card);
    dsFocus34(next);next?.scrollIntoView({block:'nearest'})
   }
  };
  box.ondragover=e=>{e.preventDefault();box.classList.add('drag34')};
  box.ondragleave=e=>{if(!(e.relatedTarget instanceof Node)||!box.contains(e.relatedTarget))box.classList.remove('drag34')};
  box.ondrop=e=>{e.preventDefault();box.classList.remove('drag34');take(e.dataTransfer.files)}
 }
 dsRequestSync34(r)
}
function dsRequestSync34(r,changed=-1){
 const current=dsMemo34(r).files,requests=dsNeeds(r);
 const enabled=requests.filter(req=>req.available);
 const n=enabled.filter(x=>current.has(x.id)).length;
 const review=enabled.some(req=>current.get(req.id)?.bulk);
 for(const [i,req] of requests.entries()){
  const btn=q('[data-req="'+i+'"]'),host=btn.closest('.dsReq'),local=current.get(req.id),el=q('.sbtn',host);
  if(i!==changed&&changed!==-1)continue;
  btn.setAttribute('aria-pressed',String(!!local));
  btn.innerHTML=local?icon('X',16)+'Retirer':r.fileMeta[req.at]?'Voir l’original':'Formats admis';el.disabled=!req.available;
  el.innerHTML=local?icon('CircleCheck',17)+'<span dir="auto" translate="no">'+esc(local.name)+'</span>'+icon('Pencil',15):icon('Upload',16)+'Choisir un fichier';
  if(local)el.title=local.name;else el.removeAttribute('title');
  const map=q('.dsMap6',host);
  if(map){
   map.innerHTML=local&&enabled.length>1?'<label><span>Rubrique</span><select class="field" aria-label="'+esc(translate3('Rubrique')+' · '+local.name)+'">'+enabled.map((item,index)=>
    '<option value="'+esc(item.id)+'" '+(item===req?'selected':'')+'>'+esc(translate3(item.title))+(enabled.some(s=>s!==item&&s.title===item.title)?' ('+(index+1)+')':'')+'</option>'
   ).join('')+'</select></label>':'';
  }
  host.classList.toggle('attached34',!!local);q('.dsError34',host).textContent='';
  if(i===changed)dsRefresh34(el)
 }
 const bulk=q('[data-do=dsAddAll35]');
 if(bulk){
  bulk.hidden=enabled.length-n<2;
  const hint=id('dsHint35');
  hint.hidden=!review;hint.classList.remove('dsErr35');
  hint.textContent=review?'Vérifiez les rubriques. Choisir une rubrique déjà remplie échange les fichiers.':''
 }
 const send=id('dsSend'),check=/** @type {HTMLInputElement} */(id('dsChecked6'));
 check.parentElement.hidden=!review;check.checked=false;
 check.onchange=()=>{send.disabled=!n||(review&&!check.checked)};
 send.disabled=!n||review;
 send.innerHTML=icon('Upload',17)+'<span>'+(n===1?'Transmettre la pièce':'Transmettre les pièces')+'</span><b dir="ltr">'+n+' / '+requests.length+'</b>';
}
async function replaceCase(ref){
 let r=getCase(ref),card=q('.dsReplace34');
 if(!card||card.dataset.ref!==ref||card.closest('.closing')||card.inert||id('dsSend').disabled)return;
 if(!r||!dsTodo(r)){closeDrawer(false);redrawWorkspace();if(r?.cancelPending)dsCancel(r);else unavailableLink();return}
 if(card.dataset.requests!==r.needs.map(x=>x.id).join('/')||r.needs.some(x=>dsMemo34(r).files.has(x.id)&&!x.available)){
  dsRequest(r);toast('La demande de pièce a changé. Vérifiez les fichiers.','info');return
 }
 const selected=dsMemo34(r).files,reqs=r.needs.filter(x=>selected.has(x.id));
 if(!reqs.length)return;
 const check=/** @type {HTMLInputElement} */(id('dsChecked6'));
 if(reqs.some(item=>selected.get(item.id)?.bulk)&&!check.checked)return;
 id('dsSend').disabled=true;
 dsBatch=!!(id('dsBatch')&&id('dsBatch').checked);
 const send=id('dsSend');
 card.inert=true;
 try{
  for(const req of reqs){
   const chosen=selected.get(req.id);
   if(!req.available||!allowedFile(chosen?.file))throw {code:'INVALID_FILE'};
   await operation('replace',{applicationId:r.id,requestId:req.id,file:chosen.file});
   selected.delete(req.id);
  }
  await refreshWorkspace('cases','notices');
  if(!send.isConnected)return;
  r=getCase(ref);
  if(!r){closeDrawer(false);redrawWorkspace();unavailableLink();return}
  r.replaced=!r.needs.length;
 }catch(e){
   card.inert=false;
   if(send.isConnected){
     dsRequestSync34(r);reportFailure(e,id('dsLocal34'));
     try{await refreshWorkspace('cases','notices')}catch{/* Keep the last known view until a confirmed read. */}
     if(send.isConnected&&getCase(ref)?.needs.length!==r.needs.length){
       if(getCase(ref)?.needs.length)dsRequest(getCase(ref));
       else {closeDrawer(false);redrawWorkspace()}
       toast('Vérifiez les pièces reçues avant de réessayer.','info')
     }
   }
   return;
 }
 closeDrawer(false);

 const next=dsBatch&&r.replaced?dsPending35(r):null;
 if(route==='docs'||route==='cases'){
  if(route==='docs'){
   dsLibRender();if(keyMode||next)dsFocus34(q('#dsLibrary .dsFix')||id('dsLibQ'))
  }else{
   if(next)chosen=next.ref;
   updateTable(true);selectedLink('cases',getCase(chosen)?.id);
   if(keyMode||next)dsFocus34(q('.recState button')||q('.dsName')||q('#record button'))
  }
  if(next)dsRequest(next)
 }else if(window.afterRequest35)window.afterRequest35(r,next);
 toast(r.replaced?'ESSAFARIA reprend la vérification · '+r.ref:'Pièce reçue · une autre est demandée','success')
}
function dsRowMenu(b,r){
 if(anchor===b){closePop(true,true);return}
 let content=popTitle(r.name,r.ref)+'<hr>'+option('copy:'+r.ref,'Copy','Copier la référence')+option('dsIdentity:'+r.ref,'UserRound','Fiche du voyageur')+option('dsHistory:'+r.ref,'History','Historique du dossier')+
 option('jumpFiles:'+r.ref,'Paperclip','Voir les pièces')+option('quickMsg35:'+r.ref,'MessageCircle','Écrire à ESSAFARIA')+
 (r.status!=='draft'&&live.can.ledger?option('dsMoney:'+r.ref,'Wallet','Voir la transaction'):'')+
 (r.decision?option('dsDownload:'+dsDocKey6(r.ref,r.decision),'Download','Télécharger la décision'):'')+
 (dsTodo(r)?option('reprompt:'+r.ref,'Upload','Compléter le dossier'):'')+
 option('dsHelp:'+r.ref,'CircleHelp','Assistance')+
 (r.cancelReason||r.canCancel?'<hr>'+option('dsCancel:'+r.ref,'CircleSlash',r.cancelReason?'Suivi de l’annulation':'Demander l’annulation'):'');
 pop(b,'dossierMenu',content,300)
}
function dsCountry34(button){
 if(anchor===button)return closePop(true);
 const pool=filterList({...filters,country:''}).filter(r=>dsStatus6(r,filters.status));
 const names=Array.from(new Set(rows.map(r=>r.country))).sort((a,b)=>translate3(a).localeCompare(translate3(b),document.documentElement.lang));
 const options=term=>{
  const list=names.filter(name=>dsMatches34([name,translate3(name),dsCountryNames6(name),catalog3[name]?.[0].iso],term));
  if(!term)list.unshift('');
  return list.map(name=>{
   const active=name===filters.country;
   const n=name?pool.filter(r=>r.country===name).length:pool.length;
   return action('dest:'+name,(name?'<img alt="" src="'+photos[name]+'">':icon('Globe',19))+
    '<span>'+esc(name||'Toutes les destinations')+'</span><small>'+n+'</small>'+(active?icon('Check',16):''),'pick chooseItem'+(active?' selected':''),'aria-pressed="'+active+'"')
  }).join('')||'<p class="dsNone34">Aucune destination trouvée.</p>'
 };
 pop(button,'dest',field3('dsCountryQ34','Rechercher un pays')+'<div id="countryChoices34">'+options('')+'</div>',334);
 const input=id('dsCountryQ34');
 input.oninput=()=>{id('countryChoices34').innerHTML=options(norm(input.value));positionPop()};
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();q('#countryChoices34 .pick')?.click()}};
 dsFocus34(input)
}
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||popup||topLayer||route!=='cases')return;
 if(!(e.target instanceof Element))return;
 const row=/** @type {HTMLElement} */(e.target.closest('.queueRow')),box=e.target.id==='caseSearch';
 if(!row&&!box)return;
 if(box&&e.key!=='ArrowDown'&&e.key!=='Enter')return;
 if(!box&&e.key===' '&&dsMulti){e.preventDefault();row.parentNode.querySelector('input').click();return}
 if(!['ArrowDown','ArrowUp','Home','End','Enter'].includes(e.key))return;
 const list=ordered();if(!list.length)return;
 const i=Math.max(0,list.findIndex(r=>r.ref===(box?chosen:row.dataset.do.slice(5))));
 e.preventDefault();keyMode=true;
 let j=box||e.key==='Enter'?i:e.key==='Home'?0:e.key==='End'?list.length-1:Math.max(0,Math.min(i+(e.key==='ArrowUp'?-1:1),list.length-1));
 const ref=list[j].ref;
 if(Math.floor(j/dsPageSize)===dsPage)selectRecord(ref,true);
 else{chosen=ref;updateTable(true)}
 selectedLink('cases',list[j].id);
 const selected=q('.queueRow[aria-pressed=true]');dsFocus34(e.key==='Enter'?(q('.recState button')||q('.dsName')):selected)
});

function dsFilterPanel(){
 const sample=flag=>filterList({...filters,scope:'all',filed:flag}).filter(r=>dsStatus6(r,filters.status));
 const scopePool=sample(filters.filed);
 const opt=(key,val,title)=>'<option value="'+key+'" '+(key===val?'selected':'')+'>'+title+'</option>';
 drawer('Filtres avancés','<div class="dsControls"><label>Vue du dossier<select class="field" id="dsScope">'+
 Object.entries(dsScopes).map(([key,label])=>opt(key,filters.scope||'all',label+' · '+scopePool.filter(r=>dsScopeMatch(r,key)).length)).join('')+'</select></label>'+
 '<label>Appliquer la période à<select class="field" id="dsField">'+opt('activity',filters.filed?'filed':'activity','Dernière activité')+opt('filed',filters.filed?'filed':'activity','Date d’envoi')+'</select></label>'+
 '<label>Affichage<select class="field" id="dsDensity">'+opt('standard',prefs3.density,'Standard')+opt('compact',prefs3.density,'Compact')+'</select></label>'+
 '<p>La vue se combine avec le statut, le pays et la période choisis dans la liste.</p>'+memoryPanel36()+action('dsApply','Appliquer <b id="dsPreview34" aria-live="polite"></b>','btn primary')+action('dsClear','Effacer tous les filtres','sbtn')+'</div>','dsFilter');
 const preview=()=>{
  const all=sample(id('dsField').value==='filed'),val=id('dsScope').value;
  id('dsPreview34').textContent=all.filter(r=>dsScopeMatch(r,val)).length;
  if(document.activeElement===id('dsField'))for(const o of id('dsScope').options)o.textContent=dsScopes[o.value]+' · '+all.filter(r=>dsScopeMatch(r,o.value)).length;
  dsPop34(id('dsPreview34'))
 };
 id('dsScope').onchange=preview;id('dsField').onchange=preview;preview()
}
const dsStates=['Reçue','Acceptée','À remplacer','À ajouter','En attente','Archivée','Décision','Refusée'];
function renderLibrary(){
 view.innerHTML='<section class="dsLibrary"><div class="deskTop"><h1>Documents</h1><div class="deskAct">'+action('go:cases',icon('Folders',19)+'Dossiers','sbtn')+'</div></div>'+
 '<div class="dsLibQuery">'+searchField('dsLibQ','Fichier, voyageur ou référence',dsLib.q)+'<div id="docTabs33" class="docTabs33"></div>'+action('dsLibFilter',icon('ListFilter',18)+'<span id="dsLibStatus"></span>'+icon('ChevronDown',16),'qbutton')+action('dsLibClear',icon('RotateCcw',18),'resetq','aria-label="Effacer les filtres"')+'</div><div id="dsLibrary"></div></section>';
 dsLibRender()
}
const dsLibList=()=>rows.flatMap(r=>dsFiles(r)).filter(d=>d.status!=='Brouillon').sort((a,b)=>b.day.localeCompare(a.day));
function dsLibPool35(){
 return dsLibList().filter(d=>dsMatches34([d.owner,d.title,translate3(d.title),d.name,d.ref,getCase(d.ref)?.country||'',translate3(getCase(d.ref)?.country||''),dsCountryNames6(getCase(d.ref)?.country||'')],dsLib.q));
}
function dsLibFiltered35(pool=dsLibPool35()){
 const st=dsLib.status;
 return pool.filter(d=>st==='all'||(st==='fix'?!!d.need:d.status===st))
}
function dsLibRender(){
 const pool=dsLibPool35();
 const need=d=>d.status==='À remplacer'||d.status==='À ajouter',decision=d=>d.status==='Décision',st=dsLib.status;
 const list=dsLibFiltered35(pool);
 const kind=st==='fix'||st==='Décision'?st:'all';
 id('docTabs33').innerHTML=[['all','Tous',pool.length],['fix','À traiter',pool.filter(need).length],['Décision','Décisions',pool.filter(decision).length]].map(([s,t,c])=>action('dsLibStatus:'+s,'<span>'+t+'</span><b>'+c+'</b>','','aria-pressed="'+(st===s)+'"')).join('');
 const size=8;
 dsLib.page=Math.min(dsLib.page,Math.max(0,Math.ceil(list.length/size)-1));
 id('dsLibStatus').textContent=kind==='all'&&st!=='all'?st:'État';
 const host=id('dsLibrary'),signature=list.map(d=>d.ref+'_'+d.slot+'-'+d.status).join('|')+'@'+dsLib.page;
 q('[data-do=dsLibFilter]').classList.toggle('filtered',kind==='all'&&st!=='all');
 q('[data-do=dsLibClear]').disabled=!(dsLib.q||st!=='all');
 if(host.dataset.key!==undefined&&host.dataset.key!==signature&&document.activeElement!==id('dsLibQ'))dsRefresh34(host);
 host.dataset.key=signature;
 host.innerHTML=!list.length?'<div class="empty"><h3>'+(st==='fix'&&!dsLib.q?'Tout est à jour':'Aucun document trouvé')+'</h3>'+(dsLib.q?action('clear:dsLibQ','Effacer la recherche','sbtn'):action('dsLibClear','Réinitialiser','sbtn'))+'</div>':
 '<div class="dsLibTable"><table><thead><tr><th>'+list.length+' document'+(list.length>1?'s':'')+'</th><th>Dossier</th><th>État</th><th>Format</th><th>Date</th><th></th></tr></thead><tbody>'+
 list.slice(dsLib.page*size,(dsLib.page+1)*size).map(d=>{
 const key=dsDocKey6(d.ref,d),k=d.need?'replace':d.status==='Acceptée'?'ready':d.status==='Reçue'?'review':'sent';
 const origin=esc(getCase(d.ref).country)+' · <bdi>'+esc(d.ref)+'</bdi>';
 const docMain=(d.missing?'<i>'+icon('FilePlus2',22)+'</i>':paper(d.name,38))+'<span><b>'+esc(d.title)+'</b><small>'+esc(d.name||'À ajouter')+'</small></span>';
 const td1=action(d.missing?'reprompt:'+d.ref:'dsOpen:'+key,docMain,'dsFileBtn'+(d.missing?' dsMissing':''));
 const td2=action('case:'+d.ref,'<span><b>'+esc(d.owner)+'</b><small>'+origin+'</small></span>'+icon('ArrowUpRight',16),'dsFileBtn');
 const tag=icon(d.missing?'FilePlus2':d.status==='Acceptée'?'CircleCheck':d.status==='Décision'?'FileText':d.status==='Archivée'?'Archive':d.status==='En attente'?'Hourglass':stage[k].sign,17)+d.status;
 const td3=d.need?action('reprompt:'+d.ref,tag+icon('ChevronRight',15),'queueState dsFix'):'<span class="queueState">'+tag+'</span>';
 const bytes=d.bytes??d.size;
 const sizeText=Number.isFinite(bytes)&&bytes>=0?translate3(Math.ceil(bytes/1024)+' Ko'):'—';
 const td4=d.missing?'—':esc(d.name.split('.').pop().toUpperCase())+' · '+esc(sizeText);
 const label=[translate3('Télécharger'),translate3(d.title||'Document'),d.owner,d.ref,d.name].join(' · ');
 const td6=d.missing?'':ib('dsDownload:'+key,'Download',label,19);
 return '<tr><td>'+td1+'</td><td>'+td2+'</td><td style="'+tones(k)+'">'+td3+'</td><td>'+td4+'</td><td>'+when(d.day)+'</td><td>'+td6+'</td></tr>'}).join('')+'</tbody></table></div>'+dsPages(list.length,dsLib.page,'dsLibPage',size)
}
document.addEventListener('input',e=>{
 if(!(e.target instanceof HTMLInputElement))return;
 if(e.target.id==='dsLibQ'){dsLib.q=e.target.value;dsLib.page=0;dsLibRender()}
 if(e.target.hasAttribute('data-dsbox')){const ref=e.target.dataset.dsbox;e.target.checked?dsSel.add(ref):dsSel.delete(ref);dsSelection()}
});
function onDeskAction(b,a,v,inside){
 if(a==='menu'&&v==='dest'&&route==='cases'){dsCountry34(b);return true}
 if(a==='go'&&v==='cases'){
  if(route==='cases'&&b.closest('.topnav'))return true;
  if(route!=='cases'){capture33();prevView=route}
  if(!b.closest('.topnav')){filters=newState();chosen='';dsPage=0;dsMulti=false;dsSel.clear();dsBatch=false}
 }
 if(a==='range'&&route==='cases'){if(popup)closePop(false,true);openRangeCalendar(b,{from:filters.from,to:filters.to,onSelect:(from,to)=>{filters.from=from;filters.to=to;restartCases()}});return true}
 if((a==='caseStatus'||a==='order')&&route==='cases'){
 if(anchor===b){closePop(true);return true}
 const order=a==='order',opts=order?orderOpts:statusOpts,sel=order?caseOrder:filters.status,pool=filterList({...filters,scope:'all'});
 let content=Object.entries(opts).map(([k,label])=>action((order?'setorder:':'status:')+k,
 (k!=='all'&&!order?'<i style="color:'+stage[k].tone+'">'+icon(stage[k].sign,18)+'</i>':'')+'<span>'+label+'</span>'+(order?'':'<small>'+pool.filter(r=>dsStatus6(r,k)).length+'</small>')+(k===sel?icon('Check',17):''),'pick chooseItem'+(k===sel?' selected':''))).join('');
 pop(b,a,content,order?257:307);return true
 }
 if(a==='dsScope'&&route==='cases'&&['all','active','todo'].includes(v)){
   // The three tabs are shortcuts across statuses. Retain search, destination and dates.
   filters.scope=v;filters.status='all';restartCases();return true
 }
 if((a==='setorder'||a==='status')&&route==='cases'){
   closePop(true,true);
   if(a==='setorder'){
     const previous=prefs3.sort;
     prefs3.sort=caseOrder=v;
     persistPreferences().catch(e=>{
       if(prefs3.sort===v){prefs3.sort=previous;caseOrder=previous||'recent';if(route==='cases')updateTable(true)}
       reportFailure(e)
     })
   }else{
     filters.status=v;
     if(v!=='all')filters.scope='all'
   }
   restartCases();return true
 }
 if(a==='returnHome'){go('home');window.scrollTo(0,homeScroll);return true}
 if(a==='pick'&&route==='cases'){
   const record=getCase(v);
   if(!record||!ordered().includes(record)){updateTable(true);unavailableLink();return true}
   if(v!==chosen)selectRecord(v,false);
   selectedLink('cases',record.id);return true
 }
 if(a==='jumpFiles'){
 closePop(true,true);filesExpanded=true;
 const files=q('.rfiles');files.setAttribute('aria-expanded','true');q('.docpile').hidden=false;
 files.focus({preventScroll:true});id('record').scrollTo({top:id('record').scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return true
 }
 if(a==='files'&&route==='cases'){filesExpanded=!filesExpanded;b.setAttribute('aria-expanded',String(filesExpanded));q('.docpile').hidden=!filesExpanded;return true}
 if(a==='rowmenu'&&route==='cases'){dsRowMenu(b,getCase(v));return true}
 if(a==='resetFilters'&&route==='cases'){filters=newState();restartCases();dsFocus34(id('caseSearch'));return true}
 if(!a.startsWith('ds')&&a!=='reprompt')return false;
 if(inside)closePop(true,true);
 const r=v?getCase(v.split('_')[0]):null;
 switch(a){
 case 'dsHelp':helpContact3(r.ref);break;
 case 'dsFilters':dsFilterPanel();break;
 case 'dsApply':{const write=id('keep36')?.checked;filters.scope=id('dsScope').value;filters.filed=id('dsField').value==='filed';prefs3.density=id('dsDensity').value;if(write)rememberView36();closeDrawer(false);restartCases();if(write)toast('Vue enregistrée pour cette session');break}
 case 'dsClear':filters=newState();closeDrawer(false);restartCases();dsFocus34(id('caseSearch'));break;
 case 'dsMode':dsMulti=!dsMulti;dsSel.clear();updateTable(true);break;
 case 'dsSelectPage':{
  const boxes=qa('[data-dsbox]'),select=boxes.some(c=>!c.checked);
  boxes.forEach(c=>{c.checked=select;select?dsSel.add(c.dataset.dsbox):dsSel.delete(c.dataset.dsbox)});dsSelection();break}
 case 'dsExport':{
  const records=ordered().filter(r=>dsSel.has(r.ref));
  if(records.length)csv3('ESSAFARIA-dossiers.csv',[['Référence','Voyageur','Destination','Visa','Statut','Net payé DZD','Dernière activité'],...records.map(r=>[r.ref,r.name,r.country,r.program,dsLabel(r),dsNet6(r)??'',r.day])]);break}
 case 'dsPage':case 'dsStep':{
  const l=ordered();const entry=l[a==='dsPage'?Number(v)*dsPageSize:l.findIndex(r=>r.ref===chosen)+Number(v)];
  if(entry){chosen=entry.ref;updateTable(a==='dsStep');selectedLink('cases',entry.id);
   if(keyMode)dsFocus34(a==='dsStep'?q('[data-do="dsStep:'+v+'"]:enabled')||q('.rtools .ico-btn:enabled'):q('.queueRow[aria-pressed=true]'))
  }break}
 case 'dsHistory':dsHistory(r);break;
 case 'dsIdentity':dsIdentity(r);break;
 case 'dsRepeat':case 'dsResume':{
  const person=dsPerson(r),offer=live.offers.find(o=>o.id===r.visaId);
  const opts={personId:person.archived?undefined:person.id,draftRef:a==='dsResume'?r.ref:undefined};
  const draft=opts.draftRef&&drafts36().find(d=>d.draftRef===opts.draftRef);
  if(draft)launch3(draft.country,{...opts,resume:true,id36:draft.id36});
  else if(offer)launch3(offer.country,{...opts,program:offer.name});
  else choose3({...opts,retired:true});
  break}
 case 'dsMoney':dsMoney(r);break;
 case 'dsCancel':dsCancel(r);break;
 case 'dsKeep34':dsMemo34(r).reason='';closeDrawer();break;
 case 'dsConfirmCancel':dsAnnul(r);break;
 case 'reprompt':dsRequest(r);break;
 case 'dsAddAll35':id('dsFiles35')?.click();break;
 case 'dsPickFile34':id('dsFile34-'+v)?.click();break;
 case 'dsRemove':{
  const person=getCase(b.closest('.dsReplace34').dataset.ref);if(!person)break;
  if(b.closest('.dsReplace34').dataset.requests!==person.needs.map(x=>x.id).join('/')){dsRequest(person);break}
  const req=dsNeeds(person)[+v],memo=dsMemo34(person);
  if(!req)break;
  if(memo.files.has(req.id)){
   memo.files.delete(req.id);
   dsRequestSync34(person,+v);
  }else if(person.fileMeta[req.at]){
   dsBatch=!!id('dsBatch')?.checked;
   openAttachment(person.fileMeta[req.at]);
   q('.sheet',overlay).insertAdjacentHTML('beforeend',action('reprompt:'+person.ref,icon('ArrowLeft',17)+'Retour aux pièces','sbtn'));
   q('.sheet [data-do=close]',overlay).dataset.do='reprompt:'+person.ref;
  }else{
   const hint=id('dsLocal34');
   hint.textContent=translate3('PDF, JPG, PNG, WebP, DOC ou DOCX · 2 Mo par fichier.');
   dsRefresh34(hint)
  }
  break}
 case 'dsVersions':dsPopup('Versions précédentes',r,dsFiles(r).filter(x=>String(x.slot)[0]==='v').map(d=>dsDocument(r,d)).join(''));break;
 case 'dsOpen':case 'dsDownload':{
  const d=dsResolveDoc6(v);
  if(d){if(a==='dsOpen')dsPreview35(d);else openAttachment(d,false)}break}
 case 'dsLibFilter':{
  if(anchor===b){closePop(true);break}
  pop(b,'docstates',['all','fix',...dsStates].map(k=>option('dsLibStatus:'+k,k===dsLib.status?'Check':'',k==='all'?'Tous les états':k==='fix'?'À traiter':k)).join(''),245);break}
 case 'dsLibStatus':dsLib.status=v;dsLib.page=0;dsLibRender();if(keyMode)(q('[aria-pressed=true]',id('docTabs33'))||q('[data-do=dsLibFilter]')).focus({preventScroll:true});break;
 case 'dsLibClear':dsLib={page:0,status:'all',q:''};renderLibrary();break;
 case 'dsLibPage':dsLib.page=Number(v);dsLibRender();window.scrollTo(0,0);if(keyMode)dsFocus34(q('#dsLibrary .dsFileBtn'));break;
 default:return false
 }
 return true
}
window.extraTranslations3=(window.extraTranslations3||'')+`
La demande de pièce a changé. Vérifiez les fichiers.|The document request has changed. Check the files.|تغير طلب الوثائق. تحقق من الملفات.
Ce fichier dépasse 2 Mo. Choisissez une copie plus légère.|This file exceeds 2 MB. Choose a smaller copy.|يتجاوز حجم الملف 2 ميغابايت. اختر نسخة أصغر.
Format non accepté. Choisissez un PDF, JPG, PNG, WebP, DOC ou DOCX.|Unsupported format. Choose a PDF, JPG, PNG, WebP, DOC or DOCX file.|صيغة غير مدعومة. اختر ملف PDF أو JPG أو PNG أو WebP أو DOC أو DOCX.
Ajout indisponible pour cette pièce. Contactez notre équipe.|This document cannot be uploaded here. Contact our team.|لا يمكن إرفاق هذه الوثيقة هنا. تواصل مع فريقنا.
Rubrique|Document type|نوع الوثيقة
J’ai vérifié la rubrique de chaque fichier.|I checked the document type for each file.|تحققت من نوع الوثيقة لكل ملف.
Vérifiez les rubriques. Choisir une rubrique déjà remplie échange les fichiers.|Check the document types. Selecting a filled slot swaps the two files.|تحقق من أنواع الوثائق. اختيار خانة مشغولة يبدّل الملفين.
Aucune pièce à fournir pour le moment.|No documents are needed right now.|لا توجد وثائق مطلوبة حاليًا.
La liste a changé. Vérifiez le document avant de le rouvrir.|The list has changed. Check the document before opening it again.|تغيّرت القائمة. راجع الوثيقة قبل فتحها مجددًا.
Approuvé · fichier à venir|Approved · file pending|مقبول · الملف قيد التحضير
Le fichier sera disponible ici dès sa réception.|The file will be available here once received.|سيظهر الملف هنا فور استلامه.
Sélection ajustée aux filtres actifs|Selection updated for current filters|تم تحديث التحديد حسب الفلاتر
À ajouter|To add|مطلوب
En attente|Pending|قيد الانتظار
ESSAFARIA examine votre demande. Le remboursement reste à confirmer.|ESSAFARIA is reviewing your request. The refund is pending approval.|طلبك قيد المراجعة لدى أسفارية. استرجاع المبلغ رهن الموافقة.
Remboursé intégralement|Fully refunded|تم الاسترداد بالكامل
Net payé|Net paid|الصافي المدفوع
Écrire à ESSAFARIA|Contact ESSAFARIA|مراسلة أسفارية
mouvement antérieur au relevé|transaction before this statement|عملية سابقة لفترة الكشف
Jours calendaires écoulés|Elapsed calendar days|الأيام التقويمية المنقضية
Durée en jours calendaires|Total calendar days|المدة بالأيام التقويمية
Vérification reprise|Review resumed|استئناف المراجعة
`;
window.extraTranslations3+=`
Hors filtre, exclus du CSV|Outside filter, excluded from CSV|خارج التصفية وملف CSV
Exporter la sélection visible|Export visible selection|تصدير التحديد الظاهر
Rechercher un pays|Find a country|البحث عن بلد
Toutes les destinations|All destinations|كل الوجهات
Aucune destination trouvée.|No destination found.|لم يتم العثور على وجهة.
Transmettre la pièce|Submit document|إرسال الوثيقة
Choisir un fichier|Choose file|اختيار ملف
Ajoutez un fichier à la fois.|Add one file at a time.|أضف ملفًا واحدًا في كل مرة.
Ce fichier est vide. Choisissez-en un autre.|This file is empty. Choose another one.|هذا الملف فارغ. اختر ملفًا آخر.
Pièce reçue|Document received|تم استلام الوثيقة
pièce reçue|document received|تم استلام الوثيقة
une autre est demandée|one more is needed|تبقت وثيقة أخرى
ESSAFARIA reprend la vérification|ESSAFARIA will resume its review|تستأنف أسفارية المراجعة
Annulation acceptée et remboursement effectué|Cancellation approved and payment refunded|تم قبول الإلغاء ورد المبلغ
Demande d’annulation refusée|Cancellation request declined|تم رفض طلب الإلغاء
Annulation demandée|Cancellation requested|تم طلب الإلغاء
Billet d’avion à remplacer|Flight ticket to replace|يلزم استبدال تذكرة الطائرة
Passeport à remplacer|Passport to replace|يلزم استبدال جواز السفر
Invitation à ajouter|Invitation needed|مطلوب إرفاق الدعوة
Passeport et invitation demandés par ESSAFARIA.|ESSAFARIA needs the passport and invitation.|تطلب أسفارية جواز السفر والدعوة.
Nouvelles pièces reçues|New documents received|تم استلام الوثائق الجديدة
L’équipe ESSAFARIA reprend la vérification.|ESSAFARIA is resuming its review.|يستأنف فريق أسفارية المراجعة.
`;
function dsPreview35(d,step=1){
 if(!d||!d.name)return;
 const lib=route==='docs',older=String(d.slot).startsWith('v');
 const list=(lib?dsLibFiltered35():dsFiles(getCase(d.ref)).filter(x=>older?String(x.slot).startsWith('v'):typeof x.slot==='number')).filter(x=>x.name);
 const i=list.findIndex(a=>a.ref===d.ref&&a.slot===d.slot);
 const zoomed=!!q('.sample3.big',overlay);
 openAttachment(d);
 if(lib){
  const host=q('.sheet',overlay);
  host.insertAdjacentHTML('beforeend','<div class="openFile36">'+action('case:'+d.ref,icon('Folder',17)+'<span>Ouvrir le dossier</span>','sbtn')+action(d.need?'reprompt:'+d.ref:'quickMsg35:'+d.ref,icon(d.need?'Upload':'MessageSquareText',17)+'<span>'+(d.need?'Compléter':'Écrire à ESSAFARIA')+'</span>','sbtn')+'</div>');
 }

 if(zoomed)q('.sample3',overlay).classList.add('big');
 if(i<0||list.length<2)return;
 const wrap=q('.paperWrap3',overlay);
 const control=(delta,label)=>'<button class="ico-btn" data-step="'+delta+'" aria-label="'+label+'" title="'+label+'" '+(list[i+delta]?'':'disabled')+'>'+icon(delta===1?'ChevronRight':'ChevronLeft',17)+'</button>';
 wrap.insertAdjacentHTML('beforebegin','<div class="dsBrowse35"><b dir="auto">'+esc(d.owner)+'</b>'+control(-1,'Document précédent')+'<span dir="ltr" aria-live="polite">'+(i+1)+' / '+list.length+'</span>'+control(1,'Document suivant')+'</div>');
 const bar=q('.dsBrowse35',overlay),dir=document.documentElement.dir==='rtl'?-1:1;
 const btn=delta=>/** @type {HTMLButtonElement} */(q('[data-step="'+delta+'"]',bar));
 for(const delta of [-1,1])btn(delta).onclick=()=>{
  const target=list[i+delta];
  if(target)dsPreview35(dsResolveDoc6(dsDocKey6(target.ref,target)),delta)
 };
 bar.parentElement.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  if(q('.sample3.big',overlay)&&e.target instanceof Node&&wrap.contains(e.target))return;
  e.preventDefault();btn(e.key==='ArrowLeft'?-dir:dir).click()
 });
 if(keyMode)dsFocus34(btn(btn(step).disabled?-step:step))
}
window.extraTranslations3+='\nDocument précédent|Previous document|الوثيقة السابقة\nDocument suivant|Next document|الوثيقة التالية\nJoindre en lot|Attach together|إرفاق دفعة واحدة\nInverser|Swap|تبديل\nVérifiez l’ordre des fichiers.|Check the order of the files.|تحقق من ترتيب الملفات.\nSélectionnez une pièce par emplacement libre.|Select one file per empty slot.|اختر ملفًا واحدًا لكل خانة فارغة.\n';

;
