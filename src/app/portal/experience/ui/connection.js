// All writes are explicit, authenticated POSTs. A message, file or payment is
// never reported as accepted on a network error or a rejected response.
let leavingPortal=false,latestRefresh=0;
function endSession(expired=true){
  if(leavingPortal)return;
  leavingPortal=true;
  document.body.replaceChildren();
  location.replace('/login'+(expired?'?reason=session-expired':''));
}
function dataForm(values){
  const body=new FormData();
  for(const [key,value] of Object.entries(values)){
    for(const entry of Array.isArray(value)?value:[value])if(entry!=null)body.append(key,entry);
  }
  return body;
}
// Bound both headers and body. A timeout says nothing about whether the
// server committed a write. Only an explicit receipt check may decide that.
/** @template T @param {(signal: AbortSignal)=>Promise<T>} run @returns {Promise<T>} */
async function withDeadline(run,ms=45000){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),ms);
  try{return await run(controller.signal)}
  catch(error){
    if(controller.signal.aborted)throw Object.assign(new Error('TIMEOUT'),{code:'TIMEOUT'});
    if(error instanceof TypeError&&!('code' in error))throw Object.assign(error,{code:'NETWORK'});
    throw error;
  }finally{clearTimeout(timer)}
}
/** @param {string} path @param {BodyInit} body @param {Record<string,string>} [headers] */
function post(path,body,headers={}){
  return withDeadline(signal=>sendPortalRequest(path,body,headers,signal),path==='/api/agency/groups'?90000:45000);
}
/** @param {string} path @param {BodyInit} body @param {Record<string,string>} headers @param {AbortSignal} signal */
async function sendPortalRequest(path,body,headers,signal){
  const response=await fetch(path,{method:'POST',signal,body,headers:{...headers,'x-panorama-scope':live.scope},credentials:'same-origin',cache:'no-store',redirect:'error'});
  const result=await response.json().catch(()=>null);
  if(response.status===401||result?.code==='SESSION_CHANGED'||result?.code==='UNAUTHENTICATED'){
    endSession();throw Object.assign(new Error('SESSION_CHANGED'),{code:'SESSION_CHANGED',status:401});
  }
  if(!response.ok||!result||result.error){
    const code=result?.code||(response.status===429?'RATE_LIMITED':response.status===413?'FILE_TOO_LARGE':'UNAVAILABLE');
    throw Object.assign(new Error(code),{code,status:response.status,feedback:typeof result?.error==='string'?result.error:''});
  }
  return result;
}
function jsonPost(path,values){
  return post(path,JSON.stringify(values),{'Content-Type':'application/json'});
}
/** @param {PanoramaActionName} action @param {Record<string,unknown>} [fields] */
function operation(action,fields={}){
  return post('/portal/experience/operations',dataForm({...fields,action}));
}
/** @param {PanoramaError} e */
function failureText(e){
  if(e?.code?.startsWith('STORAGE_'))return 'Stockage indisponible. Vérifiez vos documents avant de réessayer.';
  if(e?.status>=500||['INTERNAL','SERVICE_UNAVAILABLE','UNAVAILABLE'].includes(e?.code))
    return 'Service indisponible. Vérifiez le résultat avant de réessayer.';
  const labels={
    SESSION_CHANGED:'Session expirée. Reconnectez-vous.',
    UNAUTHENTICATED:'Session expirée. Reconnectez-vous.',
    OFFER_UNAVAILABLE:'Formule indisponible. Votre brouillon est conservé dans cet onglet.',
    NO_TRANSFER:'Aucun reçu trouvé. Vérifiez vos recharges avant de renvoyer la demande.',
    INVALID_RECEIPT:'Réception impossible à vérifier. Vérifiez le résultat avant de réessayer.',
    ATTEMPT_CHANGED:'Cette demande a changé. Vérifiez les informations saisies.',
    TIMEOUT:'Le serveur tarde à répondre. Vérifiez le résultat avant de réessayer.',
    NETWORK:'Connexion interrompue. Vérifiez le résultat avant de réessayer.',
    TRAVELLER_CHANGED:'La fiche a changé. Vérifiez ses informations.',TRAVELLER_DUPLICATE:'Ce voyageur existe déjà dans le carnet.',
    VAULT_CAPACITY:'L’espace de stockage du coffre est insuffisant.',
    RATE_LIMITED:'Patientez avant de réessayer.',FORBIDDEN:'Cette action nécessite un autre niveau d’accès.',
    VALIDATION:'Vérifiez les informations saisies.',INVALID_FILE:'Vérifiez le format et la taille du fichier.',
    FILE_TOO_LARGE:'Ce fichier dépasse 2 Mo.',UPLOAD_INVALID:'Vérifiez le format et la taille du fichier.',
    UPLOAD_CLOSED:'La demande de pièce est déjà traitée.',DUPLICATE:'Cette demande existe déjà.',
    NOT_FOUND:'Cet élément n’est plus disponible.',STALE:'Cette fiche a été modifiée. Rouvrez-la avant de continuer.',
  };
  return labels[e?.code]||'Impossible de confirmer cette opération. Vérifiez son état avant de réessayer.';
}
function reportFailure(e,field){
  const text=failureText(e);
  if(field?.isConnected){field.textContent=translate3(text);field.hidden=false;shake34(field)}
  else toast(text,'error');
}
// Coalesce requests in the same turn. Reads issued after an in-flight
// mutation never reuse an older response or overwrite a newer snapshot.
let queuedRead=null,readTail=Promise.resolve(),navigationTicket=0;
const loadingSections=new Map();
function validScope(data){
  if(!leavingPortal&&data.scope===live.scope)return;
  endSession();throw Object.assign(new Error('SESSION_CHANGED'),{code:'SESSION_CHANGED'});
}
function warnUnavailable(){
  if(live.unavailable?.length)toast('Certaines informations sont indisponibles. Nouvelle tentative automatique.','info');
}
/** @param {...PanoramaSection} parts @returns {Promise<void>} */
function refreshWorkspace(...parts){
  if(!parts.length)return Promise.resolve();
  latestRefresh++;
  if(!queuedRead){
    const fields=new Set();
    const promise=readTail.then(async()=>{
      queuedRead=null;
      if(leavingPortal)return;
      const fresh=await operation('parts',{parts:[...fields]});
      validScope(fresh);
      const missing=new Set(live.unavailable);
      for(const key of fields)missing.delete(key==='finance'?'banks':key);
      for(const key of fresh.unavailable||[])missing.add(key);
      const warn=missing.size>0&&!live.unavailable?.length;
      fresh.unavailable=[...missing];
      applyState(fresh);
      if(fresh.agency)window.syncVisaBalance35?.();
      if(fresh.finance)window.syncFinance?.();
      if(warn)warnUnavailable();
      head();
    });
    queuedRead={fields,promise};
    readTail=promise.catch(()=>{});
  }
  for(const part of parts)queuedRead.fields.add(part);
  return queuedRead.promise;
}
/** @param {{kind:string}[]} items @returns {PanoramaSection[]} */
function partsForNotices(items){
  /** @type {Set<PanoramaSection>} */
  const fields=new Set();
  for(const n of items){
    if(n.kind==='person')fields.add('people');
    else if(n.kind!=='wallet')fields.add('cases');
    if(n.kind==='message'&&live.messages)fields.add('messages');
    if(n.kind==='case'||n.kind==='wallet'){
      fields.add('agency');
      if(live.can.ledger&&!live.finance.deferred)fields.add('finance');
    }
    if(n.kind==='case')fields.add('people');
  }
  return [...fields];
}
/** @param {'messages'|'finance'} section @param {()=>void} resume */
function waitForSection(section,resume){
  const wallet=section==='finance';
  if(wallet?(!live.can.ledger||!live.finance.deferred):!!live.messages)return false;
  const ticket=++navigationTicket,from=route,layer=topLayer;
  if(!loadingSections.has(section)){
    const read=wallet?refreshWorkspace(section,'agency'):refreshWorkspace(section);
    loadingSections.set(section,read);
    read.then(()=>loadingSections.delete(section),()=>loadingSections.delete(section));
  }
  const current=()=>ticket===navigationTicket&&route===from&&layer===topLayer&&!leavingPortal;
  view.setAttribute('aria-busy','true');
  loadingSections.get(section).then(()=>{
    if(current())resume();
  }).catch(error=>{
    if(!current())return;
    if(!view.childElementCount)go('home');
    reportFailure(error);
  }).finally(()=>{if(!loadingSections.size)view.removeAttribute('aria-busy')});
  return true;
}
function redrawWorkspace(){
  if(route==='home')renderHome();
  if(route==='cases')updateTable(true);
  if(route==='docs')dsLibRender();
  if(route==='people')renderPeople();
  if(route==='wallet')renderWallet();
  if(route==='messages')renderMessages();
  if(route==='notices')renderNotices3();
}
function allowedFile(f){
  return f instanceof File&&f.size>0&&f.size<=2097152&&/\.(pdf|png|jpe?g|webp|docx?)$/i.test(f.name)
}
function openAttachment(file,preview=true){
  if(!file?.id)return;
  const address=file.url||'/api/documents/'+encodeURIComponent(file.id);
  if(!preview)return downloadAttachment(address,file);
  drawer('Aperçu du document',`<div class="paperWrap3"><div class="sample3" id="real-file"><h3>${esc(file.title||file.name)}</h3><p class="mini3" translate="no">${esc(file.name)}</p><p role="status">Chargement…</p></div></div><div class="between"><button class="sbtn" id="scale-file">${icon('ZoomIn',18)}Zoom</button><button class="btn primary" id="save-file">${icon('Download',18)}Télécharger</button></div>`);
  const host=id('real-file'),zoom=id('scale-file'),label=q('[role=status]',host);
  zoom.onclick=()=>host.classList.toggle('big');
  id('save-file').onclick=()=>downloadAttachment(address,file);
  const mime=file.mime;
  if(!['application/pdf','image/png','image/jpeg','image/webp'].includes(mime)){
    label.textContent='Téléchargez le fichier pour l’ouvrir.';zoom.hidden=true;return
  }
  verifiedAttachment(address,file,true).then(blob=>{
    if(!host.isConnected)return;
    const object=URL.createObjectURL(blob),pdf=mime==='application/pdf';
    const element=document.createElement(pdf?'iframe':'img');
    if(pdf){
      element.title=file.title||file.name;
      element.style.cssText='display:block;width:100%;height:52dvh;border:none';
      host.style.cssText='width:100%;max-width:100%;aspect-ratio:auto;padding:0;overflow:auto';
      zoom.onclick=()=>{host.classList.toggle('big');element.style.height=host.classList.contains('big')?'78dvh':'52dvh'};
    }else element.setAttribute('alt',file.title||file.name);
    element.src=object;
    host.replaceChildren(element);
    const dispose=new MutationObserver(()=>{if(!host.isConnected){dispose.disconnect();URL.revokeObjectURL(object)}});
    dispose.observe(overlay,{childList:true,subtree:true});
  }).catch(()=>{label.textContent='Aperçu indisponible. Vérifiez le document ou téléchargez-le.';zoom.hidden=true});
}
function verifiedAttachment(address,file,preview=false){
  return withDeadline(signal=>readPortalAttachment(address,file,preview,signal));
}
async function readPortalAttachment(address,file,preview,signal){
  if(!/^\/api\/(?:documents|agency\/travellers)\//.test(address))throw Error('path');
  const response=await fetch(address,{signal,cache:'no-store',redirect:'error',headers:{'x-panorama-scope':live.scope,'X-Document-Intent':preview?'preview':'download'}});
  if(response.status===401||response.status===409)endSession();
  if(!response.ok)throw Error('download');
  const blob=await response.blob();
  if(!blob.size||preview&&blob.type.split(';')[0]!==file.mime)throw Error('mime');
  if(file.mime==='application/pdf'&&await blob.slice(0,5).text()!=='%PDF-')throw Error('format');
  return blob;
}
async function downloadAttachment(address,file){
  try{
    const blob=await verifiedAttachment(address,file);
    save3(file.name,blob);toast('Téléchargement lancé');
  }catch{toast('Document indisponible. Réessayez.','error')}
}

function hasWork6(){
  return !!window.pendingClient6?.()||Array.from(dsScratch34.values()).some(m=>m.files.size||m.reason?.trim())
    ||!!window.drafts36?.().some(d=>d.keep)||Object.values(drafts3).some(v=>v?.trim())
    ||!!document.querySelector('input[type=file]')&&
       Array.from(document.querySelectorAll('input[type=file]')).some(f=>f instanceof HTMLInputElement&&f.files?.length);
}
function allowLeave6(){
  return !hasWork6()||window.confirm(translate3('Vos saisies non envoyées seront perdues. Quitter quand même ?'));
}
let compactFeed6=false,historyRead6=false,seenVersion6=0;
async function loadOlderNotices6(){
  if(!compactFeed6||historyRead6||route!=='notices')return;
  historyRead6=true;
  const version=seenVersion6;
  try{
    const data=await operation('notifications');
    if(leavingPortal||route!=='notices'||!compactFeed6||version!==seenVersion6)return;
    live.notices=data.notices;
    notice3=readNotices(live.notices);
    compactFeed6=false;
    syncNotices3();
    drawNotes3();
  }catch(e){if(!leavingPortal)reportFailure(e,null)}
  finally{historyRead6=false}
}
function observeSession(){
  window.addEventListener('beforeunload',event=>{
    if(leavingPortal||!hasWork6())return;
    event.preventDefault();
    event.returnValue=true;
  });
  let serverDay=live.today,trackingChanged=false,nextTouch=0,checking=false,allowedUntil=Infinity,absolute=false,noticesBusy=false;
  function flushChanges6(){
    if(!trackingChanged||leavingPortal||document.hidden||popup||topLayer||route==='visa'||
      document.activeElement?.matches('input,select,textarea,[contenteditable]'))return;
    redrawWorkspace();
    trackingChanged=false;
  }
  // Run after the click or key action has finished, never between mousedown and click.
  for(const event of ['click','keyup'])window.addEventListener(event,()=>{
    if(trackingChanged)setTimeout(flushChanges6,0);
  });
  async function check(){
    if(checking||leavingPortal)return;
    checking=true;
    try{
      /** @type {PanoramaSession|null} */
      const s=await withDeadline(async signal=>{
        const response=await fetch('/api/session',{signal,cache:'no-store',redirect:'error',headers:{'x-panorama-scope':live.scope}});
        if(response.status===401||response.status===409){endSession();return null}
        return response.ok?response.json():null;
      },12000);
      if(!s)return;
      if(!s.authenticated)return endSession();
      const end=Date.parse(s.absoluteExpiresAt),idle=Date.parse(s.idleDeadlineAt);
      const now=Date.parse(s.serverNow);
      if(![end,idle,now].every(Number.isFinite))return;
      serverDay=isoDay(s.serverNow);
      allowedUntil=Date.now()+Math.min(end,idle)-now;
      absolute=end<=idle;
      if(allowedUntil-Date.now()>300000)id('sessionWarning')?.remove();
    }catch{/* Keep the last confirmed expiry when temporarily offline. */}
    finally{checking=false}
  }
  async function activity(event){
    if(!event.isTrusted||Date.now()<nextTouch||document.hidden||leavingPortal)return;
    nextTouch=Date.now()+60000;
    try{
      const state=await operation('activity');
      if(!state.active)return endSession();
      await check();
    }catch{nextTouch=Date.now()+10000}
  }
  async function notices(){
    if(document.hidden||leavingPortal||noticesBusy)return;
    noticesBusy=true;
    try{
      const version=latestRefresh;
      // A failing feed must not prevent recovery of unrelated sections.
      // Session, permission, network and rate-limit errors end this poll.
      const seenVersion=seenVersion6;
      const compact=(compactFeed6||notice3.length>=100)&&route!=='notices'&&!live.unavailable?.includes('notices');
      const data=await (compact?operation('parts',{parts:['notices']}):operation('notifications')).catch(error=>{
        if(error?.status>=500)return null;
        throw error;
      });
      if(latestRefresh!==version||seenVersion6!==seenVersion)return;
      if(compact&&data){
        validScope(data);
        if(route==='notices')return;
      }
      const next=data?.notices?readNotices(data.notices):notice3;
      if(data&&next[0]?.id!==notice3[0]?.id&&next[0]&&!next[0].read&&prefs3.sound)ping3();
      const seen=new Set(notice3.map(n=>n.id));
      const parts=new Set(partsForNotices(next.filter(n=>!seen.has(n.id))));
      // Re-evaluate working-day deadlines after midnight, including tabs left open overnight.
      const day=serverDay;
      if(day&&day!==live.today)parts.add('cases');
      if(live.unavailable?.includes('contact'))parts.add('contact');
      if(live.unavailable?.includes('banks')&&live.can.ledger)parts.add('finance');
      if(parts.size)await refreshWorkspace(...parts);
      if(latestRefresh!==version+Number(parts.size>0))return;
      if(parts.has('cases')&&day&&day!==live.today){
        live.today=dsToday=day;
        trackingChanged=true;
      }
      if(data?.notices&&seenVersion===seenVersion6){
        const changed=route==='notices'&&(compactFeed6||next.length!==notice3.length||next.some((n,i)=>n.id!==notice3[i]?.id||n.read!==notice3[i]?.read));
        compactFeed6=compact;
        live.notices=data.notices;notice3=next;syncNotices3();
        if(changed)drawNotes3();
        live.unavailable=live.unavailable.filter(k=>k!=='notices');
      }
      if(compactFeed6&&route==='notices')void loadOlderNotices6();
      if(parts.size)trackingChanged=true;
      if(trackingChanged&&typeof syncActiveRoom6==='function'&&syncActiveRoom6()&&route==='messages')trackingChanged=false;
      flushChanges6();
    }catch{/* No synthetic feed. A later poll repeats the scoped read. */}
    finally{noticesBusy=false}
  }
  for(const name of ['pointerdown','keydown','touchstart'])window.addEventListener(name,activity,{capture:true,passive:true});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){check();notices()}});
  check();
  setInterval(()=>{if(!document.hidden)check()},60000);
  setInterval(notices,45000);
  setInterval(()=>{
    const remaining=allowedUntil-Date.now();
    if(remaining<=0)return endSession();
    flushChanges6();
    if(remaining>300000)return;
    const old=id('sessionWarning');
    const expiry=new Date(allowedUntil).toLocaleTimeString(prefs3.lang||'fr',{hour:'2-digit',minute:'2-digit',hour12:false});
    const key=expiry+'-'+absolute+'-'+prefs3.lang;
    if(old?.dataset.key===key)return;
    old?.remove();
    const warning=document.createElement('div');
    warning.id='sessionWarning';warning.setAttribute('role','alert');warning.className='shown';
    warning.style.cssText='position:fixed;inset:auto 1rem 1rem;z-index:10000;padding:14px;background:#102944;color:white;border-radius:12px;text-align:center';
    warning.dataset.key=key;
    warning.textContent=translate3('Fin de session à')+' '+expiry+'. '+translate3('Les saisies non envoyées seront perdues.')+' ';
    const button=document.createElement('button');
    button.className='sbtn';button.textContent=translate3(absolute?'Se reconnecter':'Rester connecté');
    button.onclick=async e=>{
      if(absolute){
        if(!allowLeave6())return;
        try{await operation('logout');endSession()}catch(error){if(!leavingPortal)reportFailure(error,null)}
        return;
      }
      nextTouch=0;await activity(e);
    };
    warning.append(button);document.body.append(warning);
  },1000);
}

if(typeof window!=='undefined')window.addTranslations3?.(`
Fin de session à|Session ends at|تنتهي الجلسة الساعة
Les saisies non envoyées seront perdues.|Unsent changes will be lost.|ستفقد البيانات التي لم ترسلها.
Vos saisies non envoyées seront perdues. Quitter quand même ?|Unsent changes will be lost. Leave anyway?|ستفقد البيانات التي لم ترسلها. هل تريد المغادرة؟
`);
