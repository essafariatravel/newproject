let lastRoom34='',caret34={};
let pinnedMsg31='',ma3='',msgMode3='Tous',msgSort3='Récents',drafts3={},waiting3={},conv3={},notSearch3='',notTab3='Toutes',notGroup3='Date',matchPos3=0;
/** @type {Set<string>} */
const sendingThreads=new Set();
/** @type {Map<string,{body:string;attempt:string}>} */
const pendingMessages=new Map();
function setNoticeRead(items,read){
 const changes=items.filter(item=>item.read!==read);
 if(!changes.length)return Promise.resolve();
 const ids=new Set(changes.map(n=>n.id));
 const draw=value=>{
  for(const n of notice3)if(ids.has(n.id))n.read=value;
  syncNotices3();
  if(route==='notices'&&id('noteList3'))drawNotes3()
 };
 draw(read);
 return operation('seen',{ids:[...ids],read}).catch(e=>{draw(!read);reportFailure(e);throw e})
}
async function sendToThread(button){
 const field=id('writeBody3'),ref=msgId,r=getCase(ref);
 const body=field?.value.trim();
 if(!live.can.post||!r||sendingThreads.has(ref)||!body)return;
 if(body.length<2)return toast('Saisissez au moins deux caractères.','info');
 const pending=pendingMessages.get(ref);
 const attempt=pending?.body===body?pending.attempt:crypto.randomUUID();
 pendingMessages.set(ref,{attempt,body});
 sendingThreads.add(ref);field.readOnly=true;button.disabled=true;
 try{
  let updated=false;
  try{
   const receipt=await operation('send',{id:r.id,body,attempt});
   if(receipt.messageId!==attempt)throw bookingError('INVALID_RECEIPT');
  }catch(error){
   if(error.status>=400&&error.status<500)throw error;
   await refreshWorkspace('messages','cases','notices');
   if(!conv3[ref]?.some(m=>m[5]===attempt))throw error;
   updated=true;
  }
  pendingMessages.delete(ref);
  if(drafts3[ref]?.trim()===body)drafts3[ref]='';
  delete caret34[ref];
  if(field.isConnected)field.value='';
  if(!updated)await refreshWorkspace('messages','cases','notices');
  if(msgId!==ref||!id('room3'))return;
  markThread3(ref);pinnedMsg31=ref;matchPos3=0;threads3();
  const log=id('threadflow3');if(log)log.scrollTop=log.scrollHeight;
  const sent=q('#threadflow3 .note3:last-child');
  if(sent)move34(sent,[{opacity:.5,transform:'translateY(9px) scale(.99)'},{opacity:1,transform:'none'}],230);
  focus34(id('writeBody3'))
 }catch(error){reportFailure(error)}
 finally{sendingThreads.delete(ref);field.readOnly=false;button.disabled=!field.value.trim()}
}


const latestMsg33=k=>{const log=conv3[k];return log.length?log[log.length-1][3]:(k===msgId||drafts3[k]?.trim()?Infinity:-Infinity)};
const bodyMsg33=message=>message[4]?message[1]:translate3(message[1]);

const visibleNotes3=()=>notice3.filter(n=>n.kind!=='wallet'||isAdmin3());
function syncNotices3(){let b=id('bellcount');if(!b)return;const n=visibleNotes3().filter(r=>!r.read).length;const prev=b.textContent;b.textContent=n>0?String(n):'';if(prev!==b.textContent&&prev)pulse34(b);b.parentElement.setAttribute('aria-label','Notifications · '+n+(n===1?' non lue':' non lues'))}
function markThread3(ref){
 const changes=notice3.filter(n=>n.ref===ref&&n.kind==='message'&&!n.read);
 const r=getCase(ref);if(!changes.length||!r)return;
 changes.forEach(n=>n.read=true);syncNotices3();
 jsonPost('/api/agency/cases/'+encodeURIComponent(r.id)+'/messages-read',{}).catch(error=>{
   changes.forEach(n=>n.read=false);syncNotices3();reportFailure(error)
 });
}
function focusReply(){
 const pane=q('.post3');
 if(pane&&pane.scrollWidth>pane.clientWidth){
  pane.scrollLeft=(document.dir==='rtl'?-1:1)*(pane.scrollWidth-pane.clientWidth);
  pane.scrollIntoView({block:'nearest'});
 }
 focus34(id('writeBody3'))
}
function openThread3(ref){if(waitForSection('messages',()=>openThread3(ref)))return;pinnedMsg31='';msgId=ref;msgMode3='Tous';ma3='';if(!conv3[ref])conv3[ref]=[];markThread3(ref);matchPos3=0;go('messages');selectedLink('messages',null,{thread:getCase(ref)?.id});focusReply()}
function threadList3(){
 const needle=refTerm34(ma3);
 const out=Object.keys(conv3).filter(k=>{
  const r=getCase(k);if(!r)return false;
  if(msgMode3==='Non lus'&&!hasUnread3(k)&&pinnedMsg31!==k)return false;
  if(msgMode3==='Brouillons'&&!drafts3[k]?.trim()&&pinnedMsg31!==k)return false;
  if(msgMode3==='À répondre'&&!waiting3[k]&&pinnedMsg31!==k)return false;
  return (pinnedMsg31===k)||!needle||norm([r.name,r.country,translate3(r.country),r.ref,drafts3[k],...conv3[k].map(bodyMsg33)].join(' ')).includes(needle)
 });
 return msgSort3==='Nom'?out.sort((a,b)=>getCase(a).name.localeCompare(getCase(b).name,'fr')):out.sort((a,b)=>latestMsg33(b)-latestMsg33(a))
}
function msgCount33(list=threadList3()){
 if(msgMode3==='À répondre'){
  const waiting=list.filter(k=>waiting3[k]).length;
  return waiting?waiting+' · '+translate3('À répondre'):'Réponses à jour'
 }
 if(msgMode3==='Brouillons'){
  const drafts=list.filter(k=>drafts3[k]?.trim()).length;
  return drafts?drafts+' · '+translate3(drafts===1?'Brouillon':'Brouillons'):'Aucun brouillon'
 }
 if(msgMode3==='Non lus'){
  const unread=list.filter(hasUnread3).length;
  return unread===0?'Tout est lu':unread===1?'1 non lu':unread+' '+translate3('non lus')
 }
 return list.length+' conversation'+(list.length>1?'s':'')
}
function excerpt33(k){
 const last=conv3[k].slice(-1)[0];
 return drafts3[k]?.trim()?translate3('Brouillon')+' · '+drafts3[k]:last?bodyMsg33(last):translate3('Nouvelle conversation')
}
// Limit the batch to what is actually visible. Keep the thread on screen after a reply.
function nextThread36(list){
 const test=msgMode3==='Non lus'?hasUnread3:msgMode3==='À répondre'?k=>waiting3[k]:msgMode3==='Brouillons'?k=>drafts3[k]?.trim():null;
 if(!test)return '';
 const i=list.indexOf(msgId);
 return list.slice(i+1).concat(list.slice(0,i)).find(k=>k!==msgId&&test(k))||''
}
function nextAction36(list){
 const next=nextThread36(list);
 if(!next)return '';
 const label=msgMode3==='Non lus'?'Message non lu suivant':msgMode3==='À répondre'?'Réponse suivante':'Brouillon suivant';
 return action('nextReply36:'+next,'<span>Suivant</span>'+icon('ArrowRight',16),'tiny nextThread36','title="'+esc(translate3(label)+' · '+getCase(next).name)+'" aria-label="'+esc(translate3(label)+' · '+getCase(next).name)+'"')
}
function canDownload36(r){return !!r?.decision&&r.status==='ready'&&!r.cancelPending}
function renderMessages(){
 view.innerHTML=H3('Messages','',B3('write3','Nouveau message','SquarePen','btn primary'))+`<div class="post3"><div class="postLeft3">${field3('searchMsg3','Voyageur, référence ou message',ma3)}<div id="msgfilters3"></div><div id="threads3"></div></div><div id="room3"></div></div>`;
 id('searchMsg3').oninput=()=>{ma3=id('searchMsg3').value;pinnedMsg31='';matchPos3=0;threads3()};threads3()
}
function threads3(){
 if(inlineThread35){room3();return}
 const list=threadList3();
 if(!list.includes(msgId)){msgId=list[0]||'';matchPos3=0}
 id('msgfilters3').innerHTML='<div class="chips3">'+['Tous','Non lus','À répondre','Brouillons'].map(k=>A3('msgfilter3:'+k,k,'','aria-pressed="'+(k===msgMode3)+'"')).join('')+'</div><div class="between mini3"><span id="msgCount33" aria-live="polite">'+msgCount33(list)+'</span>'+nextAction36(list)+A3('msgsort3',msgSort3+I3('ArrowDownWideNarrow',15),'tiny','aria-label="'+(msgSort3==='Nom'?'Trier par activité récente':'Trier par nom')+'"')+'</div>';
 const pane=id('threads3');
 pane.innerHTML=list.map(k=>{
  const r=getCase(k),last=conv3[k].slice(-1)[0],selected=k===msgId;
  const label='<span class="between"><strong>'+esc(r.name)+'</strong>'+(hasUnread3(k)?'<i class="dot3" role="img" aria-label="Message non lu"></i>':'')+'</span>';
  const meta='<small><span class="between"><span>'+esc(r.country)+' · '+esc(k)+'</span>'+(last?'<time>'+esc(last[2])+'</time>':'')+'</span></small>';
  return A3('openMsg3:'+k,label+meta+'<span class="excerpt3" dir="auto" translate="no">'+esc(excerpt33(k))+'</span>','thread3'+(selected?' selected3':''),selected?'aria-current="true"':'')
 }).join('')||'<p class="mini3">Aucune conversation pour cette vue.</p>';
 const selected=q('.selected3',pane);
 if(selected){
  const p=pane.getBoundingClientRect(),s=selected.getBoundingClientRect();
  if(s.top<p.top)pane.scrollTop+=s.top-p.top;
  else if(s.bottom>p.bottom)pane.scrollTop+=s.bottom-p.bottom
 }
 room3()
}
function room3(){
 const was=lastRoom34;lastRoom34=msgId;
 const prior=id('threadflow3');
 const scroll=was===msgId&&prior&&prior.scrollHeight-prior.clientHeight-prior.scrollTop>10?prior.scrollTop:null;
 const r=getCase(msgId),el=id('room3');
 if(!r){el.innerHTML='<div class="empty">'+B3('msgclear3','Toutes les conversations','MessagesSquare')+'</div>';return}
 let matchCount=0,highlight=s=>{let offset=0,ret='',needle=norm(ma3);if(!needle)return esc(s);while(offset<s.length){let i=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().indexOf(needle,offset);if(i<0)break;ret+=esc(s.slice(offset,i))+'<mark>'+esc(s.slice(i,i+needle.length))+'</mark>';offset=i+needle.length;matchCount++}return ret+esc(s.slice(offset))};
 let text=(conv3[msgId]||[]).map(m=>`<div class="note3 ${m[0]?'ours3':''}"><div translate="no" dir="auto">${highlight(bodyMsg33(m))}</div><small>${m[0]?'Votre agence':'ESSAFARIA'} · ${esc(m[2])}</small></div>`).join('');
 el.innerHTML=`<div class="between roomHead3"><div><h2>${esc(r.name)}</h2><p class="mini3">${esc(r.country)} · ${esc(msgId)} · ${stage[r.status].short}</p></div>${inlineThread35?'':'<span class="thread-index">'+ib('threadIndex','ArrowLeft','Messages',19)+'</span>'}<div class="row">${r.status==='replace'&&!r.cancelPending?B3('directDocs3:'+r.ref,'Compléter','FileUp','sbtn need3'):''}${canDownload36(r)?B3('msgVisa36:'+r.ref,'Télécharger le visa','Download','sbtn visa36'):''}${(inlineThread35&&route==='cases'&&chosen===msgId?'':B3('case:'+msgId,'Dossier','FolderOpen'))}</div></div>
 ${matchCount?'<div class="between mini3">'+matchCount+' résultat(s) '+B3('nextMatch3','Suivant','ArrowDown','tiny')+'</div>':''}
 <div id="threadflow3" role="log" aria-live="polite">${text||'<p class="mini3">Écrivez le premier message de ce dossier.</p>'}</div>
 <div class="writer3"><textarea id="writeBody3" dir="auto" maxlength="1500" placeholder="Écrire à ESSAFARIA…" aria-label="Écrire à ESSAFARIA">${esc(drafts3[msgId]||'')}</textarea>
 <div class="between"><div class="row">${B3('snippets3','Réponses rapides','Zap','tiny')}${ib('clearDraft3','Trash2','Effacer le brouillon',17)}</div><span class="mini3" id="draftText3" aria-live="polite"></span>${B3('sendMsg3','Envoyer','Send','btn primary')}</div></div>`;
 let f=id('writeBody3'),flow=id('threadflow3');flow.scrollTop=flow.scrollHeight;
 if(was&&was!==msgId)reveal34(el);
 const remember=()=>{caret34[r.ref]=[f.selectionStart,f.selectionEnd]};
 const write=()=>{
  const send=q('[data-do="sendMsg3"]'),del=q('[data-do="clearDraft3"]'),hint=id('draftText3'),left=1500-f.value.length;
  const wasDisabled=send.disabled;del.disabled=!f.value;send.disabled=!f.value.trim()||!live.can.post;
  if(wasDisabled&&!send.disabled)pulse34(send.firstElementChild);
  const txt=left<=120?f.value.length+' / 1 500':f.value.trim()?'Brouillon enregistré':'Ctrl + Entrée';
  if(hint.dataset.mode!==txt){hint.dataset.mode=txt;hint.textContent=txt;if(left>120)reveal34(hint,2)}
  hint.classList.toggle('limit34',left<=120);
  f.style.height='0px';f.style.height=Math.min(125,Math.max(innerHeight>=800?60:44,f.scrollHeight+2))+'px'
 };
 f.onblur=remember;f.onselect=remember;f.onclick=remember;f.onkeyup=remember;
 if(caret34[r.ref])f.setSelectionRange(caret34[r.ref][0],caret34[r.ref][1]);
 f.onfocus=()=>{pinnedMsg31=msgId;markThread3(r.ref);let dot=q('.selected3 .dot3');if(dot)dot.remove();if(id('msgCount33'))id('msgCount33').textContent=msgCount33()};
 f.oninput=()=>{remember();drafts3[r.ref]=f.value;write();let z=q('.selected3 .excerpt3');if(z)z.textContent=excerpt33(msgId);if(!inlineThread35&&msgMode3==='Brouillons'&&id('msgCount33')){const n=msgCount33();if(id('msgCount33').textContent!==n)id('msgCount33').textContent=n}};
 f.onkeydown=e=>{if(!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();q('[data-do="sendMsg3"]').click()}};write();
 if(matchCount)showMatch3();else flow.scrollTop=scroll===null?flow.scrollHeight:scroll
}
function showMatch3(){let list=qa('#threadflow3 mark');if(!list.length)return;list.forEach(n=>n.classList.remove('focus3'));let target=list[matchPos3%list.length];target.classList.add('focus3');target.scrollIntoView({block:'nearest',behavior:motion34.matches?'auto':'smooth'})}
function compose3(){
 modal3('Choisir un dossier',field3('recipient3','Nom ou référence')+'<div id="targets3" class="list3"></div>','picker3');
 let f=id('recipient3');f.oninput=()=>{id('targets3').innerHTML=rows.filter(r=>r.status!=='draft'&&norm(r.name+' '+r.ref+' '+r.country+' '+translate3(r.country)).includes(refTerm34(f.value))).map(r=>opt3('message:'+r.ref,r.name,'Folder',r.country+' · '+r.ref)).join('')||'<p>Aucun dossier.</p>'};f.oninput(new InputEvent('input'));f.focus();f.onkeydown=e=>listKeys3(e,'targets3')
}
const templates3=[['Suivi du dossier','Bonjour, pouvez-vous me préciser où en est ce dossier ? Merci.'],['Document remplacé','Bonjour, la pièce demandée vient d’être remplacée. Pourriez-vous confirmer sa réception ?'],['Délai indicatif','Bonjour, quel est le délai indicatif pour cette demande ?']];
const types3={case:['Dossiers','Folders'],doc:['Documents','Paperclip'],message:['Messages','MessageCircle'],wallet:['Portefeuille','Wallet'],catalog:['Actualités','Newspaper'],person:['Voyageurs','UsersRound']};
function bell3(){let inbox=visibleNotes3().slice().sort((a,b)=>Number(a.read)-Number(b.read)),distinct=inbox.filter((n,i)=>!n.ref||inbox.findIndex(m=>m.ref===n.ref)===i);const n=inbox.filter(x=>!x.read).length;return popTitle('Notifications',n+(n===1?' non lue':' non lues'))+'<hr>'+distinct.slice(0,4).map(n=>option('alert3:'+n.id,types3[n.kind][1],n.title,n.read?'':'<i class="dot3"></i>',(getCase(n.ref)?.name||types3[n.kind][0])+' · '+n.time)).join('')+'<hr>'+opt3('go:notices','Toutes les notifications','Bell')}
function noteScope36(){
 const term=refTerm34(notSearch3);
 return visibleNotes3().filter(n=>{
  if(notTab3==='Non lues'?n.read:notTab3!=='Toutes'&&n.kind!==notTab3)return false;
  const r=getCase(n.ref);
  return !term||norm([n.title,translate3(n.title),n.body,translate3(n.body||''),n.ref,r?.name,r?.country,translate3(r?.country||'')].join(' ')).includes(term)
 })
}
function visaLink36(n){
 const r=getCase(n.ref);
 if(n.kind!=='case'||!canDownload36(r))return '';
 return ib('noteVisa36:'+n.id,'Download',translate3('Télécharger le visa')+' · '+r.name,18)
}
function renderNotices3(){
 view.innerHTML=H3('Notifications','',`<div class="row">${B3('markall3','Tout marquer comme lu','CheckCheck')}</div>`)+`<div class="split3"><aside class="side3" id="noteTabs3"></aside><section class="detail3"><div class="between row">${field3('noteSearch3','Chercher une notification',notSearch3)}${B3('by3',notGroup3==='Date'?'Par date':'Par dossier','ListFilter')}${B3('sound3',prefs3.sound?'Son activé':'Son coupé',prefs3.sound?'Volume2':'VolumeX')}</div><div id="noteList3"></div></section></div>`;
 id('noteSearch3').oninput=()=>{notSearch3=id('noteSearch3').value;drawNotes3()};drawNotes3()
}
function drawNotes3(){
 const visible=visibleNotes3(),groups=['Toutes','Non lues',...Object.keys(types3).filter(k=>k!=='wallet'||isAdmin3())];
 if(!groups.includes(notTab3))notTab3='Toutes';
 const recs=noteScope36(),bulk=q('[data-do=markall3]');
 if(bulk){
  bulk.disabled=recs.every(n=>n.read);
  const narrowed=notSearch3.trim()||!['Toutes','Non lues'].includes(notTab3);
  bulk.innerHTML=icon('CheckCheck',18)+'<span>'+(narrowed?'Marquer les résultats comme lus':'Tout marquer comme lu')+'</span>'
 }
 id('noteTabs3').innerHTML=groups.map(k=>A3('noticeTab3:'+k,icon(types3[k]?types3[k][1]:k==='Toutes'?'Bell':'Mail',19)+(types3[k]?types3[k][0]:k)+'<span>'+visible.filter(n=>k==='Toutes'||(k==='Non lues'?!n.read:n.kind===k)).length+'</span>','','aria-pressed="'+(notTab3===k)+'"')).join('');
 let sections=Object.create(null);for(let n of recs){let key=notGroup3==='Date'?(n.day===live.today?'Aujourd’hui':when(n.day)):n.ref?(getCase(n.ref)?.name||types3[n.kind]?.[0]||'Agence')+' · '+n.ref:'Agence';if(!sections[key])sections[key]=[];sections[key].push(n)}
 id('noteList3').innerHTML=Object.entries(sections).map(([key,group])=>'<h3>'+esc(key)+'</h3>'+group.map(n=>`<div class="event3 ${n.read?'seen3':''}">${A3('alert3:'+n.id,icon(types3[n.kind][1],21)+'<span><strong>'+esc(n.title)+'</strong><small>'+esc([getCase(n.ref)?.name||'',n.body].filter((x,i,a)=>x&&a.indexOf(x)===i&&!(i===0&&a[1]?.startsWith(x+' · '))).join(' · '))+'</small></span>')}<time>${n.time}</time><div class="alertControls36">${visaLink36(n)}${ib('read3:'+n.id,n.read?'MailOpen':'Mail',n.read?'Marquer comme non lue':'Marquer comme lue',18)}</div></div>`).join('')).join('')||'<div class="empty noAlerts36"><p>'+(notTab3==='Non lues'&&!notSearch3?'Tout est lu':'Aucune notification dans cette vue.')+'</p>'+((notTab3!=='Toutes'||notSearch3)?B3('noteReset36','Toutes les notifications','Bell'):'')+'</div>'
}
function ping3(){try{let ac=new (window.AudioContext||window.webkitAudioContext)(),o=ac.createOscillator(),g=ac.createGain();o.frequency.value=660;o.connect(g);g.connect(ac.destination);g.gain.value=.045;g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.4);o.start();o.stop(ac.currentTime+.42);o.onended=()=>ac.close()}catch{}}
function comAction3(b,a,v,inside){
 if(!['threadIndex','nextReply36','msgVisa36','noteVisa36','noteReset36','directDocs3','openMsg3','write3','msgsort3','msgfilter3','msgclear3','clearDraft3','confirmClear3','sendMsg3','snippets3','tpl3','unread3','noticeTab3','by3','sound3','alert3','markall3','read3','nextMatch3'].includes(a))return false;
 if(inside)closePop(false,true);
 switch(a){
 case 'threadIndex':{
  const pane=q('.post3');if(!pane)break;
  pane.scrollLeft=0;focus34(q('#threads3 .selected3')||id('searchMsg3'));selectedLink('messages');break
 }
 case 'unread3':pinnedMsg31='';msgMode3='Non lus';ma3='';go('messages');break;
 case 'directDocs3':if(getCase(v)&&dsTodo(getCase(v)))dsRequest(getCase(v));break;
 case 'write3':compose3();break;
 case 'noteReset36':notSearch3='';notTab3='Toutes';id('noteSearch3').value='';drawNotes3();focus34(id('noteSearch3'),true);break;
 case 'msgVisa36':case 'noteVisa36':{
  const n=a==='noteVisa36'?visibleNotes3().find(n=>n.id===v):null;
  const r=getCase(n?n.ref:v);
  if(!canDownload36(r))break;
  const d=dsFiles(r).find(d=>d.slot==='d');if(!d)break;
  if(n){setNoticeRead([n],true).catch(()=>{});if(keyMode)focus34(q('[data-do="noteVisa36:'+n.id+'"]')||id('noteSearch3'),true)}
  else{pinnedMsg31=r.ref;markThread3(r.ref);if(!inlineThread35){q('.selected3 .dot3')?.remove();if(id('msgCount33'))id('msgCount33').textContent=msgCount33()}}
  openAttachment(d,false);break
 }
 case 'msgfilter3':if(msgMode3!==v){pinnedMsg31='';msgMode3=v;matchPos3=0;threads3()}break;
 case 'msgsort3':msgSort3=msgSort3==='Nom'?'Récents':'Nom';threads3();break;
 case 'nextReply36':case 'openMsg3':{
  if(v!==msgId||v!==pinnedMsg31){msgId=v;pinnedMsg31=v;markThread3(v);matchPos3=0;threads3();selectedLink('messages',null,{thread:getCase(v)?.id})}
  focusReply();break}
 case 'msgclear3':ma3='';msgMode3='Tous';renderMessages();focus34(id('searchMsg3'));break;
 case 'nextMatch3':matchPos3++;showMatch3();break;
 case 'clearDraft3':{
  const f=id('writeBody3'),old=f.value,ref=msgId;if(!old)break;
  let saved=caret34[ref]||[old.length,old.length];
  f.value='';f.dispatchEvent(new Event('input'));focus34(f);
  toast('Brouillon effacé','info',()=>{
   const box=id('writeBody3'),same=msgId===ref&&box;
   const current=drafts3[ref]||'';
   if(current.length+old.length+Number(!!current)>1500){
     modal3('Ancien brouillon','<textarea readonly class="field restoreMsg34">'+esc(old)+'</textarea><p class="mini3">La nouvelle réponse est conservée. Copiez le texte dont vous avez besoin.</p>'+B3('close','Fermer','Check','btn primary'));
     q('.restoreMsg34').select();return
   }
   drafts3[ref]=old+(current?'\n'+current:'');
   if(same){box.value=drafts3[ref];box.setSelectionRange(saved[0],saved[1]);box.dispatchEvent(new Event('input'));focus34(box)}else if(route==='messages')threads3()
  });break}
 case 'sendMsg3':sendToThread(b);break;

 case 'snippets3':pop(b,'templates',templates3.map(([label],i)=>option('tpl3:'+i,'MessageSquare',label)).join(''),285);break;
 case 'tpl3':{let f=id('writeBody3'),start=f.selectionStart,end=f.selectionEnd,before=f.value.slice(0,start),after=f.value.slice(end),template=translate3(templates3[v][1]),greeting=/^\s*(bonjour|hello|مرحب[ً]?ا[ً]?)[,،!.\s]*$/i.test(before);
 if(greeting){template=template.replace(/^(bonjour|hello|مرحب[ً]?ا[ً]?)[,،]\s*/i,'');if(!/[,،!.]/.test(before)) {start=before.trimEnd().length;before=before.slice(0,start);template=(prefs3.lang==='ar'?'، ':', ')+template}}
 let insert=(before&&!/\s$/.test(before)&&!/^[,،]/.test(template)?' ':'')+template+(after&&!/^\s/.test(after)?' ':'');if(before.length+insert.length+after.length>1500){toast('Réponse trop longue. Raccourcissez le message avant l’insertion.','error');f.focus();break}f.setRangeText(insert,start,end,'end');f.dispatchEvent(new Event('input'));f.focus();break}
 case 'sound3':prefs3.sound=!prefs3.sound;if(prefs3.sound)ping3();renderNotices3();
 persistPreferences().catch(e=>{prefs3.sound=!prefs3.sound;if(route==='notices')renderNotices3();reportFailure(e)});break;
 case 'by3':notGroup3=notGroup3==='Date'?'Dossier':'Date';renderNotices3();break;

 case 'noticeTab3':if(notTab3!==v){notTab3=v;drawNotes3();reveal34(id('noteList3'))}break;
 case 'markall3':{
 const items=noteScope36().filter(n=>!n.read);if(!items.length)break;
 const filtered=notSearch3.trim()||!['Toutes','Non lues'].includes(notTab3);
 setNoticeRead(items,true).then(()=>{
  if(keyMode&&route==='notices')focus34(id('noteSearch3'));
  toast(filtered?'Résultats marqués comme lus':'Toutes les notifications sont lues','success',()=>{setNoticeRead(items,false).catch(()=>{})})
 }).catch(()=>{});break}


 case 'read3':case 'alert3':{let n=notice3.find(n=>n.id===v);if(!n)break;
 if(a==='read3'){
 const others=qa('.event3'),from=others.indexOf(b.closest('.event3'));
 setNoticeRead([n],!n.read).catch(()=>{});
 const row=q('[data-do="read3:'+v+'"]');
 if(row)pulse34(q('svg',row));else if(keyMode){let all=qa('.event3 [data-do^="read3:"]');focus34(all[Math.min(from,all.length-1)]||id('noteSearch3'))}
 break}
 setNoticeRead([n],true).catch(()=>{});
 if(n.kind==='doc'&&getCase(n.ref)?.status==='replace'&&!getCase(n.ref).cancelPending){dsRequest(getCase(n.ref))}else if(n.kind==='message')thread35(n.ref);else if(n.kind==='wallet')openRecharge33(n.ref);
 else if(n.kind==='person'){if(people3.some(p=>p.id===n.profile))showPerson3(n.profile,'history');else{if(route==='notices')drawNotes3();toast('Ce profil a été regroupé. Retrouvez-le dans Voyageurs.','info')}}
 else if(n.kind==='catalog'){
  const story=stories3.findIndex(s=>s[4]===n.target);
  if(story<0){go('news');break}
  if(route==='notices')drawNotes3();
  story3(story)
 }else if(getCase(n.ref))showCase(n.ref);else go('notices');break}
 }return true
}

window.extraTranslations3=(window.extraTranslations3||'')+`
Tout est lu|All caught up|تمت قراءة جميع الرسائل
1 non lu|1 unread|رسالة واحدة غير مقروءة
non lus|unread|غير مقروءة
Trier par activité récente|Sort by most recent|الترتيب حسب أحدث نشاط
Trier par nom|Sort by name|الترتيب حسب الاسم
`;

// Navigate previews with arrow keys without marking a conversation as read.
document.addEventListener('keydown',e=>{
 if(!['messages','notices'].includes(route)||e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||popup||topLayer||q('.evcal'))return;
 const search=id(route==='messages'?'searchMsg3':'noteSearch3');
 if(!search||!(e.target instanceof Element))return;
 if(e.key==='/'&&!e.target.matches('textarea,input,select,[contenteditable]')){e.preventDefault();focus34(search,true);search.select();return}
 const rows=qa(route==='messages'?'#threads3 .thread3':'#noteList3 .event3 [data-do^="alert3:"]');
 const i=rows.findIndex(row=>row===e.target);
 if(i<0&&e.target!==search)return;
 if(e.key==='Escape'){
  e.preventDefault();focus34(search,true);
  if(search.value){search.value='';search.dispatchEvent(new Event('input',{bubbles:true}))}
  return
 }
 if(!rows.length)return;
 if(e.key==='Enter'&&e.target===search){
  e.preventDefault();const active=route==='messages'?q('#threads3 .selected3'):null;
  (active||rows[0]).click();return
 }
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){
  e.preventDefault();
  const step=e.key==='ArrowDown'?1:-1;
  const target=i<0?(step>0?rows[0]:rows[rows.length-1]):rows[i+step]||search;
  focus34(target,true)
 }
});
window.extraTranslations3+='\nTélécharger le visa|Download visa|تنزيل التأشيرة\n1 non lue|1 unread|إشعار واحد غير مقروء\nPar date|By date|حسب التاريخ\nPar dossier|By case|حسب الملف\nBrouillon suivant|Next draft|المسودة التالية\nRéponse suivante|Next message to answer|الرسالة التالية للرد\nRéponses à jour|All replies sent|تم الرد على جميع الرسائل\nAucun brouillon|No drafts|لا توجد مسودات\nMarquer les résultats comme lus|Mark results as read|تعليم النتائج كمقروءة\nRésultats marqués comme lus|Results marked as read|تم تعليم النتائج كمقروءة\n';

;
