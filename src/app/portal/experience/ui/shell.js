const I3=icon,A3=action,B3=(a,txt,ic,cls='sbtn')=>action(a,(ic?icon(ic,18):'')+esc(txt),cls),H3=(t,s='',b='')=>`<div class="pg3"><div><h1>${esc(t)}</h1>${s?'<p>'+esc(s)+'</p>':''}</div>${b}</div>`;
const opt3=(key,txt,ic,sub='')=>option(key,ic,txt,icon('ChevronRight',15),sub);
let selection3={},searchActions3=[],newsType3='Toutes',newsKey3='',newsHide3=false;
const flatCatalog3=countries3.flatMap(p=>catalog3[p].map(o=>({...o,p})));
const price3=(p)=>Math.min(...catalog3[p].map(o=>o.price));
function cityPhoto3(iso,n){
 const m=['#3e6886','#3b756d','#77584f','#415885'][n%4];
 let path='';for(let i=0;i<21;i++)path+=`<path d="M-100 ${150+i*24} Q260 ${560+i*15} 590 ${310+i*18} T1300 ${270+i*14}"/>`;
 let draw=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 660"><rect fill="${m}" width="1100" height="660"/><g fill="none" stroke="white" stroke-opacity=".24">${path}</g><text x="550" y="375" font-size="230" font-weight="bold" text-anchor="middle" fill="white" fill-opacity=".24" font-family="Arial,sans-serif">${iso}</text><path stroke="white" stroke-width="2" fill="none" stroke-dasharray="10 9" d="M50 535 Q680 -30 935 210"/><circle cx="938" cy="212" fill="white" r="8"/></svg>`;return 'data:image/svg+xml;base64,'+btoa(draw)
}
countries3.forEach((p,i)=>{if(i>=4&&photos[p]===photos['Égypte'])photos[p]=cityPhoto3(catalog3[p][0].iso,i)});
function head(){
 const nav=(key,t,svg)=>action('go:'+key,icon(svg,19)+'<span>'+t+'</span>',route===key?'active':'',route===key?'aria-current="page"':'');
 id('top').innerHTML=action('go:home','<img src="'+logo+'" alt=""><b>ESSAFARIA<small>VISA OS</small></b>','brand','aria-label="Accueil ESSAFARIA Visa OS"')+
 '<nav class="topnav" aria-label="Navigation principale">'+nav('home','Accueil','House')+nav('cases','Dossiers','Folders')+nav('people','Voyageurs','UsersRound')+nav('messages','Messages','MessageCircle')+
 action('menu:more','Plus'+icon('ChevronDown',15),['news','docs'].includes(route)?'active':'','aria-expanded="false"')+'</nav><div class="tools">'+
 resumeTop36()+action('command3',icon('Search',20),'ico-btn','title="Rechercher · Ctrl + K" aria-label="Recherche globale"')+
 (live.can.ledger?action('menu:wallet',icon('Wallet',20)+'<span dir="ltr">'+money(account)+'</span>'+icon('ChevronDown',14),'wallet','aria-expanded="false" aria-label="Portefeuille, '+money(account)+'"'):'')+
 action('menu:notices',icon('Bell',21)+'<b id="bellcount"></b>','notice','aria-expanded="false" aria-label="Notifications"')+
 action('menu:profile','<span class="avatar">'+esc(live.me.name.trim().slice(0,1).toLocaleUpperCase())+'</span>'+icon('ChevronDown',15),'profile','aria-label="Mon compte" aria-expanded="false"')+'</div>';
 if(window.syncNotices3)syncNotices3();

}
function showMenu(el,key,ref){
 if(anchor===el)return closePop(true);
 let html='',w=300;
 if(key==='more')html=option('new3','Plus','Nouvelle demande')+option('go:docs','Files','Documents')+option('go:news','Newspaper','Actualités visas')+(live.can.ledger?option('go:wallet','Wallet','Portefeuille'):'')+option('profile3:help','CircleHelp','Assistance');
 else if(key==='wallet')html=popTitle(money(account),'Solde disponible')+option('go:wallet','Wallet','Mon portefeuille')+(live.can.fund?option('recharge3','ArrowUpFromLine','Recharger'):'')+option('bank3','Landmark','Coordonnées bancaires')+option('cap35','Calculator','Capacité de réservation');
 else if(key==='profile')html=popTitle(live.me.name,agencyName31()+' · '+translate3(live.me.admin?'Administrateur':'Agent'))+option('profile3:me','UserRound','Mon compte')+option('profile3:agency','Building2','Profil de l’agence')+option('profile3:prefs','SlidersHorizontal','Préférences')+option('profile3:lang','Languages','Français · English · العربية')+'<hr>'+option('logout3','LogOut','Se déconnecter');
 else if(key==='notices'&&window.bell3){html=bell3();w=383}
 else if(key==='country')return selectCountry3();
 else return legacyMenu(el,key,ref);
 pop(el,key,html,w)
}
function modal3(title,html,style=''){
 drawer(title,html);overlay.firstElementChild.classList.add('center3');q('.sheet',overlay).classList.add('panel3',style||'base3')
}
function field3(key,label,txt=''){return `<label class="search3">${I3('Search',19)}<input type="search" id="${key}" autocomplete="off" placeholder="${esc(label)}" aria-label="${esc(label)}" value="${esc(txt)}"></label>`}
function listKeys3(e,key){
 let buttons=qa('button',id(key));if(!buttons.length)return;
 if(e.isComposing)return;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();buttons[e.key==='ArrowDown'?0:buttons.length-1].focus()}
 if(e.key==='Enter'){e.preventDefault();buttons[0].click()}
}
function searchParty6(){
 const n=route==='home'?size32:1;
 return {travellers32:n,group:n>1}
}
function command3(previous=''){
 let d=[['new3','Nouvelle demande','Plus'],['go:cases','Tous les dossiers','Folders'],['go:docs','Pièces et documents','Files'],['follow3','Voir les dossiers','Folders'],['go:news','Actualités visas','Newspaper'],['go:people','Voyageurs','UsersRound'],['go:messages','Messages','MessageCircle'],['go:notices','Notifications','Bell'],['go:wallet','Portefeuille','Wallet'],['profile3:prefs','Préférences','Settings']];if(!live.can.ledger)d=d.filter(([key])=>key!=='go:wallet');else{
  if(live.can.fund)d.push(['recharge3','Recharger','ArrowUpFromLine']);
  d.push(['bank3','Coordonnées bancaires','Landmark'],['cap35','Capacité de réservation','Calculator'])
 }
 d.push(['profile3:help','Assistance','CircleHelp'],['profile3:agency','Profil de l’agence','Building2'],['profile3:lang','Langues et préférences de travail','Languages']);
 if(drafts36().length)d.push(['draftList35','Brouillons','Bookmark']);
 modal3('Recherche rapide',field3('glob3','Voyageur, dossier, document ou action',typeof previous==='string'?previous:'')+'<div id="globResults" class="list3"></div>','picker3');
 q('.sheet',overlay).classList.add('searchPanel36');
 let f=id('glob3');f.oninput=()=>{
 searchPassport(f,()=>f.oninput(new InputEvent('input')));
 const flat=x=>norm(x).replace(/[٠-٩۰-۹]/g,x=>String(x.charCodeAt(0)&15)).replace(/[\s._—–'’/-]+/g,'');
 const s=flat(f.value),terms=norm(f.value).split(/\s+/).map(flat).filter(Boolean);
 const finds=x=>{const t=flat(x);return t.includes(s)||terms.every(w=>t.includes(w))};
 const matches=s?rows.filter(r=>matchedPassport("glob3",f.value,r)||finds([r.name,r.ref,r.vfs,destinationAliases6(r.country),r.passport||dsPerson(r).passport,dsLabel(r),translate3(dsLabel(r))].join(' '))):[];
 const travellers=s?people3.filter(p=>!p.merged&&!p.archived&&(matchedPassport("glob3",f.value,p)||finds([p.name,p.passport].join(' ')))).map(p=>['traveller34:'+p.id,p.name,'UsersRound',translate3('Fiche voyageur')+(p.passport?' · •••'+p.passport.slice(-4):'')]):[];
 const actions=d.filter(r=>!s||finds(r[1]+' '+translate3(r[1])));
 const n=searchParty6().travellers32;
 const fare=price=>n===1?money(price):money(price)+' '+translate3('/ pers.')+' · '+translate3('Total')+' '+money(n*price);
 const dest=s?countries3.filter(p=>finds(destinationAliases6(p))).map(p=>['visa:'+p,translate3('Nouvelle demande')+' · '+translate3(p),'Plane',(catalog3[p].length>1?translate3('Dès')+' ':'')+fare(price3(p))+' · '+catalog3[p].length+' '+translate3(catalog3[p].length>1?'formules':'formule')]):[];
 const quick=s?flatCatalog3.map((o,i)=>[o,i]).filter(([o])=>finds([destinationAliases6(o.p),o.name,translate3(o.name)].join(' '))&&!finds(destinationAliases6(o.p))).map(([o,i])=>['program3:'+i,translate3(o.name),'Plane',translate3(o.p)+' · '+fare(o.price)]):[];
 const pane=id('globResults');
 pane.innerHTML=results36(s,finds,actions,dest,matches,travellers,quick)||'<div class="searchEmpty34"><p>Aucun résultat.</p>'+B3('clear:glob3','Effacer la recherche','X','sbtn')+'</div>';
 pane.scrollTop=0;
 };f.oninput(new InputEvent('input'));f.focus();f.onkeydown=async e=>{
  if(e.key==='Enter'&&!e.isComposing&&window.waitPassport6){
   e.preventDefault();
   if(!await window.waitPassport6(f)||!f.isConnected||document.activeElement!==f)return
  }
  listKeys3(e,'globResults')
 };
}
function follow3(){follow36()}
function route3(where){
 if(where==='news')renderNews3();
 if(where==='notices')renderNotices3();
 if(where==='profile')renderProfile3();
 if(where==='docs')renderLibrary();

}
function globalAction3(b,a,v,inside){
 if(action36(b,a,v,inside))return true;
 if(flowAction35(b,a,v,inside))return true;
 let fn={command3,follow3,emptyNews34:()=>{newsKey3='';newsType3='Toutes';renderNews3();focus34(id('newsQuery'));reveal34(id('newsList3'))},traveller34:()=>showPerson3(v),story3:()=>story3(+v),newsClass:()=>{if(newsType3===v)return;newsType3=v;renderNews3();reveal34(id('newsList3'),3);if(keyMode)q('.filter3 [aria-pressed=true]').focus({preventScroll:true})},new3:()=>selectCountry3(),to3:()=>selectOffer6(v,id('countryQuery')?.value||'',selection3),again3:()=>launch3(brief3.country,{program:brief3.program}),visaPDF3:()=>openAttachment(getCase(v)?.decision,false),bank3:()=>openBank3(),recharge3:()=>openRecharge3(),cap35:()=>openCapacity35(),resume3:()=>{let d=window.visaDraft3&&window.visaDraft3();if(d)resume36(d.id36);else go('home')},agency:()=>profile3('agency'),hideNews3:()=>{newsHide3=!newsHide3;renderNews3()},program3:()=>{let item=flatCatalog3[+v];launch3(item.p,{...searchParty6(),program:item.name})}};
 if(Object.hasOwnProperty.call(fn,a)){if(inside)closePop(false,true);fn[a]();return true}
 for(let handler of [window.linksAction33,window.landingAction32,window.refineAction31,window.comAction3,window.accountAction3])if(handler&&handler(b,a,v,inside))return true;
 return false;
}
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&route!=='out'){e.preventDefault();if(topLayer||q('.evcal')){const search=q('input[type=search]',overlay);if(search){search.focus();search.select()}return}command3();return}
 if(!q('.picker3')||!(e.target instanceof HTMLButtonElement)||e.defaultPrevented)return;
 if(q('.searchPanel36')&&e.target.closest('#globResults')&&!e.ctrlKey&&!e.metaKey&&e.key.length===1&&!/\s/.test(e.key)&&!e.altKey){const f=id('glob3');e.preventDefault();f.focus();f.value+=e.key;f.oninput(new InputEvent('input'));return}
 const side=['ArrowLeft','ArrowRight'].includes(e.key)&&q('.countryGrid33')&&innerWidth>850;
 if(!side&&!['ArrowUp','ArrowDown'].includes(e.key))return;
 const list=qa('.picker3 .list3 button:not(.star31):not(.ico-btn)'),i=list.findIndex(el=>el===e.target);
 if(i>=0){e.preventDefault();
 const step=side?(e.key==='ArrowLeft'?-1:1)*(document.dir==='rtl'?-1:1):(q('.countryGrid33')&&innerWidth>850?2:1)*(e.key==='ArrowUp'?-1:1);
 const next=i+step;if(next<0)(q('.picker3 input')||list[list.length-1]).focus();else if(next<list.length)list[next].focus()
}
})

const stories3=readStories();

;
