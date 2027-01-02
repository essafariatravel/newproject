// Optional agency assistance, independent of e-mail preferences. Only opaque
// catalogue IDs and bounded stages leave this tab. No draft, amount or URL.
const agencyJourney=(()=>{
 const recent=new Map();
 let state=null,saving=false,requestId=0,pending=Promise.resolve(),inFlight=0;
 const available=()=>live.me.admin&&live.can.create;
 const url='/api/agency/journey';
 const labels=()=>{
   const text={
     fr:['Accompagnement de votre agence','J’autorise le suivi de mon parcours visa',
       'ESSAFARIA peut utiliser les destinations, les formules, les tarifs affichés et les étapes de demande des 30 derniers jours pour personnaliser ses conseils. Aucune donnée voyageur. Ce choix reste facultatif, révocable ici et indépendant des e-mails commerciaux.',
       'Choix enregistré.','Enregistrement impossible. Vérifiez votre choix.','Préférence indisponible.','Réessayer','Enregistrement…'],
     en:['Agency support','Allow tracking of my visa workflow',
       'ESSAFARIA may use destinations, visa options, price views and request steps from the past 30 days to tailor advice. No traveller data. This optional setting can be turned off here and is separate from marketing emails.',
       'Preference saved.','Could not save. Check your setting.','Preference unavailable.','Retry','Saving…'],
     ar:['مرافقة وكالتكم','أوافق على تتبّع خطوات طلب التأشيرة',
       'يمكن لإيسافاريا استخدام الوجهات والصيغ والأسعار المعروضة ومراحل الطلب خلال آخر 30 يومًا لتخصيص النصائح. لا تُسجّل بيانات المسافرين. هذا الخيار اختياري ومستقل عن الرسائل التجارية، ويمكن إلغاؤه هنا.',
       'تم حفظ الخيار.','تعذّر الحفظ. تحقّق من خيارك.','الخيار غير متاح.','إعادة المحاولة','جارٍ الحفظ…']
   };
   return text[prefs3.lang]||text.fr
 };
 function control(){
   if(!available())return '';
   const c=labels();
   return '<section translate="no"><h3>'+c[0]+'</h3><p class="mini3" id="journeyInfo">'+c[2]+'</p>'+
     '<label class="prCheck"><input type="checkbox" id="journeyChoice" aria-describedby="journeyInfo journeyStatus" disabled>'+c[1]+'</label>'+
     '<p class="mini3" id="journeyStatus" role="status"></p><button id="journeyRetry" type="button" class="sbtn" hidden>'+c[6]+'</button></section>'
 }
 function refresh(message=''){
   const box=id('journeyChoice'),retry=id('journeyRetry');
   if(!(box instanceof HTMLInputElement)||!retry)return;
   box.disabled=saving||!state;
   box.checked=!!state?.enabled;
   retry.hidden=!!state||saving;
   id('journeyStatus').textContent=message
 }
 async function postChoice(fields){
   return withDeadline(async signal=>{
     const res=await fetch(url,{method:'POST',body:new URLSearchParams(fields),signal,
       headers:{'x-panorama-scope':live.scope},credentials:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'origin'});
     if(!res.ok)throw Error();
     const value=await res.json();
     if(typeof value?.enabled!=='boolean'||typeof value.revision!=='string')throw Error();
     return value
   },5000)
 }
 async function load(){
   if(saving||!available())return;
   const ticket=++requestId;
   try{
     const value=await postChoice({action:'status'});
     if(ticket!==requestId)return;
     state=value;
     refresh()
   }catch{
     if(ticket!==requestId)return;
     state=null;refresh(labels()[5])
   }
 }
 async function change(enabled){
   if(!state||saving||!available())return;
   ++requestId;
   const revision=state.revision;
   saving=true;state=null;recent.clear();refresh(labels()[7]);
   try{
     const value=await postChoice({action:'choice',enabled:enabled?'on':'off',revision});
     if(value.enabled!==enabled)throw Error();
     state=value
   }catch{
     state=null
   }finally{
     saving=false;refresh(labels()[state?3:4])
   }
 }
 function mount(){
   const box=id('journeyChoice'),retry=id('journeyRetry');
   if(!(box instanceof HTMLInputElement)||!retry)return;
   box.onchange=e=>{if(e.isTrusted)void change(box.checked)};
   retry.onclick=()=>{void load()};
   if(!saving)void load()
 }
 function signal(stage,offer){
   try{
     if(!state?.enabled||saving||leavingPortal||document.hidden||!offer?.countryId||!offer.id||inFlight>=12)return;
     const {revision}=state;
     const countryId=offer.countryId;
     const visaTypeId=stage==='destination'?'':offer.id;
     const key=stage+'|'+countryId+'|'+visaTypeId,now=Date.now();
     for(const [k,t] of recent)if(now-t>=60000)recent.delete(k);
     if(recent.has(key)||recent.size>=30)return;
     recent.set(key,now);inFlight++;
     const fields=new URLSearchParams({action:'signal',stage,revision,countryId});
     if(visaTypeId)fields.set('visaTypeId',visaTypeId);
     pending=pending.then(async()=>{
       if(!state?.enabled||state.revision!==revision||leavingPortal)return;
       const response=await withDeadline(s=>fetch(url,{method:'POST',body:fields,signal:s,
         headers:{'x-panorama-scope':live.scope},credentials:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'origin'}),2500);
       if([401,403,409].includes(response.status)&&state?.revision===revision){state=null;refresh(labels()[5])}
     }).catch(()=>{}).finally(()=>{inFlight--})
   }catch{/* The purchase flow never depends on assistance. */}
 }
 // Require a visible price, never count the entire catalogue when a page loads.
 function price(node,offer){
   try{
     if(!state?.enabled||!node||!offer||typeof IntersectionObserver==='undefined')return;
     const revision=state.revision;
     let timer;
     const observer=new IntersectionObserver(entries=>{
       const last=entries.at(-1);
       clearTimeout(timer);
       if(!last||last.intersectionRatio<0.75)return;
       timer=setTimeout(()=>{
         if(!node.isConnected||document.hidden||state?.revision!==revision)return;
         const r=node.getBoundingClientRect();
         const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
         if(r.width&&r.height&&top&&(node.contains(top)||top.contains(node))){
           signal('price',offer);observer.disconnect()
         }
       },600)
     },{threshold:0.75});
     observer.observe(node);
     setTimeout(()=>{clearTimeout(timer);observer.disconnect()},30000)
   }catch{/* A missing visibility API means an unmeasured price. */}
 }
 queueMicrotask(()=>{if(!id('journeyChoice'))void load()});
 return {control,mount,signal,price}
})();

/* Compte et agence */
(function(){
 const sections={me:['Mon compte','UserRound'],agency:['Profil de l’agence','Building2'],prefs:['Préférences','SlidersHorizontal'],lang:['Langue','Languages'],help:['Assistance','CircleHelp']};
 const agency={...live.agency};

 const fields={name:'Nom de l’agence',addr:'Adresse',city:'Ville',email:'E-mail',tel:'Téléphone',bill:'Raison sociale',tax:'Identifiant fiscal'};
 let tab='me',mode='',security=null;
 window.agencyName31=()=>agency.name;
 const editable=['tel','addr','city'];
 const securityActions={USER_LOGIN:'Connexion',PASSWORD_CHANGED:'Modification du mot de passe',
   SESSION_REVOKED:'Session révoquée',AGENCY_OTHER_SESSIONS_REVOKED:'Session révoquée',
   AGENCY_CONTACT_UPDATED:'Coordonnées mises à jour',AGENCY_LOGO_UPLOADED:'Logo ajouté',AGENCY_LOGO_REMOVED:'Logo retiré'};
 function dateLabel(at){return when(isoDay(at))+' · '+timeOf(at)}
 async function loadSecurity(){
  security=await operation('security');
  const el=id('prCount');
  if(el)el.textContent=security.devices.length+(security.devices.length>1?' sessions actives':' session active');
  const changed=security.passwordChangedAt;
  if(id('prLastChange'))id('prLastChange').textContent=changed?
    'Dernier changement le '+when(isoDay(changed)):'Aucun changement enregistré';
  return security
 }
 async function changeLogo(remove=false){
  if(!live.me.admin)return;
  const file=id('pr-logo')?.files[0];
  if(!remove&&!file)return;
  await operation(remove?'removeLogo':'logo',remove?{}:{file});
  await refreshWorkspace('agency');
  Object.assign(agency,live.agency);
  closeDrawer(false);
  if(route==='profile')renderProfile3();
  toast(remove?'Logo retiré':'Logo mis à jour')
 }

 const self=()=>live.me.name;
 const B=B3,primary=(a,label,ic)=>B(a,label,ic,'btn primary'),note=t=>'<p class="mini3">'+t+'</p>';
 const row=(label,txt,btn='')=>'<div class="strip3"><div><strong>'+label+'</strong><small>'+txt+'</small></div>'+btn+'</div>';
 const box=(label,body)=>drawer(label,'<div class="pr3">'+body+'<p role="alert" id="prErr" class="warn"></p></div>','profile');
 const err=txt=>{id('prErr').textContent=txt;id('prErr').scrollIntoView({block:'nearest'})};
 const field=(key,name,v)=>'<label><span>'+name+'</span><input class="field" autocomplete="off" id="pr-'+key+'" maxlength="80" value="'+esc(v)+'"></label>';
 const pick=(key,name,options,v)=>'<label><span>'+name+'</span><select class="field" id="pr-'+key+'">'+options.map(([k,t])=>'<option value="'+esc(k)+'" '+(v===k?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
 const check=(k,t,on)=>'<label class="prCheck"><input type="checkbox" id="pr-'+k+'" '+(on?'checked':'')+'>'+t+'</label>';
 const editField=k=>/** @type {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement} */(id('pr-'+k));
 const val=k=>editField(k).value.trim();
 const done=msg=>{
  closeDrawer(false);
  if(tab==='help'&&route==='profile'){
   const name=q('.pg3 p',view);if(name)name.textContent=agency.name
  }else renderProfile3();
  if(keyMode)focus34(q(tab==='agency'?'[data-do=prEdit]':tab==='me'?'[data-do=prPassword]':'[data-do=prBilling36]',view));
  toast(msg)
 };
 const faq=[
 ['Demandes','Comment reprendre une demande ?','Depuis l’accueil, sélectionnez « Reprendre le brouillon ». Le brouillon reste disponible tant que la page est ouverte.','go:home','Accueil'],
 ['Documents','Ma pièce est-elle bien ajoutée ?','« Ajouté » signifie que la pièce figure dans le dossier en préparation. Elle sera transmise à la confirmation de la demande. Un agent pourra ensuite demander un remplacement.','go:docs','Documents'],
 ['Documents','Comment remplacer un document ?','Ouvrez le dossier à compléter. Consultez le motif de la demande, choisissez le nouveau fichier, puis confirmez l’envoi.','go:cases','Dossiers'],
 ['Portefeuille','Pourquoi mon solde reste-t-il inchangé ?','Retrouvez la demande dans Portefeuille, puis Recharges. Le solde change dès que le virement est confirmé.','prTopups33','Recharges'],
 ['Compte','Où consulter les coordonnées de facturation ?','Consultez le profil de votre agence. Pour une correction, contactez ESSAFARIA.','prBilling36','Profil de l’agence'],
 ['Suivi','Où demander des nouvelles d’un dossier ?','Ouvrez le fil du dossier depuis Messages pour retrouver les échanges avec ESSAFARIA.','go:messages','Messages'],
 ['Portefeuille','Comment télécharger le reçu ?','Ouvrez la transaction puis choisissez « Télécharger le reçu PDF ». Vous pouvez chercher par référence, voyageur ou montant.','prReceipt6','Transactions'],
 ['Portefeuille','Où trouver mon relevé ?','Choisissez la période dans Transactions, puis Exporter. Le relevé PDF couvre toute la période. Les fichiers Excel et CSV suivent les filtres.','prStatement6','Exporter'],
 ['Portefeuille','Ma recharge a été refusée. Que faire ?','Ouvrez la recharge refusée. Vérifiez le motif et le justificatif avant de corriger la demande.','prRejected6','Recharges refusées'],
 ['Compte','Comment modifier mon mot de passe ?','Munissez-vous de votre mot de passe actuel. Si vous l’avez oublié, utilisez « Mot de passe oublié » sur la page de connexion.','prPassword','Modifier le mot de passe'],
 ['Portefeuille','Où trouver le RIB pour un virement ?','Copiez le RIB dans Coordonnées bancaires. Après le virement, déclarez le montant et joignez le justificatif.','prBank6','Coordonnées bancaires']
 ];
 const topics=['Tous les sujets',...new Set(faq.map(f=>f[0]))];
 const aliases36=[
  'reprendre brouillon interrompu récupération draft saved unfinished مسودة استئناف',
  'fichier ajouter ajout import envoyé joint téléverser joindre pdf jpg photo passeport upload sent passport ملف رفع صورة إرفاق جواز',
  'pièce remplacement corriger rejet refus modifier correction replacement missing rejected replace استبدال رفض تعويض تعديل',
  'argent paiement recharger virement recharge crédit balance money top up transfer funding الدفع تحويل شحن الرصيد',
  'facture nif fiscal facturation modifier coordonnées adresse invoice billing tax id فاتورة فواتير ضريبي',
  'délai échange discussion support suivi contacter conversation référence visa statut problème tracking status update message chat متابعة تواصل حالة',
  'reçu télécharger paiement pdf justificatif ticket transaction download receipt payment proof pdf إيصال تحميل تنزيل وصل الدفع المعاملة',
  'relevé compte bancaire portefeuille télécharger exporter pdf excel csv transactions historique wallet account statement download export كشف حساب المحفظة تحميل تنزيل تصدير',
  'virement refusé recharge refusée rejetée refus rejet refusés rejeté corriger correction demande motif funding rejected declined transfer refused top-up topup recharge رفض مرفوضة مرفوض المرفوضة المرفوض الشحن التحويل شحن',
  'changer modifier mot de passe oublié réinitialiser connexion mdp password forgot forgotten change reset sign in نسيت تغيير استعادة كلمة المرور سر السر',
  'rib coordonnées banque bancaire compte virement faire recharge recharger bank transfer details payment تحويل حساب بنكي البيانات البنكية شحن'
 ];
 function showFAQ(){
  const field=id('pr-search'),term=norm(field.value),topic=+val('topic'),host=id('prAnswers');
  const number=refTerm34(term).match(/^(?:evt?-?)?[\d-]+[a-z0-9-]*$/i);
  const r=term&&rows.find(d=>refTerm34(d.ref)===refTerm34(term)||(number&&refTerm34(d.ref).replace(/^evt?-?/i,'')===refTerm34(term)));

  field.type='search';
  if(r){
   const task=r.status==='ready'&&r.decision&&!r.cancelPending?B('dsDownload:'+dsDocKey6(r.ref,r.decision),'Télécharger le visa','Download'):r.status==='draft'&&live.can.create?B('dsResume:'+r.ref,'Reprendre','FilePenLine'):dsTodo(r)?B('reprompt:'+r.ref,'Compléter le dossier','Upload'):live.can.post?B('quickMsg35:'+r.ref,'Écrire à ESSAFARIA','MessageSquare'):'';
   host.innerHTML=row(esc(r.name),esc(r.ref)+' · '+esc(translate3(r.country))+' · '+esc(translate3(dsLabel(r))),'<div class="prQuick36">'+B('case:'+r.ref,'Voir le dossier','Folder')+task+'</div>');
   return
  }
  const keys=term.split(/[\s,.'’?!،؟]+/).filter(w=>w.length>1&&!/^(comment|pour|des?|le|la|les|une?|mon|mes|ma|je|peux|how|can|do|my|an|the|to|كيف|هل|عن|في|ما)$/.test(w));
  const matches=faq.filter((f,i)=>{
   if(topic&&f[0]!==topics[topic])return false;
   const words=norm(f.slice(0,3).concat(f.slice(0,3).map(v=>translate3(v)),aliases36[i]).join(' '));
   return (keys.length?keys:[term]).every(k=>words.includes(k))
  });
  host.innerHTML=matches.map(([topic,title,answer,cmd,label])=>{
   const restricted=!live.can.ledger&&(topic==='Portefeuille'||cmd==='prBilling36')||
     !live.can.create&&cmd==='go:home'||!live.can.post&&cmd==='go:messages';
   const manager=!live.can.fund&&(cmd==='prRejected6'||cmd==='prBank6');
   const body=note(restricted||manager?'Contactez le responsable de votre agence.':answer);
   const link=restricted?'':B(cmd,label,'ArrowUpRight','tiny');
   return '<details'+(matches.length===1?' open':'')+'><summary>'+title+icon('ChevronDown',18)+'</summary><div class="answer36">'+body+link+'</div></details>'
  }).join('')||note(number?'Référence introuvable. Vérifiez le numéro du dossier.':'Aucune réponse trouvée. Essayez un autre mot ou contactez ESSAFARIA.')+B('prClear','Voir toutes les réponses','RotateCcw','sbtn')
 }
 function editLabel36(){
  return personal34?'Reprendre la saisie':'Modifier'
 }
 function syncDraft36(){
  const el=q('.prRecord [data-do=prEdit]',view);
  if(el)el.innerHTML=icon(personal34?'FilePenLine':'Pencil',18)+editLabel36()
 }
 const literal36=value=>'<bdi translate="no">'+esc(value)+'</bdi>';
 function agencyInfo(){
  const mark=agency.logo?'<img src="'+esc(agency.logo)+'" style="width:100%;height:100%;object-fit:contain" alt="">':icon('Compass',34);
  const button=live.me.admin?B('prEdit',editLabel36(),personal34?'FilePenLine':'Pencil'):'';
  const billing=live.can.ledger?'<h3>Facturation</h3>'+detail(fields.bill,literal36(agency.bill||agency.legal||'—'))+detail(fields.tax,literal36(agency.tax||'—'))+detail('Devise','DZD'):'';
  return '<div class="prRecord"><div class="prLogo">'+mark+'</div><div><h2>'+literal36(agency.name)+'</h2>'+note('Agence active')+'</div>'+button+'</div><h3>Coordonnées</h3>'+
   ['email','tel','addr'].map(k=>{
    const value=k==='addr'?[agency.addr,agency.city].filter(Boolean).join(' · '):agency[k];
    return detail(fields[k],literal36(value||'—'))
   }).join('')+billing
 }
 let personal34=null,emails34={};
 function editAgency(initial='tel'){
  if(!live.me.admin)return;


  box('Modifier l’agence','<h2>Coordonnées</h2>'+editable.map(k=>field(k,fields[k],agency[k])).join('')+
   '<label><span>Logo de l’agence</span><input class="field" id="pr-logo" type="file" accept="image/png,image/jpeg,image/webp"></label>'+
   note('PNG, JPG ou WebP · 2 Mo maximum')+B('prLogo','Enregistrer le logo','Upload')+
   (agency.logo?B('prRemoveLogo','Retirer le logo','Trash2'):'')+
   '<div class="sticky34">'+primary('prSave','Enregistrer','Check')+B('prRevert','Effacer les modifications','RotateCcw','sbtn')+'</div>');
  const form=/** @type {HTMLElement} */(id('pr-tel').closest('.pr3')),revert=q('[data-do=prRevert]',form),upload=q('[data-do=prLogo]',form);

  form.closest('.sheet').classList.add('prAgency36');
  for(const k in personal34||{})editField(k).value=personal34[k];
  const update=()=>{if(undo34&&q('#alerts .undo34'))hideAlert34();upload.disabled=!id('pr-logo').files.length;const keys=editable;personal34=keys.every(k=>agency[k]===editField(k).value)?null:Object.fromEntries(keys.map(k=>[k,editField(k).value]));revert.hidden=!personal34;q('[data-do=prSave]',form).disabled=!personal34;syncDraft36()};
  id('pr-tel').type='tel';id('pr-tel').maxLength=40;id('pr-addr').maxLength=300;
  form.addEventListener('input',update);form.addEventListener('change',update);update();
  form.addEventListener('keydown',e=>{
   if(!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();q('[data-do=prSave]',form).click()}
  });
  id('pr-tel').dir='ltr';
  for(const key of ['addr','city'])id('pr-'+key).dir='auto';
  if(keyMode)focus34(id('pr-'+initial),true)


 }
 async function saveAgency(){

  if(val('tel')&&(!/^\+?[\d٠-٩۰-۹ .()\-]+$/.test(val('tel'))||!/^\d{6,15}$/.test(val('tel').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace(/\D/g,''))))return invalid34(id('pr-tel'),'Vérifiez le numéro de téléphone.');
  await operation('contact',{phone:val('tel'),city:val('city'),addressLine:val('addr')});
  await refreshWorkspace('agency');Object.assign(agency,live.agency);personal34=null;
  done('Profil de l’agence mis à jour')

 }
 function me(){
  return '<div class="prRecord"><div class="prLogo">'+esc(self()[0])+'</div><div><h2>'+literal36(self())+'</h2>'+note(literal36(live.me.email))+'</div>'+B('logout3','Se déconnecter','LogOut')+'</div><h3>Sécurité</h3>'+
   row('Mot de passe','<span id="prLastChange">…</span>',B('prPassword','Modifier','KeyRound'))+
   row('Appareils et connexions','<span id="prCount">…</span>',B('prDevices','Gérer','Monitor'))
 }
 async function sessions(){
  const {devices,events}=await loadSecurity();
  if(tab!=='me'||route!=='profile')return;
  box('Appareils et connexions','<h2>Sessions actives</h2>'+
    devices.map(d=>row(esc(d.label),(d.id?'':'Cet appareil · ')+esc(dateLabel(d.at)),d.id?B('prRevoke:'+d.id,'Révoquer','X'):'')).join('')+
    '<h3>Historique des connexions</h3>'+events.map(e=>detail(esc(securityActions[e.action]||'Activité'),esc(dateLabel(e.at)))).join(''))


 }
 let channelState;
 function channels(){
  return operation('channels',{lang:prefs3.lang})
 }
 function refreshChannels(){
   const service=id('pr-service'),news=id('pr-news');
   if(!service||!news)return;
   const direct=location.pathname==='/portal/profile/marketing'&&starting;
   channels().then(value=>{
    if(!service.isConnected)return;
    channelState=value;
    service.checked=value.service;
    news.checked=value.status==='consented';
    news.disabled=false;
    if(direct&&route==='profile'&&tab==='prefs'&&!topLayer)showChannels(value);
   }).catch(error=>{if(service.isConnected)reportFailure(error,id('prErr'))})
 }
 function showChannels(state){
   const c=state.copy;
   const frequencies=['none','daily','weekly','monthly'];
   const selected=state.status==='unknown'&&state.pending||state.frequency;
   const options=state.options.slice().sort((a,b)=>a.label.localeCompare(b.label,prefs3.lang));
   const choices=options.map(o=>'<label class="prCheck"><input type="checkbox" value="'+esc(o.code)+'" name="destinations" '+(state.destinations.includes(o.code)?'checked':'')+'>'+esc(o.label)+'</label>').join('');
   const interest=options.filter(o=>state.destinations.includes(o.code)).map(o=>o.label).join(' · ');
   box(c.title,note(esc(c.intro))+detail(esc(c.email),literal36(live.agency.email))+
     note(esc(c[state.status]))+(state.canEdit?
       pick('frequency',c.frequency,frequencies.map(f=>[f,c[f]]),selected)+
       '<h3>'+esc(c.destinations)+'</h3>'+note(esc(c.all))+'<div id="pr-destinations">'+choices+'</div>'+
       check('consent',esc(c.consent),false)+primary('prBulletin',c.save,'Check'):
       detail(esc(c.frequency),esc(c[state.frequency]))+(interest?detail(esc(c.destinations),esc(interest)):'')+
       note(state.status==='suppressed'?esc(c.blocked):'Ces préférences sont en lecture seule.')));
   const list=id('pr-destinations');
   if(list)list.style.cssText='max-height:26dvh;overflow:auto;display:grid;gap:9px;margin:14px 0';
 }
 async function saveChannels(){
   const frequency=val('frequency'), consent=id('pr-consent').checked;
   if(frequency!=='none'&&!consent){err(translate3('Confirmez votre accord pour recevoir ces e-mails.'));id('pr-consent').focus();return}
   const destinations=qa('input[name=destinations]:checked',overlay).map(el=>el.value);
   await operation('bulletin',{frequency,consent:consent?'on':undefined,destinations});
   closeDrawer(false);refreshChannels();toast(channelState.copy.saved)
 }
 function preferences(){
  return '<div class="heading36"><h2>Préférences de travail</h2><span role="status" id="auto36">'+icon('Check',16)+'Enregistrement automatique</span></div><div class="prGrid">'+pick('nation','Nationalité par défaut',live.nationalities.map(n=>[n[1],n[prefs3.lang==='ar'?3:prefs3.lang==='en'?2:1]]).sort((a,b)=>a[1].localeCompare(b[1],prefs3.lang)),prefs3.nationality)+pick('sort','Tri des dossiers',Object.entries(orderOpts),prefs3.sort)+pick('density','Densité',[['standard','Standard'],['compact','Compacte']],prefs3.density)+'</div><h3>Destinations de l’accueil</h3><div class="prGrid prFav">'+prefs3.favorites.map((p,i)=>pick('fav'+i,'Choix '+(i+1),countries3.map(c=>[c,c]),p)).join('')+'</div><h3>Communications</h3><div class="prGrid">'+check('sound','Son des notifications',prefs3.sound)+
   check('service','Suivi par e-mail',!!channelState?.service)+check('news','Actualités visas',channelState?.status==='consented')+
   '</div>'+note('Le suivi des dossiers par e-mail est géré par ESSAFARIA.')+agencyJourney.control()+'<p role="alert" id="prErr" class="warn"></p>'
 }
 function savePrefs(){
  const old={favorites:[...prefs3.favorites],sound:prefs3.sound,nationality:prefs3.nationality,density:prefs3.density,sort:prefs3.sort};
  const last=document.activeElement?.id;
  const fav=prefs3.favorites.map((_,i)=>val('fav'+i));
  if(new Set(fav).size!==fav.length)return err('Choisissez quatre destinations différentes.');
  prefs3.favorites=fav;prefs3.sound=id('pr-sound').checked;
  prefs3.nationality=val('nation');prefs3.density=val('density');prefs3.sort=val('sort');if(typeof caseOrder!=='undefined')caseOrder=prefs3.sort;
  document.body.dataset.density=prefs3.density;
  const applyPrevious=()=>{
    Object.assign(prefs3,old);caseOrder=old.sort;document.body.dataset.density=old.density;
    if(route==='profile'&&tab==='prefs'){renderProfile3();if(last&&id(last))focus34(id(last));reveal34(q('.prGrid',view),3)}
  };
  persistPreferences().then(()=>{
   if(route!=='profile'||tab!=='prefs')return;
   pulse34(q('#auto36 svg'));
   toast('Préférences enregistrées','success',()=>{applyPrevious();persistPreferences().catch(e=>reportFailure(e))});
  }).catch(e=>{applyPrevious();reportFailure(e)})

 }
 function languages(){
  return '<h2>Langue du portail</h2>'+[['fr','Français'],['en','English'],['ar','العربية']].map(([k,t])=>action('lang3:'+k,'<b translate="no" lang="'+k+'" dir="auto">'+t+'</b>'+icon(prefs3.lang===k?'CircleCheck':'Circle',21),'prLanguage','aria-pressed="'+(prefs3.lang===k)+'"')).join('')
 }
 function help(){
  return '<div class="heading36"><h2>Comment pouvons-nous vous aider ?</h2>'+B('prContact','Préparer un e-mail','Mail')+'</div><div class="prHelp">'+field('search','Question ou référence du dossier','')+pick('topic','Rubrique',topics.map((s,i)=>[i,s]),0)+'</div><div id="prAnswers" aria-live="polite"></div><div class="hours36">'+icon('Clock',17)+note(esc(live.contact.officeHours||live.contact.phone||live.contact.email||agency.name))+'</div>'
 }
 function contact(){
  box('Assistance','<h2>Préparer un e-mail</h2>'+note(esc(live.contact.email||'Copiez le message dans votre messagerie.'))+pick('subject','Sujet',['Demandes','Documents','Portefeuille','Compte','Autre'].map(c=>[c,c]),'Demandes')+field('ref','Référence du dossier, si utile',mode||'')+'<label><span>Message à copier</span><textarea id="prMail" class="field" rows="9"></textarea></label>'+primary('prCopy','Copier le message','Copy'));
  const area=id('prMail'),key=prefs3.lang+'|'+mode;
  const draft=emails34[key];
  if(draft){area.value=draft.value;area.dataset.last=draft.last;id('pr-ref').value=draft.ref;id('pr-subject').value=draft.subject}
  else fillMail();
  area.setAttribute('dir','auto');
  const record=()=>{emails34[key]={value:area.value,last:area.dataset.last,ref:val('ref'),subject:val('subject')};q('[data-do=prCopy]').disabled=!area.value.trim()};
  area.oninput=area.onchange=record;area.remember34=record;record()
 }
 function fillMail(){
  const area=id('prMail'),prev=area.value,edited=area.dataset.last!==undefined&&prev!==area.dataset.last;
  const subject=val('subject'),ref=val('ref')?' · '+val('ref'):'',name=self()+' · '+agency.name;
  const source={
   fr:['À','Objet','Bonjour,\n\nPouvez-vous m’aider au sujet de '+({Demandes:'ma demande',Documents:'mes pièces',Portefeuille:'mon solde',Compte:'mon accès',Autre:'mon espace agence'})[subject]+' ?\n\nMerci,'],
   en:['To','Subject','Hello,\n\nCould you help me with '+({Demandes:'my application',Documents:'my documents',Portefeuille:'my balance',Compte:'my account',Autre:'my agency portal'})[subject]+'?\n\nThank you,'],
   ar:['إلى','الموضوع','مرحبًا،\n\nأرجو مساعدتي بخصوص '+({Demandes:'طلبي',Documents:'مستنداتي',Portefeuille:'رصيدي',Compte:'حسابي',Autre:'بوابة الوكالة'})[subject]+'.\n\nشكرًا،']
  }[prefs3.lang||'fr'];
  const top=(live.contact.email?source[0]+' : '+live.contact.email+'\n':'')+source[1]+' : '+translate3(subject)+ref+'\n\n';
  const full=top+source[2]+'\n'+name;
  area.value=edited?(prev.includes('\n\n')?top+prev.slice(prev.indexOf('\n\n')+2):prev):full;
  area.dataset.last=full;area.remember34?.()
 }
 const screens={agency:agencyInfo,me,prefs:preferences,lang:languages,help};
 window.profile3=function(k){tab=Object.prototype.hasOwnProperty.call(screens,k)?k:'me';go('profile');
   selectedLink('profile',null,{tab:({agency:'agency',prefs:'preferences',lang:'language',help:'support'})[tab]})};
 window.renderProfile3=function(){
  view.innerHTML=H3('Mon espace',escShort())+'<section class="split3"><nav class="side3" aria-label="Réglages">'+Object.entries(sections).map(([k,[t,ic]])=>action('profile3:'+k,icon(ic)+t,'','aria-pressed="'+(tab===k)+'"')).join('')+'</nav><div class="detail3 pr3">'+screens[tab]()+'</div></section>';
  if(tab==='me')loadSecurity().catch(error=>reportFailure(error)); const org=q('.pg3 p',view);if(org)org.setAttribute('translate','no');
  if(tab==='help'){
   showFAQ();
   const input=id('pr-search');input.setAttribute('aria-controls','prAnswers');input.placeholder='Passeport, recharge, référence…';
   input.addEventListener('keydown',e=>{
    if(e.isComposing||e.defaultPrevented)return;
    if(e.key==='Escape'&&input.value){e.preventDefault();input.value='';showFAQ()}
    if(e.key==='Enter'||e.key==='ArrowDown'){
     const result=q('#prAnswers details[open] button,#prAnswers summary,#prAnswers button');
     if(result){e.preventDefault();if(e.key==='Enter'&&result.matches('summary')&&result.parentElement instanceof HTMLDetailsElement)result.parentElement.open=true;focus34(result,true)}
    }
   })
  }
  if(tab==='prefs'){const favs=qa('.prFav select');let previous=favs.map(el=>el.value);
  const show=(el,motion)=>{let img=q('img',el.parentElement);if(!img){img=new Image();img.alt='';el.before(img)}img.src=photos[el.value];if(motion)reveal34(img,3)};
  favs.forEach((el,i)=>{show(el,false);el.onchange=()=>{let j=previous.indexOf(el.value);if(j!==i&&j>=0){favs[j].value=previous[i];show(favs[j],true)}show(el,true);previous=favs.map(f=>f.value)}});
   id('pr-service').disabled=true;
   id('pr-news').disabled=true;
   id('pr-news').setAttribute('aria-haspopup','dialog');
   refreshChannels();
   agencyJourney.mount();
   id('pr-news').onclick=e=>{e.preventDefault();if(channelState)showChannels(channelState)};

   q('.detail3.pr3',view).addEventListener('change',e=>{
    if(e.target instanceof Element&&e.target.closest('.prGrid')&&!['pr-service','pr-news'].includes(e.target.id))savePrefs()
   })
  }
 };
 function escShort(){return agency.name}

 window.helpContact3=function(ref=''){mode=ref;contact();mode=''};
 document.addEventListener('input',e=>{if(!(e.target instanceof Element))return;if(e.target.id==='pr-search')showFAQ();if(e.target.id==='pr-ref')fillMail()});
 document.addEventListener('change',e=>{if(!(e.target instanceof Element))return;if(e.target.id==='pr-topic')showFAQ();if(e.target.id==='pr-subject')fillMail()});

 function walletHelp6(kind){
  if(!live.can.ledger)return;
  if(waitForSection('finance',()=>walletHelp6(kind)))return;
  if(kind==='reject'){
   openRecharge33();
   const filter=/** @type {HTMLSelectElement} */(id('cxkind'));
   if(filter){filter.value='Refusée';filter.dispatchEvent(new Event('change',{bubbles:true}));focus34(filter,true)}
   return
  }
  showTransactions();
  if(kind==='statement')q('[data-cx="export"]',view)?.click();
  else if(id('cxwsearch'))focus34(id('cxwsearch'),true)
 }
 window.accountAction3=function(b,a,v,inside){
  if(!['profile3','logout3','lang3'].includes(a)&&!a.startsWith('pr'))return false;
  const goOut=async()=>{if(!allowLeave6())return;await operation('logout');endSession(false)};
  const commands={
   profile3:()=>profile3(v),logout3:goOut,
   lang3:async()=>{await operation('language',{lang:v});prefs3.lang=v;if(window.applyLanguage3)window.applyLanguage3(v);head();if(route==='profile'){renderProfile3();const active=q('.prLanguage[aria-pressed=true]');if(active){focus34(active);pulse34(q('svg',active))}}},
   prReceipt6:()=>walletHelp6('receipt'),prStatement6:()=>walletHelp6('statement'),
   prRejected6:()=>walletHelp6('reject'),prBank6:()=>openBank3(),
   prBilling36:()=>profile3('agency'),prTopups33:()=>openRecharge33(),prEdit:()=>editAgency(),prRevert:()=>{const undo=personal34;personal34=null;editAgency();toast('Coordonnées rétablies','info',()=>{personal34=undo;syncDraft36();if(id('pr-tel'))editAgency()})},prSave:saveAgency,prPrefs:savePrefs,prDevices:sessions,
   prRevoke:()=>{
    const device=security?.devices.find(d=>d.id&&d.id===v);if(!device)return;
    box('Fermer cette session ?','<h2>'+esc(device.label)+'</h2>'+note(esc(dateLabel(device.at)))+note('Vous resterez connecté sur cet ordinateur.')+primary('prRevokeConfirm:'+v,'Fermer cette session','LogOut')+B('prDevices','Annuler','','btn ghost'))
   },
   prRevokeConfirm:async()=>{await operation('revoke',{id:v});await sessions();toast('Session révoquée')},
   prPassword:()=>box('Sécurité','<h2>Modifier le mot de passe</h2>'+
     note('Après le changement, les autres sessions seront fermées. Votre session sera renouvelée.')+
     row('Mot de passe actuel','Requis à l’étape suivante')+
     row('Nouveau mot de passe','Entre 12 et 200 caractères')+
     primary('prConfirm','Continuer','KeyRound')),
   prConfirm:()=>location.assign('/change-password'),
   prBulletin:saveChannels,prLogo:()=>changeLogo(),
   prRemoveLogo:()=>box('Retirer le logo ?','<h2>'+esc(agency.name)+'</h2>'+primary('prRemoveConfirmed','Retirer le logo','Trash2')+B('prEdit','Annuler','','btn ghost')),
   prRemoveConfirmed:()=>changeLogo(true),

   prContact:()=>{const r=q('#prAnswers [data-do^="case:"]');helpContact3(r?r.dataset.do.split(':')[1]:'')},prClear:()=>{id('pr-topic').value='0';id('pr-search').value='';showFAQ();focus34(id('pr-search'));reveal34(id('prAnswers'))},
   prCopy:()=>{id('prMail').select();let ok=false;try{ok=document.execCommand('copy')}catch{}toast(ok?'Message copié':'Copiez la sélection avec votre clavier')}
  };
  if(!Object.prototype.hasOwnProperty.call(commands,a))return false;
  if(inside)closePop(false,true);
  const nav=a==='profile3'&&b.closest('.side3');
  const result=commands[a]();
  if(result?.then){
   b.disabled=true;b.setAttribute('aria-busy','true');
   result.catch(e=>reportFailure(e,id('prErr'))).finally(()=>{b.disabled=false;b.removeAttribute('aria-busy')})
  }
  if(nav&&keyMode)focus34(q('.side3 [aria-pressed=true]',view));
  return true
 }
})();
window.extraTranslations3=(window.extraTranslations3||'')+`
Mon espace|My workspace|مساحتي
Comment télécharger le reçu ?|How can I download a receipt?|كيف أنزّل الإيصال؟
Ouvrez la transaction puis choisissez « Télécharger le reçu PDF ». Vous pouvez chercher par référence, voyageur ou montant.|Open the transaction and select “Download PDF receipt”. Search by reference, traveller or amount.|افتح المعاملة واختر «تنزيل الإيصال بصيغة PDF». يمكنك البحث بالمرجع أو المسافر أو المبلغ.
Où trouver mon relevé ?|Where is my statement?|أين أجد كشف الحساب؟
Choisissez la période dans Transactions, puis Exporter. Le relevé PDF couvre toute la période. Les fichiers Excel et CSV suivent les filtres.|Select a date range in Transactions, then Export. The PDF statement covers the entire period. Excel and CSV use your filters.|حدّد الفترة في المعاملات ثم اختر تصدير. يشمل كشف PDF الفترة كاملة. تتبع ملفات Excel وCSV عوامل التصفية.
Ma recharge a été refusée. Que faire ?|What if my top-up was declined?|ماذا أفعل إذا رُفض طلب الشحن؟
Ouvrez la recharge refusée. Vérifiez le motif et le justificatif avant de corriger la demande.|Open the declined top-up. Check the reason and transfer proof before correcting your request.|افتح طلب الشحن المرفوض. تحقّق من السبب وإثبات التحويل قبل تصحيح الطلب.
Recharges refusées|Declined top-ups|طلبات الشحن المرفوضة
Comment modifier mon mot de passe ?|How do I change my password?|كيف أغيّر كلمة المرور؟
Munissez-vous de votre mot de passe actuel. Si vous l’avez oublié, utilisez « Mot de passe oublié » sur la page de connexion.|Have your current password ready. If you forgot it, use “Forgot password?” on the sign-in page.|جهّز كلمة مرورك الحالية. إذا نسيتها، اختر «نسيت كلمة المرور؟» في صفحة تسجيل الدخول.
Où trouver le RIB pour un virement ?|Where can I find the bank details for a transfer?|أين أجد بيانات الحساب البنكي للتحويل؟
Copiez le RIB dans Coordonnées bancaires. Après le virement, déclarez le montant et joignez le justificatif.|Copy the RIB from Bank details. After the transfer, report the amount and attach the transfer proof.|انسخ رقم الحساب من البيانات البنكية. بعد التحويل، صرّح بالمبلغ وأرفق إثبات التحويل.
Contactez le responsable de votre agence.|Contact your agency administrator.|تواصل مع مسؤول وكالتك.
Réglages|Settings|الإعدادات
Sécurité|Security|الأمان
Appareils et connexions|Devices and sign-ins|الأجهزة وتسجيل الدخول
2 sessions actives|2 active sessions|جلستان نشطتان
1 session active|1 active session|جلسة نشطة
Gérer|Manage|إدارة
Avertissement d’inactivité|Inactivity warning|تنبيه عدم النشاط
Essayez le rappel avant déconnexion.|Preview the sign-out reminder.|جرّب التذكير قبل تسجيل الخروج.
Mot de passe|Password|كلمة المرور
Modifier le mot de passe|Change password|تغيير كلمة المرور
Mot de passe actuel|Current password|كلمة المرور الحالية
Nouveau mot de passe|New password|كلمة المرور الجديدة
Requis à l’étape suivante|Required in the next step|مطلوبة في الخطوة التالية
Entre 12 et 200 caractères|Between 12 and 200 characters|من 12 إلى 200 حرف
Aucun changement enregistré|No change recorded|لم يُسجَّل أي تغيير
Après le changement, les autres sessions seront fermées. Votre session sera renouvelée.|Your other sessions will be closed and your current session renewed after the change.|بعد التغيير، ستُغلق الجلسات الأخرى وتُجدّد جلستك الحالية.
Continuer|Continue|متابعة
Sessions actives|Active sessions|الجلسات النشطة
Cet appareil|This device|هذا الجهاز
Hier à 16 h 30|Yesterday at 16:30|أمس في 16:30
Révoquer|Revoke|إلغاء الجلسة
Historique des connexions|Sign-in history|سجل الدخول
Inactivité|Inactivity|عدم النشاط
Vous êtes toujours là ?|Still there?|هل ما زلت هنا؟
secondes.|seconds.|ثانية.
Rester connecté|Stay signed in|البقاء متصلاً
Session terminée|Signed out|انتهت الجلسة
Agence active|Active agency|وكالة نشطة
Coordonnées|Contact details|بيانات الاتصال
Nom de l’agence|Agency name|اسم الوكالة
Adresse|Address|العنوان
Téléphone|Phone|الهاتف
Facturation|Billing|الفوترة
Raison sociale|Legal name|الاسم القانوني
Identifiant fiscal|Tax ID|المعرّف الضريبي
Devise|Currency|العملة
Modifier l’agence|Edit agency|تعديل بيانات الوكالة
Boussole|Compass|بوصلة
Avion|Plane|طائرة
Globe|Globe|كرة أرضية
Compte actif|Active account|حساب نشط
Compte suspendu|Suspended account|حساب موقوف
Vous|You|أنت
Droits|Permissions|الصلاحيات
Demandes et voyageurs|Applications and travellers|الطلبات والمسافرون
Gestion des dossiers et du répertoire|Manage cases and travellers|إدارة الملفات والمسافرين
Coordonnées et facturation modifiables|Edit contact and billing details|تعديل بيانات الاتصال والفوترة
Consultation des coordonnées|View contact details|عرض بيانات الاتصال
Recharges, historique et exports|Top-ups, transactions and exports|الشحن والمعاملات والتصدير
Solde et capacité de réservation|Balance and booking capacity|الرصيد وسعة الحجز
Suspendre|Suspend|تعليق
Réactiver|Reactivate|إعادة التفعيل
Préférences de travail|Workspace preferences|تفضيلات العمل
Nationalité par défaut|Default nationality|الجنسية الافتراضية
Tri des dossiers|Case order|ترتيب الملفات
Densité|Density|الكثافة
Compacte|Compact|مضغوط
À traiter en premier|Action needed first|الأولوية للملفات العاجلة
Destinations de l’accueil|Home destinations|وجهات الصفحة الرئيسية
Choix 1|Choice 1|الاختيار 1
Choix 2|Choice 2|الاختيار 2
Choix 3|Choice 3|الاختيار 3
Choix 4|Choice 4|الاختيار 4
Communications|Communications|التواصل
Son des notifications|Notification sound|صوت الإشعارات
Suivi par e-mail|Email updates|متابعة بالبريد الإلكتروني
Choisissez quatre destinations différentes.|Choose four different destinations.|اختر أربع وجهات مختلفة.
Préférences enregistrées|Preferences saved|تم حفظ التفضيلات
Comment pouvons-nous vous aider ?|How can we help?|كيف يمكننا مساعدتك؟
Rechercher une réponse|Search for answers|البحث عن إجابة
Rubrique|Topic|الموضوع
Tous les sujets|All topics|كل المواضيع
Compte|Account|الحساب
Suivi|Tracking|المتابعة
Comment reprendre une demande ?|How can I resume an application?|كيف أستأنف طلباً؟
Ma pièce est-elle bien ajoutée ?|Has my document been added?|هل تمت إضافة وثيقتي؟
Comment remplacer un document ?|How do I replace a document?|كيف أستبدل وثيقة؟
Pourquoi mon solde reste-t-il inchangé ?|Why has my balance not changed?|لماذا لم يتغير رصيدي؟
Qui peut modifier la facturation ?|Who can edit billing details?|من يمكنه تعديل بيانات الفوترة؟
Où demander des nouvelles d’un dossier ?|Where can I ask for a case update?|كيف أستفسر عن حالة الملف؟
« Ajouté » signifie que la pièce figure dans le dossier en préparation. Elle sera transmise à la confirmation de la demande. Un agent pourra ensuite demander un remplacement.|“Added” means the document is attached to your draft. It is sent when you confirm the application. An agent can then request a replacement.|تعني «تمت الإضافة» أن الوثيقة مرفقة بالمسودة. ترسل عند تأكيد الطلب، وقد يطلب الموظف استبدالها لاحقاً.
Ouvrez le dossier à compléter. Consultez le motif de la demande, choisissez le nouveau fichier, puis confirmez l’envoi.|Open the incomplete case. Read the request, choose the new file and confirm.|افتح الملف الناقص. اقرأ سبب الطلب واختر الملف الجديد ثم أكّد الإرسال.
Retrouvez la demande dans Portefeuille, puis Recharges. Le solde change dès que le virement est confirmé.|Track your transfer under Wallet, then Top-ups. The balance changes when the transfer is confirmed.|تابع طلبك من قسم الشحن في المحفظة. يتغير الرصيد فور تأكيد التحويل.
Ouvrez le fil du dossier depuis Messages pour retrouver les échanges avec ESSAFARIA.|Open the case in Messages to view your conversation with the team.|افتح محادثة الملف في الرسائل لعرض مراسلات الفريق.
Contacter ESSAFARIA|Contact ESSAFARIA|التواصل مع ESSAFARIA
Dimanche au jeudi, 9 h à 17 h|Sunday to Thursday, 9 am to 5 pm|الأحد إلى الخميس من 9 إلى 17
Préparer un e-mail|Draft an email|إعداد بريد إلكتروني
Sujet|Subject|الموضوع
Référence du dossier, si utile|Case reference, if relevant|مرجع الملف عند الحاجة
Message à copier|Message to copy|النص المراد نسخه
Copier le message|Copy message|نسخ الرسالة
`;
window.extraTranslations3+=`
Ajouter un voyageur|Add traveller|إضافة مسافر
Nom, passeport, pays ou dossier|Name, passport, country or case|اسم أو جواز أو بلد أو ملف
À renouveler|Renewal due|للتجديد
Visas à échéance|Expiring visas|تأشيرات قاربت الانتهاء
Archives|Archived|الأرشيف
Archivé|Archived|مؤرشف
Passeport à compléter|Passport incomplete|بيانات الجواز ناقصة
Passeport|Passport|جواز السفر
Expiration|Expiry|انتهاء الصلاحية
Comparer les fiches similaires|Compare similar profiles|مقارنة الملفات الشخصية المتشابهة
Coffre|Vault|الخزنة
Visas|Visas|التأشيرات
Comparer les profils|Compare profiles|مقارنة الملفات الشخصية
Archiver la fiche|Archive profile|أرشفة الملف الشخصي
Confirmer l’archivage|Confirm archive|تأكيد الأرشفة
Restaurer|Restore|استعادة
Profil archivé|Archived profile|ملف شخصي مؤرشف
Nouvelle version|New version|نسخة جديدة
Ces pièces restent dans l’agence jusqu’au dépôt.|Documents stay with your agency until submission.|تبقى الوثائق لدى الوكالة حتى تقديم الطلب.
Ajouter une pièce|Add document|إضافة وثيقة
Réutilisable|Reusable|قابل لإعادة الاستخدام
À actualiser|Update needed|يتطلب التحديث
Coffre documentaire|Document vault|خزنة الوثائق
Type de pièce|Document type|نوع الوثيقة
Émission ou prise de vue|Issue or capture date|تاريخ الإصدار أو التصوير
Enregistrer dans le coffre|Save to vault|حفظ في الخزنة
Documents des anciens dossiers|Previous case documents|وثائق الملفات السابقة
Échéance sous 30 jours|Expires within 30 days|تنتهي خلال 30 يوماً
Rappel de validité|Expiry reminder|تذكير بانتهاء الصلاحية
Modifier les dates|Edit dates|تعديل التواريخ
Validité du visa|Visa validity|صلاحية التأشيرة
Valable à partir du|Valid from|صالحة من
Valable jusqu’au|Valid until|صالحة حتى
Valide|Valid|صالح
Nouveau voyageur|New traveller|مسافر جديد
Modifier la fiche|Edit profile|تعديل الملف الشخصي
Identité du voyageur|Traveller details|هوية المسافر
Nom complet|Full name|الاسم الكامل
Nationalité|Nationality|الجنسية
Date de naissance|Date of birth|تاريخ الميلاد
Numéro de passeport|Passport number|رقم جواز السفر
Expiration du passeport|Passport expiry|انتهاء صلاحية الجواز
Coordonnées bancaires|Bank details|البيانات البنكية
Capacité de réservation|Booking capacity|سعة الحجز
Consultation du solde|View balance|عرض الرصيد
Transactions|Transactions|المعاملات
Recharges|Top-ups|عمليات الشحن
Exporter|Export|تصدير
Référence, voyageur ou montant|Reference, traveller or amount|مرجع أو مسافر أو مبلغ
Tous les types|All types|كل الأنواع
Opération|Transaction|العملية
État|Status|الحالة
Solde après|Balance after|الرصيد بعد العملية
Justificatif|Receipt|الإيصال
Débit|Debit|خصم
Recharge|Top-up|شحن
Remboursement|Refund|استرداد
Virement bancaire|Bank transfer|تحويل بنكي
N’effectuez aucun virement vers ce compte.|Do not send money to this account.|لا تحول أي أموال إلى هذا الحساب.
Titulaire|Account holder|صاحب الحساب
Banque|Bank|البنك
Déclarer un virement|Report a transfer|التصريح بتحويل
Suivre la recharge|Track top-up|متابعة الشحن
Nouvelle recharge|New top-up|شحن جديد
Estimation selon le tarif sélectionné, hors ajustements.|Estimated from the selected fee, before adjustments.|تقدير حسب السعر المختار قبل التعديلات.
Tarif par voyageur|Price per traveller|السعر لكل مسافر
Dossiers finançables|Cases covered|عدد الملفات الممكنة
Montant manquant pour le suivant|Shortfall for one more|المبلغ الناقص لملف إضافي
Montant en DZD|Amount in DZD|المبلغ بالدينار الجزائري
Solde après confirmation|Balance after confirmation|الرصيد بعد التأكيد
Note facultative|Optional note|ملاحظة اختيارية
Justificatif du virement|Proof of transfer|إثبات التحويل
En attente|Pending|قيد الانتظار
Créditée|Credited|مضافة للرصيد
Refusée|Declined|مرفوضة
Relevé PDF|PDF statement|كشف الحساب PDF
`;

window.extraTranslations3+=`
Enregistrement automatique|Changes save automatically|تُحفظ التعديلات تلقائيًا
Reprendre la saisie|Resume editing|متابعة التعديل
Modifier la facturation|Edit billing details|تعديل بيانات الفوترة
Où modifier les coordonnées de facturation ?|Where can I change billing details?|أين أعدّل بيانات الفوترة؟
Vérifiez la raison sociale et l’identifiant fiscal de votre agence avant d’enregistrer.|Check the agency’s legal name and tax ID before saving.|تحقق من الاسم القانوني للوكالة ورقمها الضريبي قبل الحفظ.
Question ou référence du dossier|Question or case reference|السؤال أو مرجع الملف
Alger|Algiers|الجزائر العاصمة
Référence introuvable. Vérifiez le numéro du dossier.|No match. Check the case reference.|الملف غير موجود. تحقّق من مرجع الملف.
Aucune réponse trouvée. Essayez un autre mot ou contactez ESSAFARIA.|No results. Try a different term or contact ESSAFARIA.|لا توجد نتائج. جرّب كلمة أخرى أو تواصل مع السفارية.
Voir toutes les réponses|Show all answers|عرض كل الإجابات
Fermer cette session ?|Sign out this device?|هل تريد تسجيل الخروج من هذا الجهاز؟
Fermer cette session|Sign out this device|تسجيل الخروج من هذا الجهاز
Vous resterez connecté sur cet ordinateur.|You’ll stay signed in on this computer.|ستظل متصلاً على هذا الحاسوب.
Accès iPhone révoqué|iPhone access revoked|تم إنهاء جلسة iPhone
Session révoquée|Device signed out|تم إنهاء الجلسة
Session prolongée|Session extended|تم تمديد الجلسة
Changement du mot de passe|Password changed|تغيير كلمة المرور
Effacer les modifications|Discard changes|تجاهل التعديلات
Coordonnées rétablies|Changes discarded|تم تجاهل التعديلات
Vérifiez le numéro de téléphone.|Check the phone number.|تحقّق من رقم الهاتف.
Vérifiez le format de l’adresse e-mail.|Check the email address.|تحقّق من عنوان البريد الإلكتروني.
Remplissez ce champ.|Complete this field.|أكمل هذا الحقل.
Message copié|Message copied|تم نسخ الرسالة
Copiez la sélection avec votre clavier|Use your keyboard to copy the selection|انسخ النص المحدد باستخدام لوحة المفاتيح
Oran|Oran|وهران
`;

;
