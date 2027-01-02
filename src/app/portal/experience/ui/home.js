function task31(r){
 const k=r.status,ready=k==='ready',arr=rows.filter(x=>x.status===k&&!x.cancelPending),multi=arr.length>1;
 let cta=multi?'work31:'+k:'case:'+r.ref,summary=multi?arr.slice(0,2).map(x=>x.name).join(' · ')+(arr.length>2?' +'+(arr.length-2):''):r.name+' · '+r.country;
 const label=multi?arr.length+(ready?' visas disponibles':' dossiers à compléter'):stage[k].short;
 return '<div class="workitem" style="'+tones(k)+'">'+action(cta,icoStage(k,23)+'<span><strong>'+esc(label)+'</strong><span class="jobName">'+esc(summary)+'</span></span>','jobtext')+(ready&&!multi?B3('dsDownload:'+dsDocKey6(r.ref,{...r.decision,slot:'d'}),'Télécharger','Download','wbtn'):A3(cta,(multi?'Voir les dossiers':'Compléter')+I3('ArrowRight',18),'wbtn'))+'</div>';
}
window.refineAction31=function(b,a,v,inside){
 if(a==='work31'){
  openAgencyCases(v==='replace'?'todo':v);return true
 }
 if(a==='fave31'){
  const fav=prefs3.favorites,i=fav.indexOf(v),opt=i<0?fav:countries3.filter(p=>!fav.includes(p));
  const html=opt.map((p,j)=>A3('swap31:'+(i<0?j:i)+'_'+(i<0?v:p),'<'+'img alt="" src="'+photos[p]+'"><span><strong>'+esc(p)+'</strong></span>'+icon('ArrowRight',17),'pick')).join('');
  modal3(i<0?'Remplacer quel favori ?':'Choisir un autre favori',B3('countryBack33','Retour aux pays','ArrowLeft')+'<div class="list3">'+html+'</div>','picker3');return true
 }
 if(a==='swap31'){
  const previous=[...prefs3.favorites],before=country;const [i,p]=v.split('_');if(countries3.includes(p)&&!prefs3.favorites.includes(p)){prefs3.favorites[+i]=p;country=p;}
  closeDrawer(false);if(route==='home')renderHome();selectCountry3(selection3);operation('favorites',{favorites:favoriteIds()}).then(()=>toast('Favoris mis à jour')).catch(e=>{prefs3.favorites=previous;country=before;if(route==='home')renderHome();reportFailure(e)});return true
 }
 return false;
};
window.extraTranslations3=(window.extraTranslations3||'')+`
Compte et agence|Account and agency|الحساب والوكالة
Profil et facturation de l’agence|Agency profile and billing|ملف الوكالة والفوترة
Modifiez la raison sociale de l’agence et vérifiez les coordonnées de facturation.|Edit the agency’s legal name and check the billing details.|عدّل الاسم القانوني للوكالة وتحقّق من بيانات الفوترة.
Mon suivi · 1 brouillon|My activity · 1 draft|متابعتي · مسودة واحدة
2 dossiers à compléter|2 cases need attention|ملفان بحاجة إلى استكمال
Voir les dossiers|View cases|عرض الملفات
Changer ce favori|Change this favorite|تغيير هذه الوجهة المفضلة
Afficher sur l’accueil|Show on home|عرض في الرئيسية
Remplacer quel favori ?|Which favorite should be replaced?|أي وجهة مفضلة تريد استبدالها؟
Choisir un autre favori|Choose another favorite|اختر وجهة مفضلة أخرى
Retour aux pays|Back to countries|العودة إلى البلدان
Favoris mis à jour|Favorites updated|تم تحديث المفضلة
Non lu suivant|Next unread|التالي غير المقروء
`;

window.extraTranslations3+=`
Ajoutez un billet pour cinq voyageurs. Essayez aussi la liste de trois dans « Mes groupes ».|Add one ticket for five travellers. Also try the saved list of three in My groups.|أضف تذكرة لخمسة مسافرين. جرّب أيضًا قائمة الثلاثة في «مجموعاتي».
Message non lu suivant|Next unread|الرسالة التالية غير المقروءة
Fermer cette session ?|Sign out this device?|هل تريد إنهاء هذه الجلسة؟
Fermer cette session|Sign out this device|إنهاء هذه الجلسة
Vous resterez connecté sur cet ordinateur.|You will stay signed in on this computer.|ستبقى متصلاً على هذا الكمبيوتر.
Réponse trop longue. Raccourcissez le message avant l’insertion.|Shorten your message before inserting this reply.|اختصر الرسالة قبل إدراج هذا الرد.
`;

;

'use strict';
let offerQuery6='',place32='',size32=1,typed32='',choice32=-1,results32=[],panel32='';
window.resetHome32=()=>{offerQuery6=place32=typed32=panel32='';choice32=-1;size32=1};
const track32=()=>!rows.length&&!drafts36().length?
 action('firstVisa6',icon('CircleHelp',18)+'<span>Comment envoyer ma première demande ?</span>','track32 firstVisa6'):
 action('follow3',icon('Folders',18)+'<span>Voir les dossiers</span>'+icon('ArrowRight',17),'track32');
function firstVisa6(){
 drawer('Première demande','<div class="vsPane guideVisa6"><ol>'+
  '<li>Choisissez le pays, le nombre de voyageurs et la formule.</li>'+
  '<li>Sélectionnez le voyageur et ajoutez ses pièces.</li>'+
  '<li>Vérifiez le total et le solde avant d’envoyer la demande.</li></ol>'+
  B3('allCountries35','Choisir le pays','MapPin','btn primary')+'</div>')
}
const hasPhoto32=p=>photos[p]?.startsWith('data:image/webp');
const party32=()=>size32===1?'1 personne':size32+' personnes';
function hero32(){
 let links=recent35();
 return `<section id="panorama" class="ocean32" aria-label="Nouvelle demande">
 <div class="bay32"><img alt="" src="${lagoon32}"></div>
 <div class="inner32">
  <h1>Où part votre voyageur ?</h1>
  <div class="finder32" id="finder32" role="search">
   <div class="location32"><label for="place32">${icon('MapPin',23)}
    <span class="pair32"><strong>Destination</strong>
    <input id="place32" role="combobox" aria-controls="results32" aria-expanded="false" aria-autocomplete="list" value="${esc(place32?translate3(place32):typed32)}" autocomplete="off" spellcheck="false" placeholder="Pays ou type de visa" aria-label="Destination"></span>
   </label>
   ${action('erase32',icon('X',17),'erase32','id="erase32" aria-label="Effacer la recherche" '+(place32||typed32?'':'hidden'))}
   </div><div class="party32" role="group" aria-label="Voyageurs">
    <span class="pair32"><strong>Voyageurs</strong><span id="count32" aria-live="polite"></span></span>
    <div class="step35">${action('inc32:less',icon('Minus',17),'','aria-label="Retirer un voyageur"')}${action('inc32:more',icon('Plus',17),'','aria-label="Ajouter un voyageur"')}</div>
   </div>
   ${action('launch32',icon('Search',20)+'<span>Voir les visas</span>','launch32','aria-label="Voir les visas"')}
   <div class="drop32 loc32" id="popPlace32" hidden><div class="dropCap32"><strong id="locTitle32"></strong>${action('allCountries35','Gérer les favoris'+icon('Star',16),'all32')}</div><div id="results32" role="listbox" aria-label="Destinations"></div></div>
  </div>
  <div class="favs32">${links}</div>
 </div></section>`
}
function urgent32(){
 let todo=rows.filter(dsTodo),ready=rows.filter(r=>r.status==='ready'&&!r.cancelPending);
 let draft=window.visaDraft3&&visaDraft3();
 let tools=[];
 if(todo.length)tools.push(action('needs35:'+todo[0].ref,icon('FilePenLine',19)+'<span>'+todo.length+(todo.length>1?' dossiers à compléter':' dossier à compléter')+'</span>'+icon('ChevronRight',16),'act32 needs32'));
 if(ready.length===1){
  const r=ready[0],vis=translate3('Voir le visa')+' · '+r.name,dl=translate3('Télécharger le visa')+' · '+r.name;
  const key=r.decision?dsDocKey6(r.ref,{...r.decision,slot:'d'}):'';
  tools.push('<div class="vis35">'+action(key?'dsOpen:'+key:'case:'+r.ref,icon('FileCheck2',19)+'<span>1 visa disponible</span>','act32 good32','title="'+esc(vis)+'" aria-label="'+esc(vis)+'"')+(key?ib('dsDownload:'+key,'Download',dl+' · '+r.ref,17):'')+'</div>')
 }else if(ready.length)tools.push(action('ready35',icon('FileCheck2',19)+'<span>'+ready.length+' visas disponibles</span>'+icon('ChevronRight',16),'act32 good32'));
 if(draft)tools.push(action(drafts36().length>1?'draftList35':'resume3',icon('Bookmark',18)+(drafts36().length>1?'<span>Brouillons</span><b>'+drafts36().length+'</b>':'<span>Reprendre le brouillon</span>')+icon('ChevronRight',16),'act32 resume32'));
 return tools.length?'<div class="strip32"><div class="acts32">'+tools.join('<i></i>')+'</div>'+track32()+'</div>':''
}
function inspire32(p){
 const memo=draft32(p);
 let n=catalog3[p].length,price=money(price3(p));
 let pic='<span class="img32" data-highlight="'+esc(p)+'"><img src="'+photos[p]+'" alt=""></span>';
 let meta='<span class="meta32"><strong>'+esc(p)+'</strong>'+icon('ArrowUpRight',19)+'</span><span class="from32"><span>'+n+(n===1?' formule':' formules')+'</span><i></i>'+(n===1?'':'<span>Dès</span> ')+'<b dir="ltr">'+price+'</b></span>';
 return '<article class="dest32">'+action('pick32:'+p,pic+meta,'spot32')+(memo?action('resumeBy33:'+p,icon('Bookmark',15)+'Reprendre','back35','title="'+esc(translate3('Reprendre le brouillon')+' · '+(drafts36().filter(x=>x.country===p).length>1?translate3(p):memo.name||translate3(memo.program)))+'"'):'')+'</article>'
}
function renderHome(){
 panel32='';typed32=place32?translate3(place32):'';
 let tasks=urgent32();
 view.innerHTML=hero32()+'<div class="inside32">'+tasks+'<section class="inspire32"><div class="section32"><h2>Vos destinations</h2><div class="toplinks32">'+(tasks?'':track32())+action('allCountries35','Toutes les destinations'+icon('ArrowRight',17),'track32')+'</div></div><div class="pool32">'+prefs3.favorites.map(inspire32).join('')+'</div></section>'+
 (stories3.length?'<div class="updates32">'+action('story3:0',icon('Newspaper',21)+'<strong>Actualités visas</strong><i></i><span>'+esc(stories3[0][2])+'</span><span>·</span><span>'+esc(stories3[0][4])+'</span>'+icon('ChevronRight',17),'story32')+action('go:news','Tout voir'+icon('ArrowRight',17),'track32')+'</div>':'')+'</div>';
 const f=id('place32');f.onfocus=()=>{f.select();openPlaces32()};f.onclick=()=>{if(panel32!=='where')openPlaces32()};
 f.oninput=()=>{f.removeAttribute('aria-invalid');place32=offerQuery6='';typed32=f.value;id('erase32').hidden=!typed32;openPlaces32()};
 f.onkeydown=e=>{
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();if(panel32!=='where')openPlaces32();
   if(!results32.length)return;
   choice32=choice32<0?(e.key==='ArrowDown'?0:results32.length-1):(choice32+(e.key==='ArrowDown'?1:-1)+results32.length)%results32.length;
   qa('.answer32').forEach((b,i)=>b.setAttribute('aria-selected',String(i===choice32)));
   const b=id('ans32-'+choice32);f.setAttribute('aria-activedescendant',b.id);b.scrollIntoView({block:'nearest'});
  } else if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(choice32>=0&&panel32==='where')setPlace32(results32[choice32]);else goPlace32()}
 };
 document.querySelector('#finder32').addEventListener('focusout',()=>setTimeout(()=>{if(panel32&&id('finder32')&&!id('finder32').contains(document.activeElement)&&document.activeElement!==document.body)dismiss32()},0));
 syncCount32()
}
function syncCount32(){
 id('count32').textContent=party32();
 q('[data-do="inc32:less"]').disabled=size32<=1;q('[data-do="inc32:more"]').disabled=size32>=live.can.maxParty
}
function dismiss32(){
 if(!id('popPlace32')){panel32='';return}
 id('popPlace32').hidden=true;panel32='';choice32=-1;
 id('place32').removeAttribute('aria-activedescendant');id('place32').setAttribute('aria-expanded','false');
 id('finder32').removeAttribute('data-panel')
}
// Always search across all three languages, independent of the display language.
const destinationCache6=new Map();
const countryNames6=typeof Intl.DisplayNames==='function'?['fr','en','ar'].map(lang=>new Intl.DisplayNames([lang],{type:'region'})):[];
function destinationTerms6(p){
 if(destinationCache6.has(p))return destinationCache6.get(p);
 const iso=(catalog3[p]?.[0]?.iso||'').toUpperCase();
 const labels=live.nationalities.find(row=>row[0]===iso);
 const names=[p,translate3(p),iso,...(labels?.slice(1)||[])];
 if(/^[A-Z]{2}$/.test(iso))names.push(...countryNames6.map(table=>table.of(iso)));
 if(iso==='TR')names.push('Turkey');
 const terms=[...new Set(names.filter(Boolean))];
 destinationCache6.set(p,terms);
 return terms
}
function destinationAliases6(p){return destinationTerms6(p).join(' ')}
function destinationHit6(p,query){
 const t=norm(query),list=catalog3[p],names=destinationTerms6(p).map(norm);
 const rank=!t||names.includes(t)?0:names.some(n=>n.startsWith(t))?1:names.some(n=>n.includes(t))?2:3;
 const labels=o=>[o.name,translate3(o.name)].map(norm);
 const exact=t?list.filter(o=>labels(o).includes(t)):[];
 const selected=rank<3?list:exact.length?exact:list.filter(o=>dsMatches34([destinationAliases6(p),...labels(o)],t));
 if(!selected.length)return null;
 const program=rank===3&&selected.length===1?selected[0].name:'';
 return {rank,program,price:Math.min(...selected.map(o=>o.price)),multi:selected.length>1}
}
function matches32(s){
 const order=[...new Set([...prefs3.favorites,...countries3])].filter(p=>catalog3[p]?.length);
 const hits=order.map(p=>({p,hit:destinationHit6(p,s)})).filter(item=>item.hit);
 return hits.sort((a,b)=>a.hit.rank-b.hit.rank).map(item=>item.p)
}
function countryPrice6(hit,n){
 let label=(hit.multi?'<span>Dès</span> ':'')+'<b dir="ltr">'+money(hit.price)+'</b>';
 if(n>1)label+='<span class="per33"> / pers.</span><small class="totalPrice6"><span>Total</span> <b dir="ltr">'+money(hit.price*n)+'</b></small>';
 return label
}
function selectOffer6(p,query,opts){
 const hit=destinationHit6(p,query);
 if(!hit)return;
 options35(p,{...opts,program:hit.program||undefined})
}
function openPlaces32(){
 const inp=id('place32'),s=place32?'':typed32;
 if(panel32!=='where'){dismiss32();panel32='where';id('popPlace32').hidden=false;id('finder32').dataset.panel=panel32;inp.setAttribute('aria-expanded','true')}
 inp.removeAttribute('aria-activedescendant');choice32=-1;
 results32=matches32(s);let lst=id('results32');
 id('locTitle32').textContent=s?'Résultats':'Destinations';
 lst.innerHTML=results32.map((p,n)=>{
  let thumb=hasPhoto32(p)?'<img alt="" src="'+photos[p]+'">':'<span class="code32" dir="ltr">'+catalog3[p][0].iso+'</span>';
  const hit=destinationHit6(p,s);
  let str='<span class="destName32">'+esc(translate3(p))+(hit.program?'<small>'+esc(translate3(hit.program))+'</small>':'')+'</span>'+(prefs3.favorites.includes(p)?icon('Star',15):'')+'<span class="cost32">'+countryPrice6(hit,size32)+'</span>';
  return '<div role="option" class="answer32" aria-selected="false" data-index="'+n+'" id="ans32-'+n+'">'+thumb+str+'</div>'
 }).join('')||'<p role="status" class="empty32">Aucun visa trouvé. Essayez un autre pays.</p>';
 lst.scrollTop=0;lst.onmousedown=e=>{if(e.target instanceof Element&&e.target.closest('[data-index]'))e.preventDefault()};lst.onclick=e=>{if(!(e.target instanceof Element))return;const opt=e.target.closest('[data-index]');if(opt instanceof HTMLElement)setPlace32(results32[+opt.dataset.index])};
 fitPlaces32()
}
function fitPlaces32(){
 let el=id('results32');if(el&&!el.parentElement.hidden)el.style.maxHeight=Math.min(333,Math.max(135,window.innerHeight-el.getBoundingClientRect().top-22))+'px'
}
function setPlace32(p){
 if(!p)return;id('place32').removeAttribute('aria-invalid');offerQuery6=place32?'':typed32;place32=p;typed32=translate3(p);id('place32').value=typed32;id('erase32').hidden=false;
 dismiss32();focus34(q('.launch32'));startChoice32(p,offerQuery6)
}
function goPlace32(){
 const f=id('place32'),list=matches32(typed32);
 if(place32)return startChoice32(place32,offerQuery6);
 if(!norm(typed32))return allCountries35();
 if(norm(typed32)&&list.length&&(list.length===1||destinationTerms6(list[0]).some(n=>norm(n)===norm(typed32))))return setPlace32(list[0]);
 f.focus();openPlaces32();if(!list.length&&typed32.trim()){f.setAttribute('aria-invalid','true');shake34(q('.location32'))}
}
function startChoice32(p,query=''){
 if(!catalog3[p])return;
 dismiss32();
 selectOffer6(p,query,{travellers32:size32,group:size32>1})
}
window.landingAction32=(b,a,v)=>{
 if(route!=='home')return false;
 if(a==='firstVisa6'){firstVisa6();return true}
 if(a==='inc32'){
  size32=Math.max(1,Math.min(live.can.maxParty,size32+(v==='more'?1:-1)));syncCount32();if(panel32==='where')openPlaces32();reveal34(id('count32'),3);
  if(b.disabled&&keyMode)focus34(q('.step35 button:not(:disabled)'));return true
 }
 if(a==='erase32'){id('place32').removeAttribute('aria-invalid');offerQuery6=place32=typed32=id('place32').value='';id('erase32').hidden=true;id('place32').focus();openPlaces32();return true}
 if(a==='launch32'){goPlace32();return true}
 if(a==='visa'&&b.closest('#overlay'))return false;
 if(a==='visa'||a==='pick32'){startChoice32(v);return true}
 return false
};
document.addEventListener('click',e=>{if(panel32&&e.target instanceof Element&&!e.target.closest('#finder32'))dismiss32()},true);
document.addEventListener('pointerdown',e=>{if(panel32&&e.target instanceof Element&&!e.target.closest('#finder32'))dismiss32()},true);
document.addEventListener('keydown',e=>{
 if(route!=='home')return;
 if(e.key==='Escape'&&panel32){e.preventDefault();dismiss32();return}
 if((e.key==='/'&&e.target instanceof Element&&!e.target.closest('input,textarea,select')&&!topLayer&&!popup)&&id('place32')){e.preventDefault();id('place32').focus()}
 if((e.key==='k'&&(e.ctrlKey||e.metaKey))||e.key==='Tab'&&panel32==='where')dismiss32()

},true);
window.addEventListener('resize',fitPlaces32);

window.extraTranslations3=(window.extraTranslations3||'')+`
Comment envoyer ma première demande ?|How do I submit my first application?|كيف أرسل طلبي الأول؟
Première demande|First application|أول طلب
Choisissez le pays, le nombre de voyageurs et la formule.|Choose a country, the number of travellers and a visa option.|اختر البلد وعدد المسافرين ونوع التأشيرة.
Sélectionnez le voyageur et ajoutez ses pièces.|Select the traveller and add their documents.|اختر المسافر وأضف وثائقه.
Vérifiez le total et le solde avant d’envoyer la demande.|Check the total and your balance before submitting.|تحقق من المبلغ الإجمالي والرصيد قبل إرسال الطلب.
Voir les visas|Find visas|عرض التأشيرات
Destinations|Destinations|الوجهات
Gérer les favoris|Manage favorites|إدارة المفضلة
Résultats|Results|النتائج
Tous les pays|All countries|كل البلدان
Pays favoris|Favorite countries|البلدان المفضلة
De 1 à 5 personnes|1 to 5 people|من شخص إلى 5 أشخاص
1 personne|1 person|شخص واحد
2 personnes|2 people|شخصان
3 personnes|3 people|3 أشخاص
4 personnes|4 people|4 أشخاص
5 personnes|5 people|5 أشخاص
Terminé|Done|تم
1 visa disponible|1 visa ready|تأشيرة واحدة متاحة
1 dossier à compléter|1 case needs attention|ملف واحد بحاجة إلى استكمال
Reprendre le brouillon|Resume draft|متابعة المسودة
Une demande en cours|Application in progress|طلب قيد الإعداد
Aucun visa trouvé. Essayez un autre pays.|No visas found. Try another country.|لم نجد تأشيرة. جرّب بلدًا آخر.
Dès|From|ابتداءً من
Tout voir|View all|عرض الكل
`;

;
/* Panorama 03.6 – navigation entre les espaces de l’agence */
let context33=null;
function capture33(){
 const y=window.scrollY;
 if(route==='home')homeScroll=y;
 context33={route,y,scroll:qa('[id]',view).filter(e=>e.scrollTop).map(e=>[e.id,e.scrollTop])};
}
const labels33={docs:'Retour aux documents',messages:'Retour aux messages',notices:'Retour aux notifications',people:'Retour aux voyageurs',wallet:'Retour au portefeuille',news:'Retour aux actualités',profile:'Retour à mon espace'};
function returnButton33(){
 if(prevView==='home')return ib('returnHome','ArrowLeft','Retour à l’accueil');
 const label=labels33[prevView];
 return label?ib('return33','ArrowLeft',label):''
}
function back33(){
 const ctx=context33,from=prevView;
 go(labels33[from]?from:'home');
 if(ctx?.route!==from)return;
 requestAnimationFrame(()=>{if(route===from){
  ctx.scroll.forEach(([k,v])=>{if(id(k))id(k).scrollTop=v});
  window.scrollTo(0,ctx.y)
 }});
}
function showCount33(){
 const n=selection3.travellers32;
 const out=id('size33');out.textContent=String(n);
 q('[data-do="size33:less"]').disabled=n<=1;q('[data-do="size33:more"]').disabled=n>=live.can.maxParty;
}
function selectCountry3(opts={}){
 const n=Math.min(live.can.maxParty,Math.max(1,opts.travellers32|| (opts.group?2:1)));
 selection3={...opts,travellers32:n,group:n>1};
 const name=people3.find(x=>x.id===opts.personId)?.name;
 const count='<div class="crew33"><span>'+icon('UsersRound',19)+'<b>Voyageurs</b></span>'+action('size33:less',icon('Minus',17),'','aria-label="Retirer un voyageur"')+'<output aria-live="polite" id="size33"></output>'+action('size33:more',icon('Plus',17),'','aria-label="Ajouter un voyageur"')+'</div>';
 modal3('Nouvelle demande','<div class="chooser33">'+field3('countryQuery','Pays ou type de visa')+count+'</div>'+(opts.retired?'<div class="pre33" role="status">'+icon('Info',18)+'<strong>Cette formule n’est plus proposée. Choisissez une nouvelle formule.</strong></div>':'')+(name?'<div class="pre33">'+icon('UserRoundCheck',18)+'<strong>'+esc(name)+'</strong></div>':'')+'<div class="order33"><b id="countryLabel33"></b><span id="numCountries33"></span></div><div id="countryResults" class="list3 countryGrid33"></div>','picker3');
 q('.sheet',overlay).classList.add('countries33');
 const f=id('countryQuery');f.oninput=()=>{
 const s=norm(f.value),fav=prefs3.favorites;
 const list=matches32(s);
 id('countryLabel33').textContent=s?'Résultats':'Destinations';
 id('numCountries33').textContent=String(list.length);
 id('countryResults').innerHTML=list.map(p=>{
   const active=fav.includes(p),hit=destinationHit6(p,s);
   const info='<span class="miniPhoto33" data-highlight="'+esc(p)+'"><img alt="" src="'+photos[p]+'"></span><span><strong>'+esc(p)+'</strong>'+(hit.program?'<small>'+esc(translate3(hit.program))+'</small>':'')+'<small>'+countryPrice6(hit,selection3.travellers32)+(selection3.travellers32===1?'<span class="per33"> / pers.</span>':'')+'</small></span>';
   return '<div class="countryItem31">'+A3('to3:'+p,info,'pick')+A3('fave31:'+p,icon('Star',18),'star31','aria-pressed="'+active+'" title="'+(active?'Changer ce favori':'Afficher sur l’accueil')+'" aria-label="Favori · '+esc(p)+'"')+'</div>'
 }).join('')||'<p class="empty">Aucune destination trouvée.</p>';
 id('countryResults').scrollTop=0;
 };
 showCount33();f.oninput(new InputEvent('input'));f.focus();f.onkeydown=e=>listKeys3(e,'countryResults')
}
function renderNews3(){
 const hero='<section class="newsHero33"><img src="'+photos['Égypte']+'" alt=""><div><h2>Une demande pour toute la famille</h2><p>Réunissez de deux à cinq voyageurs pour la même formule.</p>'+A3('family33','Choisir le pays'+icon('ArrowRight',18),'white33')+'</div></section>';
 const top='<div class="newsAct33">'+ib('hideNews3',newsHide3?'Eye':'EyeOff',newsHide3?'Afficher l’annonce':'Masquer l’annonce')+'</div>';
 view.innerHTML='<section class="journal33">'+H3('Actualités visas','',top)+(live.can.groups&&!newsHide3?hero:'')+
  '<div class="filter3">'+field3('newsQuery','Pays ou visa',newsKey3)+'<div class="chips3">'+['Toutes','Programmes','Tarifs','Délais','Documents','Informations'].map(x=>action('newsClass:'+x,x,'','aria-pressed="'+(x===newsType3)+'"')).join('')+'</div></div><div id="newsList3"></div><p class="period33">'+(live.stories.length?'30 derniers jours':'Catalogue')+'</p></section>';
 const input=id('newsQuery');input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)q('.newsLine3')?.click()};input.oninput=()=>{
  newsKey3=input.value;
  id('newsList3').innerHTML=stories3.map(([day,type,p,i,title,body],k)=>{
   const o=catalog3[p][i];if(newsType3!=='Toutes'&&type!==newsType3||!norm([destinationAliases6(p),title,translate3(title),body,translate3(body),o.name,translate3(o.name)].join(' ')).includes(norm(newsKey3)))return '';
   const delta=storyDelta(stories3[k]);
   return '<div class="newsRow36">'+A3('story3:'+k,'<span class="journey33"><img src="'+photos[p]+'" alt=""><span>'+esc(p)+'</span></span><span class="headline33"><b>'+esc(title)+'</b><small>'+type+'</small></span>'+delta+'<time>'+day+'</time>'+icon('ChevronRight',18),'newsLine3')+action('newsStart36:'+k,icon('Plus',17)+'<span>Demande</span>','offerAction36','title="'+esc(translate3('Nouvelle demande')+' · '+translate3(o.name))+'" aria-label="'+esc(translate3('Nouvelle demande')+' · '+translate3(o.name))+'"')+'</div>'
  }).join('')||'<div class="empty"><p>Aucun changement pour cette recherche.</p>'+B3('emptyNews34','Effacer les filtres','RotateCcw','sbtn')+'</div>'
 };input.oninput(new InputEvent('input'))
}
function story3(i){
 const [day,type,p,j,title,body]=stories3[i],o=catalog3[p][j],n=flatCatalog3.findIndex(x=>x.p===p&&x.name===o.name);
 const change=storyDelta(stories3[i],true);
 drawer(p+' · '+day,'<article class="article33"><img class="scene33" src="'+photos[p]+'" alt=""><h2>'+esc(title)+'</h2><p>'+esc(body)+'</p>'+change+detail('Formule',esc(o.name))+detail('Tarif',money(o.price))+'<details class="articleDocs33"><summary><span>Pièces</span><b>'+o.docs.length+'</b>'+icon('ChevronDown',17)+'</summary><ul>'+o.docs.map(doc=>'<li>'+esc(doc)+((o.optional||[]).includes(doc)?' <small>Facultatif</small>':'')+'</li>').join('')+'</ul></details><div class="newsLinks33">'+A3('program3:'+n,'Voir la formule'+icon('ArrowRight',19),'btn primary')+'</div></article>')
}
window.linksAction33=(b,a,v)=>{
 if(a==='return33'){back33();return true}
 if(a==='resumeBy33'){resumeCountry36(v);return true}
 if(a==='family33'){selectCountry3({travellers32:2});return true}
 if(a==='countryBack33'){selectCountry3(selection3);return true}
 if(a==='size33'){
  const s=selection3;s.travellers32=Math.max(1,Math.min(live.can.maxParty,s.travellers32+(v==='more'?1:-1)));s.group=s.travellers32>1;showCount33();id('countryQuery').oninput(new InputEvent('input'));
  if(b.disabled)q('.crew33 button:not([disabled])').focus({preventScroll:true});
  return true
 }
 return false
}
window.extraTranslations3+=`
Retour aux documents|Back to documents|العودة إلى الوثائق
Destinations|Destinations|الوجهات
Résultats|Results|نتائج البحث
/ pers.|/ person|/ للفرد
À traiter|Needs action|تتطلب إجراء
Décisions|Decisions|القرارات
Retour aux messages|Back to messages|العودة إلى الرسائل
Retour aux notifications|Back to notifications|العودة إلى الإشعارات
Retour aux voyageurs|Back to travellers|العودة إلى المسافرين
Retour au portefeuille|Back to wallet|العودة إلى المحفظة
Retour aux actualités|Back to news|العودة إلى الأخبار
Retour à mon espace|Back to my account|العودة إلى حسابي
`;

;
