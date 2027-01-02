// Bind the Panorama presentation to this session. Customer data is retained in
// memory only. Closing a tab drops its unsubmitted work, just as in 03.6.
function makeCatalogue(offers) {
  const map=Object.create(null);
  for(const item of offers){
    (map[item.country]??=[]).push({...item,docs:item.requirements.map(d=>d.label),
      optional:item.requirements.filter(d=>!d.required).map(d=>d.label)});
  }
  return map;
}
function readPrefs(){
  const p=live.preferences;
  return {...p,nationality:nationalityName(p.nationality),
    favorites:p.favorites.map(id=>live.offers.find(o=>o.countryId===id)?.country).filter(Boolean)};
}
function nationalityName(code){return live.nationalities.find(n=>n[0]===code)?.[1]||code||''}
function nationalityInput(label){
  const row=live.nationalities.find(n=>n.includes(label));
  return row?.[prefs3.lang==='ar'?3:prefs3.lang==='en'?2:1]||label;
}
function nationalityCode(label){
  return live.nationalities.find(n=>n.includes(label))?.[0]||'';
}
function isoDay(value){
  if(!value)return '';
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Algiers',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
}
function timeOf(value){
  if(!value)return '';
  return new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Algiers',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value)).replace(':',' h ');
}
function shortDay(day){return day?when(day).replace(' '+live.today.slice(0,4),''):'—'}
function readTopups(finance){
  return finance.topups.map(t=>({...t,day:isoDay(t.at),amount:Number(t.amount),status:({PROCESSED:'credit',REJECTED:'reject',CANCELLED:'cancel'})[t.status]||'pending'}))
}
function readStories(){
  const byType={price:'Tarifs',duration:'Délais',requirements:'Documents',published:'Programmes',details:'Informations'};
  const changes=live.stories.map(c=>({...c,offer:live.offers.find(o=>o.id===c.id)})).filter(c=>c.offer);
  const source=changes.length?changes:live.offers.map(offer=>({offer,kind:'published'}));
  return source.map(({offer:o,at,kind,before,after})=>[
    at?shortDay(isoDay(at)):'Catalogue',byType[kind]||'Programmes',o.country,catalog3[o.country].findIndex(v=>v.id===o.id),
    o.name,o.desc||o.name,before,after
  ]);
}
function storyDelta(record,expanded=false){
  const [,type,,,,,a,b]=record;
  if(a==null||b==null)return expanded?'':'<span></span>';
  const value=s=>type==='Tarifs'&&Number.isFinite(+s)?money(+s):esc(s);
  return expanded?detail(type,value(a)+' → '+value(b)):'<span class="delta31"><s>'+value(a)+'</s> '+icon('ArrowRight',16)+' <b>'+value(b)+'</b></span>';
}
function readNotices(list){
  window.includeNoticeLabels?.(list);
  return list.map(n=>({...n,day:isoDay(n.at),time:timeOf(n.at)}));
}
function readCases(items){
  const byId=new Map(live.offers.map(v=>[v.id,v]));
  return items.map((r,i)=>{
    const seen=new Map(),versions=[],fileMeta=[],offer=byId.get(r.visaId);
    const official=r.files.find(f=>f.decision);
    const decision=official?{...official,name:official.filename,bytes:official.size,day:isoDay(official.at)}:null;
    for(const f of r.files){
      if(f.decision)continue;
      const file={...f,name:f.filename,bytes:f.size,day:isoDay(f.at)};
      if(f.item&&seen.has(f.item)&&seen.get(f.item)>f.version)versions.push(file);
      else {fileMeta.push(file);if(f.item)seen.set(f.item,f.version)}
    }
    let missing=fileMeta.length;
    const needs=r.needs.map(n=>{
      const at=fileMeta.findIndex(f=>f.item===n.item);
      return {...n,at:at<0?missing++:at};
    });
    const cancel=r.cancellations[0];
    return {...r,status:agencyStage(r),program:offer?.name||r.program,dsid:i+1,needs,decision,fileMeta,versions,
      activityMs:Date.parse(r.activity),sentMs:Date.parse(r.submitted||r.created),
      validFrom:decision?.validity?.from,validTo:decision?.validity?.until,
      files:fileMeta.map(d=>d.name),day:isoDay(r.activity),time:timeOf(r.activity),
      filed:isoDay(r.submitted||r.created),nationality:nationalityName(r.nationality),
      logs:[],originalDay:isoDay(r.created),originalStatus:agencyStage(r),
      cancelDay:isoDay(cancel?.date||cancel?.at),refund:Number(cancel?.refund||0),cancelReason:cancel?.reason||''};
  });
}
function favoriteIds(){
  return prefs3.favorites.map(name=>catalog3[name]?.[0]?.countryId).filter(Boolean)
}
function persistPreferences(){
  return operation('preferences',{nationality:nationalityCode(prefs3.nationality)||'DZ',density:prefs3.density,
    sort:prefs3.sort,sound:prefs3.sound,favorites:favoriteIds()})
}
function readInbox(){
  conv3=Object.create(null);waiting3=Object.create(null);
  const messages=new Map();
  for(const m of live.messages||[]){
    if(!messages.has(m.applicationId))messages.set(m.applicationId,[]);
    messages.get(m.applicationId).push(m);
  }
  for(const r of rows){
    const conversation=messages.get(r.id)||r.conversation;
    if(!conversation.length){if(drafts3[r.ref]||r.ref===msgId)conv3[r.ref]=[];continue}
    conv3[r.ref]=conversation.map(m=>[Number(m.agency),m.body,localDate({day:isoDay(m.at),time:timeOf(m.at)}),new Date(m.at).getTime()/60000,true,m.id,m.noticeId]);
    waiting3[r.ref]=!conversation.at(-1).agency;
  }
}
function applyState(data){
  Object.assign(live,data);
  if(data.cases){
    rows=readCases(live.cases);
    pruneScratch34();
  }
  if(data.cases||data.people){
    const byProfile=new Map();
    for(const r of rows){
      for(const key of new Set([r.personId,...(r.otherProfiles||[])])){
        if(!key)continue;
        if(!byProfile.has(key))byProfile.set(key,[]);
        byProfile.get(key).push(r.ref);
      }
    }
    people3=live.people.map(p=>({...p,nationality:nationalityName(p.nationality),vault:[],refs:byProfile.get(p.id)||[]}));
  }
  if(data.agency)account=Number(live.agency.balance);
  if(data.notices)notice3=readNotices(live.notices);
  if(data.cases||data.messages)readInbox();
}
// Read only the matches for a typed number, and discard superseded replies.
const searchInputs=new WeakMap();
async function waitPassport6(input){
  const state=searchInputs.get(input);
  if(!state)return true;
  if(state.text!==input.value)return false;
  if(!state.done)return true;
  return await state.done&&state.text===input.value&&state===searchInputs.get(input);
}
function searchPassport(input,render){
  const previous=searchInputs.get(input);
  if(previous?.text===input.value)return;
  clearTimeout(previous?.timer);
  previous?.settle?.(false);
  const state={text:input.value,ids:new Set()};
  searchInputs.set(input,state);
  const term=state.text.toUpperCase().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace(/\s+/g,'');
  if(!/^[A-Z0-9]{5,20}$/.test(term)||!/[0-9]/.test(term))return;
  state.done=new Promise(resolve=>{state.settle=resolve});
  state.timer=setTimeout(async()=>{
    if(!input.isConnected||input.value!==state.text)return state.settle(false);
    try{
      const reply=await operation('passportSearch',{term});
      if(input.isConnected&&input.value===state.text&&searchInputs.get(input)===state){
        state.ids=new Set(reply.matches);
        render();
        state.settle(true);
      }
    }catch{/* Keep local matches navigable by hand if offline. */}
    finally{state.settle(false)}
  },240);
}
function matchedPassport(key,term,record){
  const state=searchInputs.get(id(key));
  return !!state&&state.text===term&&state.ids.has(record.id);
}
let starting=true;
const paths={home:'/portal',cases:'/portal/applications',docs:'/portal/documents',people:'/portal/applicants',messages:'/portal/communications',
  visa:'/portal/applications/new',news:'/portal/catalogue-updates',profile:'/portal/profile',notices:'/portal/notifications',wallet:'/portal/wallet'};
// Keep only opaque record identifiers in the address. A form, search, file,
// passport or traveller name must not leak to a URL or to history.state.
function syncLocation(where){
  if(starting||!paths[where])return;
  const current=location.pathname+location.search+location.hash;
  if(current!==paths[where])history.pushState(null,'',paths[where]);
  if(where==='visa')linkVisa();
  document.title=(q('h1',view)?.textContent||'Panorama 03.6')+' · ESSAFARIA Visa OS';
}
function selectedLink(where,key,params={},state=null){
  if(starting||route!==where||!paths[where])return;
  const search=new URLSearchParams();
  for(const [name,value] of Object.entries(params))if(value)search.set(name,value);
  const url=paths[where]+(key?'/'+encodeURIComponent(key):'')+(search.size?'?'+search:'');
  if(location.pathname+location.search!==url||state&&state.draft!==history.state?.draft)history.replaceState(state,'',url)
}
function linkVisa(){
  if(starting||route!=='visa')return;
  const current=currentVisaSelection();
  if(!current)return;
  selectedLink('visa',null,{destination:catalog3[lastVisa]?.[0]?.countryId,
    programme:current.offer,mode:current.count>1?'group':null,size:current.count>1?current.count:null},
    {draft:current.id36});
}
function unavailableLink(){toast('Cet élément n’est plus disponible.','info')}
function openLocation(){
  starting=true;
  const sp=new URLSearchParams(location.search),key=location.pathname.split('/')[3];
  const target=Object.keys(paths).find(k=>location.pathname===paths[k]);
  const caseId=key||sp.get('selected')||sp.get('select')||sp.get('thread');
  const record=rows.find(r=>r.id===caseId);
  const matchId=target==='visa'?sp.get('traveller'):key||sp.get('person')||sp.get('traveller');
  const traveller=people3.find(p=>p.id===matchId);
  const tab=sp.get('tab'),query=(sp.get('q')||'').trim().slice(0,100);
  try{
    if(target==='visa'||sp.has('start')){
      const memo=drafts36().find(d=>d.id36===history.state?.draft);
      const destination=sp.get('countryId')||sp.get('country')||sp.get('destination');
      const programId=sp.get('visaTypeId')||sp.get('programme');
      const match=live.offers.find(o=>(!programId||programId===o.id)&&(!destination||o.countryId===destination||o.iso===destination));
      const group=live.can.groups&&(sp.get('mode')==='group'||sp.get('start')==='group');
      const opts={group,personId:traveller?.id};
      const size=Number(sp.get('size'));
      if(group&&Number.isInteger(size)&&size>=2&&size<=live.can.maxParty)opts.travellers32=size;
      const repeat=sp.get('repeatGroup');
      if(group&&repeat){
        const members=rows.filter(r=>r.groupId===repeat).sort((a,b)=>a.groupPosition-b.groupPosition);
        const people=members.map(r=>people3.find(p=>r.personId===p.id&&!p.archived));
        if(people.length>=2&&people.length<=live.can.maxParty&&people.every(Boolean)&&new Set(people).size===people.length){
          opts.identity34=people;opts.travellers32=people.length;
        }else opts.invalidGroup=true;
      }
      go('home');
      if(memo)launch3(memo.country,{resume:true,id36:memo.id36,draftRef:memo.draftRef});
      else if((programId||destination)&&match)launch3(match.country,{...opts,program:programId?match.name:undefined});
      else selectCountry3({...opts,retired:!!(programId||destination)});
      if(opts.invalidGroup||matchId&&!traveller)unavailableLink();
    }else if(target==='messages'){
      if(waitForSection('messages',openLocation))return;
      if(record)openThread3(record.ref);
      else{go('messages');if(sp.get('compose')==='1')compose3();else if(caseId)unavailableLink()}
    }else if(target==='cases'||location.pathname.startsWith(paths.cases+'/')){
      if(record){
        showCase(record.ref);
        if(tab==='activity')dsHistory(record);
        if(tab==='messages'||tab==='communications')thread35(record.ref);
        if(tab==='documents'){
          filesExpanded=true;updateTable(true);
          const wanted=location.hash.match(/^#request-([0-9a-f-]{36})$/)?.[1];
          const requests=dsNeeds(record);
          const direct=requests.findIndex(item=>item.id===wanted&&item.available);
          const idx=direct>=0?direct:requests.findIndex(item=>item.available);
          if(wanted&&idx>=0&&dsTodo(record)){
            if(direct<0)toast('La liste a changé. Voici les pièces encore attendues.','info');
            dsRequest(record);
            requestAnimationFrame(()=>q('[data-req-box="'+idx+'"] [data-do^="dsPickFile34:"]')?.focus())
          }else if(wanted){
            toast(requests.length?'Consultez le statut des pièces dans le dossier.':'Aucune pièce à déposer pour ce dossier.','info')
          }
        }
        if(location.hash==='#official-decision'&&record.decision){
          const action=q('.recState [data-do^="dsOpen:"]',id('record'));
          if(action){action.id='official-decision';action.focus()}
        }
      }else{
        const status=sp.get('status');
        if(query||status)filters={...newState(),search:query,status:rows.find(r=>r.code===status||r.status===status)?.status||'all'};
        go('cases');
        if(caseId)unavailableLink();
      }
    }else if(target==='people'||location.pathname.startsWith(paths.people+'/')){
      if(traveller)showPerson3(traveller.id,['vault','visas'].includes(tab)?tab:'history');
      else {go('people');if(matchId)unavailableLink()}
    }else if(target==='wallet'){
      if(!live.can.ledger)go('home');
      else if(waitForSection('finance',openLocation))return;
      else if(tab==='recharges'||tab==='topups')openRecharge33(sp.get('rq')||'');
      else{showTransactions(!tab&&/^WLT-\d{4}-\d{6}$/.test(query)?query:'');if(tab==='bank')openBank3()}
    }else if(location.pathname==='/portal/profile/marketing')profile3('prefs');
    else if(target==='profile')profile3(({agency:'agency',preferences:'prefs',language:'lang',support:'help'})[tab]||'me');
    else if(target==='docs'){
      dsLib={q:query,status:({ACTION:'fix',DECISIONS:'Décision'})[sp.get('status')]||'all',page:0};go('docs')
    }else go(target||'home');
  }finally{starting=false}
}
function connectWorkspace(){
  applyState(live);
  lastSeen3=rows.find(r=>r.submitted)?.ref||rows[0]?.ref||'';
  country=prefs3.favorites[0]||countries3[0]||'';
  resetDesk();resetClients3();
  document.body.dataset.density=prefs3.density;
  openLocation();
  applyLanguage3(live.preferences.lang);
  warnUnavailable();
  window.addEventListener('popstate',openLocation);
}
function handleLiveAction(button,a,v){
  if(a==="receiptLive"&&live.can.ledger){receiptFromCase(v);return true}
  if(!live.can.ledger&&(a==='go'&&v==='wallet'||['bank3','recharge3','cap35','dsMoney'].includes(a)))return true;
  return false;
}
boot();
observeSession();
