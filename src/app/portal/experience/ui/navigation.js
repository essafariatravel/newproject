// Panorama 03.6 — navigation, focus and overlay behaviour.
const live=JSON.parse(document.getElementById("workspace-data").textContent);
document.getElementById("workspace-data").remove();
const catalog3=makeCatalogue(live.offers);
/** @template {string} K @param {K} x @returns {PanoramaId<K>} */
const id=x=>/** @type {PanoramaId<K>} */(document.getElementById(x));
/** @template {string} K @param {K} s @param {ParentNode} [el] @returns {PanoramaQuery<K>} */
const q=(s,el=document)=>/** @type {PanoramaQuery<K>} */(el.querySelector(s));
/** @template {string} K @param {K} s @param {ParentNode} [el] @returns {PanoramaQuery<K>[]} */
const qa=(s,el=document)=>/** @type {PanoramaQuery<K>[]} */(Array.from(el.querySelectorAll(s)));
const view=id('view'),fly=id('fly'),overlay=id('overlay');
/** @param {EventTarget|null} value @returns {value is HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement} */
function isFormControl(value){
 return value instanceof HTMLInputElement||value instanceof HTMLSelectElement||value instanceof HTMLTextAreaElement;
}
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]));
function icon(name,s=19){if(!icons[name])console.error('Icone inconnue '+name);return '<svg aria-hidden="true" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||'')+'</svg>'}
function money(n){return new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f/g,' ')+' DZD'}
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const when=iso=>new Date(iso+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'});
const states={review:'Documents en vérification',sent:'Demande envoyée',processing:'En traitement',replace:'Pièce à remplacer',ready:'Visa disponible'};
const programmes=Object.create(null), tariff=Object.create(null);

let rows,account,unread=true,route='home',country='',lastVisa='',heroTimer,alertTimer,anchor=null,popup='',currentCase='',lastFocus,topLayer='',activeMode='all',home=false;
const newState=()=>({search:'',status:'all',sort:'date',dir:-1,country:'',from:'',to:''});
let filters=newState(),homeFilters=newState();

const getCase=ref=>rows.find(r=>r.ref===ref);
const isRunning=r=>['sent','processing','review','embassy'].includes(r.status);
const stateLabel=r=>'<span class="state" data-state="'+r.status+'">'+states[r.status]+'</span>';
const action=(act,html,cls='',props='')=>'<button type="button" class="'+cls+'" data-do="'+esc(act)+'" '+props+'>'+html+'</button>';
const ib=(act,ic,label,sz=19)=>action(act,icon(ic,sz),'ico-btn','aria-label="'+esc(label)+'" title="'+esc(label)+'"');
const hint=(v)=>'<span class="muted">'+esc(v)+'</span>';
function go(where){
 navigationTicket++;
 if(where==='messages'&&waitForSection('messages',()=>go(where)))return;
 if(where==='wallet'&&waitForSection('finance',()=>go(where)))return;
 if(where!=='home'&&route==='home')homeScroll=scrollY;
 if(where!=='cases')recentReceipt35=null;
 const before=sectionStart34(),from=route;
 qa('.handover').forEach(el=>el.remove());if(where==='success'&&window.resetHome32)resetHome32();
 if(route==='cases'&&chosen&&where!=='cases')lastSeen3=chosen;
 if(route==='visa'&&where!=='visa'&&window.rememberVisa3)window.rememberVisa3();

 closePop();closeDrawer(false);clearTimeout(heroTimer);hideAlert34();if(window.dismissCalendar)window.dismissCalendar();route=where;
 head();view.classList.remove('arrive');document.body.dataset.route=where;window.scrollTo(0,0);
 if(where==='home')renderHome();if(where==='cases')renderCases();if(where==='wallet')renderWallet();
 if(window.route3)window.route3(where);if(where==='messages')renderMessages();if(where==='people')renderPeople();if(where==='visa')startVisa(lastVisa);
 enter34(from,before); syncLocation(where);
}
function toast(msg,kind='success',undo=null){showAlert34(String(msg),kind,undo)}
function pointCountry(p){if(id('panorama')&&countries3.includes(p))country=p}
function searchField(key,placeholder,val='',extra=''){
 return '<div class="find '+extra+(val?' filled':'')+'">'+icon('Search',19)+'<input type="text" autocomplete="off" id="'+key+'" aria-label="'+placeholder+'" placeholder="'+placeholder+'" value="'+esc(val)+'">'+action('clear:'+key,icon('X',16),'ico-btn','aria-label="Effacer la recherche" '+(val?'':'hidden'))+'</div>'
}
let openTimeout,drawerTimeout,draftDates={},msgId='';
function closePop(restore=false,live=false){
 clearTimeout(openTimeout);
 if(popup==='dates'&&window.dismissCalendar)window.dismissCalendar();
 if(anchor){anchor.setAttribute('aria-expanded','false');let tr=anchor.closest('tr');if(tr)tr.classList.remove('open');if(restore)anchor.focus({preventScroll:true})}
 popup='';anchor=null;fly.className='off';fly.setAttribute('aria-hidden','true');fly.style.pointerEvents='none';
 if(live)fly.innerHTML='';else openTimeout=setTimeout(()=>{fly.innerHTML=''},161)
}
function positionPop(){
 if(!anchor)return;let rect=anchor.getBoundingClientRect();
 let width=fly.offsetWidth,height=fly.offsetHeight;
 let left=(popup==='country'&&anchor.classList.contains('others'))||['more','dest'].includes(popup)?rect.left-15:rect.right-width;
 left=Math.min(innerWidth-width-12,Math.max(12,left));
 let below=rect.bottom+9,above=rect.top-height-9,top=below+height>innerHeight-12&&above>12?above:below;
 top=Math.max(12,Math.min(top,innerHeight-height-12));
 fly.style.left=left+'px';fly.style.top=top+'px';fly.style.setProperty('--ox',Math.max(5,Math.min(95,100*(rect.left+rect.width/2-left)/width))+'%');fly.style.setProperty('--oy',top<rect.top?'100%':'0%')
}
function pop(el,key,html,width=302){
 closePop(false,true);popup=key;anchor=el;el.setAttribute('aria-expanded','true');if(el.closest('tr'))el.closest('tr').classList.add('open');
 fly.style.width=width+'px';fly.style.pointerEvents='';fly.setAttribute('aria-hidden','false');fly.className='';fly.innerHTML=html;positionPop();fly.className='enter';
 if(keyMode){let item=q('input, button:not(:disabled)',fly);if(item)item.focus({preventScroll:true})}
}
function option(a,ic,txt,aside='',note=''){
 return action(a,(ic?icon(ic,19):'')+'<span>'+(note?'<b>'+esc(txt)+'</b><small>'+esc(note)+'</small>':esc(txt))+'</span>'+(aside?'<span class="trailing">'+aside+'</span>':''),'pick')
}
function popTitle(s,text=''){return '<div class="flytitle"><strong>'+esc(s)+'</strong>'+(text?'<small>'+esc(text)+'</small>':'')+'</div>'}
function legacyMenu(el,key,ref){
 if(anchor===el)return closePop(true);
 let html='',w=302;
 if(key==='dest'){w=248;html=['',...Object.keys(photos)].map(p=>option('dest:'+p,'',p||'Toutes les destinations',filters.country===p?icon('Check',17):'')).join('')}
 if(key==='row'){let r=getCase(ref);w=260;html=popTitle(r.name,r.ref)+'<hr>'+option('jumpFiles:'+ref,'Paperclip','Voir les pièces')+option('copy:'+ref,'Copy','Copier la référence')+option('message:'+ref,'MessageCircle','Écrire à ESSAFARIA')+(r.status==='ready'?option('download','Download','Télécharger le visa'):'')+(r.status==='replace'?option('reprompt:'+ref,'FilePenLine','Remplacer le passeport'):'')}
 pop(el,key,html,w);
}
function closeDrawer(restore=true){
 if(inlineThread35)restoreRoom35();
 free34();
 clearTimeout(drawerTimeout);let layer=overlay.firstElementChild;
 if(layer){if(restore){layer.setAttribute('inert','');layer.classList.add('closing');drawerTimeout=setTimeout(()=>overlay.innerHTML='',201)}else overlay.innerHTML=''}
 topLayer='';currentCase='';document.body.style.overflow='';
 if(lastFocus&&restore&&lastFocus.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null
}
function drawer(title,html,which='infos'){
 if(inlineThread35)restoreRoom35();
 closePop(false,true);clearTimeout(drawerTimeout);
 const replacing=!!topLayer;if(!topLayer)lastFocus=document.activeElement;topLayer=which;
 overlay.innerHTML='<div class="scrim"><aside class="sheet" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="between"><b>'+esc(title)+'</b>'+ib('close','X','Fermer')+'</div>'+html+'</aside></div>';
 document.body.style.overflow='hidden';panel34(replacing);q('button',overlay).focus({preventScroll:true})
}
function detail(k,v){return '<div class="sheetrow"><span>'+k+'</span><b>'+v+'</b></div>'}

let keyMode=false;
function copyRef(ref){
 const t=document.createElement('textarea');t.value=ref;t.style='position:fixed;left:-3000px';document.body.appendChild(t);t.select();
 try{if(!document.execCommand('copy'))throw Error('copy')}catch(e){toast('Référence · '+ref,'info');t.remove();return}t.remove();toast('Référence copiée · '+ref)
}

function beginVisa(p){
 if(!Object.prototype.hasOwnProperty.call(photos,p))return;
 const origin = qa('[data-highlight]',overlay).concat(qa('[data-highlight]',view)).find(el=>el.dataset.highlight===p);
 const start=(origin&&origin.getBoundingClientRect().bottom<=innerHeight+48&&origin.getBoundingClientRect().top>75)?origin:id('panorama'),a=start&&start.getBoundingClientRect();
 country=p;lastVisa=p;go('visa');
 const end=q('.vsPhoto');
 if(!a||!end||a.top<0||a.width<20||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 view.classList.remove('arrive');
 const b=end.getBoundingClientRect();
 const moving=document.createElement('div');
 moving.className='handover';moving.setAttribute('aria-hidden','true');
 Object.assign(moving.style,{left:a.left+'px',top:a.top+'px',width:a.width+'px',height:a.height+'px',backgroundImage:'url("'+photos[p]+'")'});
 document.body.appendChild(moving);
 if(!moving.animate){moving.remove();return}
 const dx=a.left-b.left,dy=a.top-b.top;
 Object.assign(moving.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',transformOrigin:'0 0'});
 const flight=moving.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+(a.width/b.width)+','+(a.height/b.height)+')',opacity:.97},{transform:'none',opacity:.97,offset:.81},{transform:'none',opacity:0}],{duration:365,easing:'cubic-bezier(.21,.76,.21,1)',fill:'forwards'});
 flight.onfinish=flight.oncancel=()=>moving.remove()
}
function handle(e){
 if(e.target.closest('.evcal')||e.target.closest('.vsRoot')&&e.target.closest('[data-vs]')&&!e.target.isConnected)return;
 let b=e.target.closest('[data-do]'),tr=e.target.closest('[data-record]');
 const inside=fly.contains(e.target);
 if(popup&&!inside&&(!b||anchor!==b))closePop(false,true);
 if(!b){if(tr){q('button',tr).focus({preventScroll:true});showCase(tr.dataset.record)}if(e.target.classList.contains('scrim'))closeDrawer();return}
 let [a,v]=b.dataset.do.split(':');
 if(b.disabled||handleLiveAction(b,a,v))return;
 if(a==='undo34'){const f=undo34;hideAlert34();if(f)f();return}
 if(a==='dismiss'){hideAlert34();return}
 if(window.onClientAction&&window.onClientAction(b,a,v,inside))return;
 if(window.globalAction3&&window.globalAction3(b,a,v,inside))return;
 if(onDeskAction(b,a,v,inside))return;
 if(a==='menu')return showMenu(b,v);
 if(a==='rowmenu')return showMenu(b,'row',v);
 if(a==='clear'){
 const input=id(v);if(!isFormControl(input))return;input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();return
 }
 if(inside)closePop(true,true);
 let f=route==='home'?homeFilters:filters;
 switch(a){
 case 'go':if(v===route&&!topLayer){if(v==='home'){window.scrollTo(0,0);dismiss32()}break}go(v);break;
 case 'visa':launch3(v);break;
 case 'case':showCase(v);break;
 case 'copy':copyRef(v);break;
 case 'tab':filters.status=v;updateTable();if(keyMode)q('#tabs .active').focus();break;
 case 'dest':filters.country=v;updateTable();break;
 case 'resetFilters':
   if(route==='cases')filters=newState();else homeFilters=newState();
   id('caseSearch').value='';id('caseSearch').dispatchEvent(new Event('input',{bubbles:true}));break;
 case 'sort':f.dir=f.sort===v?-f.dir:v==='date'?-1:1;f.sort=v;updateTable();if(keyMode)q('[data-do="sort:'+v+'"]').focus({preventScroll:true});break;

 case 'replace':replaceCase(v);break;
 case 'close':closeDrawer();break;
 case 'thread':msgId=v;renderMessages();break;
 case 'message':openThread3(v);break;

 case 'dismiss':id('alerts').classList.remove('shown');break;

 }
}
function boot(){
 connectWorkspace();
 document.addEventListener('click',handle);
 document.addEventListener('pointerdown',()=>keyMode=false,true);
 document.addEventListener('input',e=>{
 if(!isFormControl(e.target))return;
 let el=e.target,d=el.closest('.find');if(d){d.classList.toggle('filled',!!el.value);if(q('.ico-btn',d))q('.ico-btn',d).hidden=!el.value}
 if(el.id==='caseSearch'){(route==='home'?homeFilters:filters).search=el.value;searchPassport(el,()=>updateTable());updateTable()}

 });
 document.addEventListener('keydown',e=>{
 keyMode=true;if(!(e.target instanceof Element)||q('.evcal')||e.defaultPrevented)return;
 if(e.key==='Escape'){if(popup)closePop(true);else if(topLayer)closeDrawer();else if(e.target instanceof HTMLInputElement&&e.target===id('caseSearch')){e.target.value='';e.target.dispatchEvent(new Event('input',{bubbles:true}));e.target.blur()}return}

 if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!topLayer&&!popup&&id('caseSearch')&&!e.target.matches('input,textarea')){e.preventDefault();id('caseSearch').focus()}
 if(popup&&['ArrowUp','ArrowDown'].includes(e.key)&&!e.target.matches('input,textarea,select')){
 e.preventDefault();let items=qa('button.pick',fly);if(items.length){let i=items.findIndex(item=>item===document.activeElement);items[i===-1?(e.key==='ArrowDown'?0:items.length-1):(i+items.length+(e.key==='ArrowUp'?-1:1))%items.length].focus()}
 }
 if(e.key==='Tab'&&(popup||topLayer)){
 let els=qa('input:not(:disabled),textarea,select,summary,button:not(:disabled),a[href]',popup?fly:overlay).filter(el=>el.offsetParent!==null);
 const act=q('#alerts.shown .undo34');
 if(act&&!popup){const last=els[els.length-1];els.push(act);
 if(!e.shiftKey&&e.target===last){e.preventDefault();act.focus();return}
 if(e.shiftKey&&e.target===act){e.preventDefault();last.focus();return}}
 if(!els.length)return;let i=els.findIndex(item=>item===document.activeElement);
 if(i<0||e.shiftKey&&i===0||!e.shiftKey&&i===els.length-1){e.preventDefault();els[e.shiftKey?els.length-1:0].focus()}
 }
 });
 window.addEventListener('resize',()=>{pointCountry(country);positionPop()});window.addEventListener('scroll',()=>{if(anchor){let r=anchor.getBoundingClientRect();if(r.top<0||r.top>innerHeight)closePop();else positionPop()}},{passive:true})
}

;
