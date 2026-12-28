function refTerm34(input){
 const term=norm(input).replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
 const booking=/^(evt|wlt|top)[\s—–-]*(\d{2}(?:\d{2}(?=[\s—–-]))?)[\s—–-]*([a-z\d]+)$/.exec(term);
 if(booking)return [booking[1],booking[2],booking[3]].join('-');
 const ref=/^(ev|rc|tx)[\s—–-]*(\d[\d\s]*)$/.exec(term);
 return ref?ref[1]+'-'+ref[2].replace(/\s/g,''):term
}
const motion34=matchMedia('(prefers-reduced-motion: reduce)');
const ease34='cubic-bezier(.2,.79,.22,1)';
function move34(el,frames,ms=205,options={}){
 if(!el||motion34.matches||!el.animate||!el.isConnected)return;
 return el.animate(frames,{duration:ms,easing:ease34,...options})
}
function reveal34(el,offset=5){
 return move34(el,[{opacity:.64,transform:'translateY('+offset+'px)'},{opacity:1,transform:'none'}],190)
}
function pulse34(el){
 move34(el,[{opacity:.5,transform:'translateY(3px) scale(.94)'},{opacity:1,transform:'scale(1.06)',offset:.52},{opacity:1,transform:'none'}],235)
}
function shake34(el){
 move34(el,[0,-3,2,-1,0].map(x=>({transform:'translateX('+x+'px)'})),190)
}
function focus34(el,show=false){
 if(!el?.isConnected)return;
 el.focus({preventScroll:true});
 if(show)el.scrollIntoView({block:'nearest',inline:'nearest'})
}
let arriveTimer34, routeSeq34=0;
function sectionStart34(){
 const el=q('#top .topnav .active');
 if(el)return el.getBoundingClientRect()
}
function enter34(from,old){
 const seq=++routeSeq34,here=route;
 clearTimeout(arriveTimer34);
 if(from!==route||route==='visa'||route==='success'){
   void view.offsetWidth;view.classList.add('arrive');arriveTimer34=setTimeout(()=>view.classList.remove('arrive'),245)
 }else if(route==='profile')reveal34(q('.detail3'));
 requestAnimationFrame(()=>{
  if(seq!==routeSeq34||here!==route)return;
  const now=sectionStart34();
  if(old&&now&&now.width&&old.width&&Math.abs(old.left-now.left)>8&&!motion34.matches){
   const a=q('.topnav .active'),bar=document.createElement('i');
   bar.className='navLine34';bar.setAttribute('aria-hidden','true');a.append(bar);
   const task=move34(bar,[{transform:'translateX('+(old.left+old.width/2-now.left-now.width/2)+'px) scaleX('+(old.width/now.width)+')'},{transform:'none'}],275);
   a.classList.add('under34');
   const end=()=>{a.classList.remove('under34');bar.remove()};
   if(task)task.onfinish=end;setTimeout(end,330)
  }
  if(keyMode&&!topLayer&&!popup&&document.activeElement===document.body){
   const h=q('h1',view);if(h){h.tabIndex=-1;focus34(h)}
  }
 })
}
function panel34(replacing){
 const pane=q('.sheet',overlay);if(!pane)return;
 if(replacing)overlay.firstElementChild.classList.add('inner34');
 for(const el of [view,q('.shell')])el.setAttribute('inert','');
 pane.addEventListener('keydown',e=>{
  if(!(e.target instanceof HTMLInputElement)||e.key!=='Enter'||e.isComposing||e.defaultPrevented||e.altKey||e.shiftKey||e.ctrlKey||e.metaKey||!e.target.matches('input[type=text],input:not([type]),input[type=email],input[type=tel]'))return;
  if(pane.classList.contains('picker3')||q('.evcal')||popup||e.target.hasAttribute('list'))return;
  const inputs=qa('input:not([type=hidden]):not([disabled]),textarea,select',pane).filter(x=>x.offsetWidth&&x.type!=='file'&&!['checkbox','radio'].includes(x.type));
  const i=inputs.indexOf(e.target);
  if(i>=0&&inputs[i+1]){e.preventDefault();focus34(inputs[i+1],true)}
  else if(i>=0){
   const b=q('button.btn.primary:not(:disabled)',pane);
   if(b){e.preventDefault();focus34(b,true)}
  }
 })
}
function free34(){for(const el of [view,q('.shell')])el.removeAttribute('inert')}
let undo34=null,hideDeadline34=0;
function hideAlert34(){
 clearTimeout(alertTimer);undo34=null;
 id('alerts').setAttribute('inert','');
 id('alerts').classList.remove('shown');id('alerts').setAttribute('aria-hidden','true')
}
function showAlert34(m,kind='success',undo=null){
 const a=id('alerts');clearTimeout(alertTimer);undo34=undo;
 if(!['error','success','info'].includes(kind))kind='info';
 const emblem=icon(kind==='error'?'CircleAlert':kind==='info'?'Info':'CircleCheck',21);
 a.dataset.kind=kind;a.removeAttribute('inert');a.removeAttribute('aria-hidden');
 a.setAttribute('role',kind==='error'?'alert':'status');
 a.innerHTML=emblem+'<span>'+esc(m)+'</span>'+(undo?action('undo34','Rétablir','undo34'):'')+ib('dismiss','X','Fermer',17);
 if(a.classList.contains('shown'))reveal34(q('span',a),3);else a.classList.add('shown');
 const length=undo?7200:kind==='error'?5400:Math.min(5300,2450+[...m].length*23);
 hideDeadline34=Date.now()+length;alertTimer=setTimeout(hideAlert34,length)
}
const alerts34=id('alerts');
for(const type of ['mouseenter','focusin'])alerts34.addEventListener(type,()=>clearTimeout(alertTimer));
for(const type of ['mouseleave','focusout'])alerts34.addEventListener(type,()=>{
 clearTimeout(alertTimer);alertTimer=setTimeout(hideAlert34,Math.max(1900,hideDeadline34-Date.now()))
});
function invalid34(field,txt){
 if(!field)return;
 let key=field.id+'-error34',label=id(key);
 if(!label){
  label=document.createElement('span');label.className='fieldError34';label.id=key;label.setAttribute('role','alert');field.after(label)
 }
 label.textContent=txt;field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby',key);
 focus34(field,true);shake34(field);
 field.addEventListener('input',()=>{field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby');label.remove()},{once:true})
}
function slideTabs34(el,old){
 if(!el||!old||!el.offsetWidth||motion34.matches)return;
 const r=el.getBoundingClientRect();
 if(Math.abs(r.x-old.x)<1&&Math.abs(r.y-old.y)<1)return;
 const bed=document.createElement('i');
 bed.setAttribute('aria-hidden','true');bed.className='tabBed34';el.append(bed);
 const dx=old.x-r.x,dy=old.y-r.y;
 const anim=move34(bed,[{transform:'translate('+dx+'px,'+dy+'px) scale('+(old.width/r.width)+','+(old.height/r.height)+')'},{transform:'none'}],210);
 if(anim)anim.onfinish=()=>bed.remove();else bed.remove()
}

document.addEventListener('click',e=>{
 if(!(e.target instanceof Element))return;
 const b=e.target.closest('button');
 if(!b||b.disabled)return;
 const root=b.closest('.chips3,.side3,.docTabs33');
 if(root&&b.getAttribute('aria-pressed')==='false'){
  const current=q('[aria-pressed=true]',root);if(!current)return;
  const prev=current.getBoundingClientRect(),key=b.dataset.do;
  requestAnimationFrame(()=>{
   const target=b.isConnected?b:qa('[data-do]',view).find(x=>x.dataset.do===key);
   if(target?.getAttribute('aria-pressed')==='true'&&Math.abs(target.getBoundingClientRect().y-prev.y)<400)slideTabs34(target,prev)
  })
 }
 if(!keyMode)return;
 const token=['do','vs','cx'].find(x=>b.dataset[x]);if(!token)return;
 const k=b.dataset[token],index=b.dataset.i;
 requestAnimationFrame(()=>{
  if(!keyMode||document.activeElement!==document.body||b.isConnected)return;
  const same=qa('[data-'+token+']',topLayer?overlay:view).find(x=>x.dataset[token]===k&&x.dataset.i===index&&x.offsetWidth&&!x.matches(':disabled'));
  if(same)focus34(same,true)
 })
},true);
document.addEventListener('toggle',e=>{
 if(!(e.target instanceof HTMLDetailsElement)||!e.target.open)return;
 if(e.target.closest('#prAnswers'))qa('#prAnswers details[open]').filter(n=>n!==e.target).forEach(n=>n.open=false);
 for(const a of Array.from(e.target.children).slice(1))reveal34(a,4)
},true);
window.addEventListener('scroll',()=>q('.shell').classList.toggle('scrolled34',window.scrollY>6),{passive:true});
window.extraTranslations3+=`
Premier message non lu|First unread message|أول رسالة غير مقروءة
La liste a changé. Voici les pièces encore attendues.|The list has changed. These documents are still needed.|تغيّرت القائمة. هذه هي المستندات التي ما زالت مطلوبة.
Aucune pièce à déposer pour ce dossier.|No documents are currently needed for this application.|لا توجد مستندات مطلوبة حاليًا لهذا الطلب.
Consultez le statut des pièces dans le dossier.|Check the document status in this application.|راجع حالة المستندات في هذا الطلب.
Remplissez ce champ.|Fill in this field.|أكمل هذا الحقل.
Vérifiez le numéro de téléphone.|Check the phone number.|تحقق من رقم الهاتف.
Effacer les filtres|Clear filters|مسح الفلاتر
Voir toutes les réponses|See all answers|عرض كل الإجابات
Effacer les modifications|Discard edits|إلغاء التعديلات
Coordonnées rétablies|Details restored|تمت استعادة البيانات
Fiche voyageur|Traveller profile|ملف المسافر
Effacer la recherche|Clear search|مسح البحث
Saisir une date|Type a date|كتابة تاريخ
Jour / mois / année|Day / month / year|اليوم / الشهر / السنة
JJ/MM/AAAA|DD/MM/YYYY|DD/MM/YYYY
Date non valide. Utilisez le format JJ/MM/AAAA.|Invalid date. Use DD/MM/YYYY.|التاريخ غير صالح. استخدم DD/MM/YYYY.
Date hors période|Date out of range|التاريخ خارج الفترة
Un jour ou choisissez la fin|One day or select an end date|يوم واحد أو اختر تاريخ النهاية
Rétablir|Undo|تراجع
`;
window.extraTranslations3+='Brouillon effacé|Draft cleared|حُذفت المسودة\nToutes les notifications sont lues|All notifications marked as read|تم تعليم جميع الإشعارات كمقروءة\nAncien brouillon|Previous draft|المسودة السابقة\nLa nouvelle réponse est conservée. Copiez le texte dont vous avez besoin.|Your new reply is safe. Copy any text you need.|تم حفظ الرد الجديد. انسخ النص الذي تحتاجه.\nCe profil a été regroupé. Retrouvez-le dans Voyageurs.|This record was merged. Find it in Travellers.|دُمج هذا الملف. ابحث عنه في المسافرين.\n';

;
