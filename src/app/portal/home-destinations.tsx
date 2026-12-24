"use client";
import {updateShortcuts} from "./panorama-actions";
import {useRequestDrafts} from "./applications/new/request-drafts";
import {useCallback,useEffect,useState,useRef,useId,useMemo,type ReactNode} from "react";
import {destinationPhoto} from "./agency-destination";
import Link from "next/link";
import {useRouter,useSearchParams} from "next/navigation";
import {useTransition} from "react";
import { CountryFlag } from "@/components/country-flag";
import {rankDestinations,type SearchDestination} from "./dashboard-search";
import lagoon from "./panorama-lagoon.webp";
import {formatAmount,formatVisaProcessingDays} from "@/lib/format";
type Locale="fr"|"en"|"ar";
type Programme={id:string;code:string;countryId:string;name:string;description:string;fee:string;minDays:number;maxDays:number};
type Requirement={id:string;name:string;required:boolean;notes:string|null};
const words={
 fr:{programmes:"Programmes disponibles",one:"1 programme disponible",close:"Fermer",choose:"Choisir cette formule",conditions:"Conditions du programme",wallet:"Solde insuffisant",shortfall:"Montant manquant",topup:"Recharger le portefeuille",fee:"Frais de dossier",estimate:"Délai indicatif",none:"Aucun programme disponible",review:"Aucun débit à cette étape.",documents:"Documents nécessaires",required:"obligatoires",optional:"Facultatif",unknown:"Liste temporairement indisponible. Elle sera vérifiée dans la demande.",noDocs:"Aucune pièce configurée pour ce programme.",last:"Dernier programme choisi",compare:"Comparer les programmes",chooseProgramme:"Choisir ce programme",available:"Solde disponible",other:"Autres programmes"},
 en:{programmes:"Available programmes",one:"1 programme available",close:"Close",choose:"Choose this option",conditions:"Programme conditions",wallet:"Insufficient balance",shortfall:"Amount missing",topup:"Top up wallet",fee:"Application fee",estimate:"Indicative timeframe",none:"No programme available",review:"No charge at this stage.",documents:"Required documents",required:"required",optional:"Optional",unknown:"List temporarily unavailable. It will be verified in the application.",noDocs:"No documents configured for this programme.",last:"Last selected programme",compare:"Compare programmes",chooseProgramme:"Choose this programme",available:"Available balance",other:"Other programmes"},
 ar:{programmes:"البرامج المتاحة",one:"برنامج واحد متاح",close:"إغلاق",choose:"اختيار هذا البرنامج",conditions:"شروط البرنامج",wallet:"الرصيد غير كافٍ",shortfall:"المبلغ الناقص",topup:"شحن المحفظة",fee:"رسوم الطلب",estimate:"المدة التقديرية",none:"لا توجد برامج متاحة",review:"لا يتم الخصم في هذه المرحلة.",documents:"الوثائق المطلوبة",required:"إلزامية",optional:"اختياري",unknown:"القائمة غير متاحة مؤقتًا. سيتم التحقق منها داخل الطلب.",noDocs:"لا توجد وثائق محددة لهذا البرنامج.",last:"آخر برنامج تم اختياره",compare:"مقارنة البرامج",chooseProgramme:"اختيار هذا البرنامج",available:"الرصيد المتاح",other:"برامج أخرى"}
};
function Arrow(){return <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>}
function Chevron(){return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>}
type PanoramaProps = {
 locale:Locale; programmes:Programme[]; requirements:Record<string,Requirement[]|null>;
 scope:string; balance:string; canTopup:boolean; options:SearchDestination[]; shortcutIds:string[]; favorites:string[];
 previousId?:string; limit:number; follow:ReactNode;
 labels:{title:string; search:string; empty:string; miss:string; all:string};
};
const panoramaText = {
 fr:{dest:"Destination",travellers:"Voyageurs",one:"1 personne",many:"personnes",go:"Voir les visas",plus:"Ajouter un voyageur",minus:"Retirer un voyageur",last:"Dernière formule",section:"Vos destinations",from:"Dès",oneVisa:"formule",manyVisas:"formules",show:"Afficher les destinations",clear:"Effacer la recherche",total:"Total",more:"Accès rapides"},
 en:{dest:"Destination",travellers:"Travellers",one:"1 person",many:"people",go:"View visas",plus:"Add a traveller",minus:"Remove a traveller",last:"Recent option",section:"Your destinations",from:"From",oneVisa:"option",manyVisas:"options",show:"Show destinations",clear:"Clear search",total:"Total",more:"Quick actions"},
 ar:{dest:"الوجهة",travellers:"المسافرون",one:"مسافر واحد",many:"مسافرين",go:"عرض التأشيرات",plus:"إضافة مسافر",minus:"إزالة مسافر",last:"برنامج حديث",section:"وجهاتكم",from:"ابتداءً من",oneVisa:"برنامج",manyVisas:"برامج",show:"عرض الوجهات",clear:"مسح البحث",total:"المجموع",more:"إجراءات سريعة"}
};
function SearchIcon(){return <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7.4"/><path d="m16 16 5 5"/></svg>}

export function HomeDestinations({programmes,requirements,scope,balance,canTopup,locale,options,shortcutIds,favorites,limit,previousId,follow,labels}:PanoramaProps){
 const router=useRouter();
 const [opening,startNavigation]=useTransition();
 type Panel="browse"|"pick"|"compare"|"prefs"|"pair";
 const [view,setView]=useState<Panel>("pick");
 const [second,setSecond]=useState("");
 const [editing,setEditing]=useState<string[]>([]),[saving,setSaving]=useState(false),[failed,setFailed]=useState(false);
 const drafts=useRequestDrafts(scope);
 const c={
  fr:{pick:"Gérer les favoris",hint:"Choisissez jusqu’à quatre pays. Les autres places sont complétées selon votre activité.",save:"Enregistrer",error:"Impossible d’enregistrer. Réessayez.",offer:"Formule",resume:"Reprendre",open:"Choisir"},
  en:{pick:"Manage favourites",hint:"Choose up to four countries. Your activity fills the remaining spaces.",save:"Save",error:"Unable to save. Try again.",offer:"Option",resume:"Resume",open:"Choose"},
  ar:{pick:"إدارة المفضلة",hint:"اختاروا أربع دول كحد أقصى. تظهر بقية الوجهات حسب نشاطكم.",save:"حفظ",error:"تعذر الحفظ. أعيدوا المحاولة.",offer:"الخيار",resume:"متابعة",open:"اختيار"}
 }[locale];
 const [filter,setFilter]=useState("");
 const [fromList,setFromList]=useState(false);
 const words36={
  fr:{pick:"Choisir une formule",change:"Autre destination",back:"Retour aux formules",compare:"Comparer les formules",start:"Ouverture de la demande…",reset:"Effacer le filtre",per:"par personne"},
  en:{pick:"Choose a visa",change:"Change destination",back:"Back to options",compare:"Compare options",start:"Opening application…",reset:"Clear filter",per:"per person"},
  ar:{pick:"اختيار التأشيرة",change:"تغيير الوجهة",back:"العودة إلى الخيارات",compare:"مقارنة الخيارات",start:"جارٍ فتح الطلب…",reset:"مسح البحث",per:"للشخص"}
 }[locale];
 const tx=panoramaText[locale],t=words[locale],uid=useId(),dialog=useRef<HTMLDialogElement>(null),restore=useRef<HTMLElement|null>(null);
 const [selected,setSelected]=useState(""),[active,setActive]=useState(""),[remembered,setRemembered]=useState("");
 const [size,setSize]=useState(1),[query,setQuery]=useState(""),[open,setOpen]=useState(false),[cursor,setCursor]=useState(0);
 const input=useRef<HTMLInputElement>(null);
 const country=options.find(x=>x.id===selected),items=programmes.filter(p=>p.countryId===selected),programme=items.find(p=>p.id===active)??items[0];
 const catalogue=useMemo(()=>options.map(d=>({...d,aliases:[...d.aliases,...programmes.filter(p=>p.countryId===d.id).map(p=>p.name)]})),[options,programmes]);
 const results=useMemo(()=>rankDestinations(catalogue,query),[catalogue,query]);
 const filtered=useMemo(()=>rankDestinations(catalogue,filter),[catalogue,filter]);
 const recent=programmes.find(p=>p.id===previousId);
 const previous=options.find(o=>o.id===recent?.countryId);
 const shortcuts=shortcutIds.flatMap(id=>options.filter(o=>o.id===id));
 const storageKey=(id:string)=>"essafaria:programme:"+scope+":"+id;
 const people=size===1?tx.one:locale==="ar"&&size===2?"مسافران":size+" "+tx.many;
 const showPanel=useCallback((next:Panel)=>{
   const panel=dialog.current;
   if(!panel)return;
   if(!panel.open){
     restore.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
     panel.showModal();
   }
   setOpen(false);
   setView(next);
   requestAnimationFrame(()=>{
     if(!panel.open||!panel.isConnected)return;
     panel.scrollTop=0;
     const target=panel.querySelector<HTMLElement>(next==="browse"?"input":".destination-close");
     target?.focus({preventScroll:true});
   });
 },[]);
 const start=useSearchParams().get("start");
 useEffect(()=>{
   if(start!=="visa"&&start!=="group")return;
   const openingFrame=requestAnimationFrame(()=>{
     setSize(start==="group"&&limit>1?2:1);
     setFilter("");
     setFromList(true);
     showPanel("browse");
     const url=new URL(window.location.href);
     url.searchParams.delete("start");
     window.history.replaceState(null,"",url.pathname+url.search+url.hash);
     restore.current=input.current;
   });
   return ()=>cancelAnimationFrame(openingFrame);
 },[start,limit,showPanel]);
 const browseText={
   fr:{title:"Nouvelle demande",destinations:"Destinations",pin:"Ajouter aux favoris",unpin:"Retirer des favoris"},
   en:{title:"New application",destinations:"Destinations",pin:"Add to favourites",unpin:"Remove from favourites"},
   ar:{title:"طلب جديد",destinations:"الوجهات",pin:"إضافة إلى المفضلة",unpin:"إزالة من المفضلة"}
 }[locale];
 async function toggleFavourite(id:string) {
   if(saving)return;
   const pinned=favorites.includes(id);
   if(!pinned&&favorites.length>=4){editFavorites();return}
   setSaving(true);setFailed(false);
   try{
     if(!await updateShortcuts(pinned?favorites.filter(v=>v!==id):[...favorites,id]))setFailed(true);
   } catch {setFailed(true)}
   finally {setSaving(false)}
 }
 function editFavorites(){
   setEditing(favorites);setFailed(false);setFilter("");showPanel("prefs");
 }
 async function saveFavorites(){
   if(saving)return;
   setSaving(true);setFailed(false);
   try{
     if(!await updateShortcuts(editing))throw Error();
     dialog.current?.close();
   }catch{setFailed(true)}finally{setSaving(false)}
 }
 function browse(){
   setFailed(false);setFilter("");setFromList(true);showPanel("browse");
 }
 function applicationLink(p:Programme){
   const params=new URLSearchParams({destination:p.countryId,programme:p.id});
   if(size>1){params.set("mode","group");params.set("size",String(size))}
   return "/portal/applications/new?"+params.toString();
 }
 function begin(p:Programme){
   if(opening)return;
   try{localStorage.setItem(storageKey(p.countryId),p.id)}catch{/* Optional preference. */}
   setOpen(false);
   startNavigation(()=>router.push(applicationLink(p)));
 }
 function fits(p:Programme){
   return !balance.trim()||Math.round(Number(balance)*100)>=Math.round(Number(p.fee)*100)*size;
 }
 function choose(id:string,preferred?:string){
   const dest=options.find(d=>d.id===id);
   if(!dest)return;
   const types=programmes.filter(p=>p.countryId===id);
   const direct=preferred?types.find(p=>p.id===preferred):types.length===1?types[0]:undefined;
   if(direct&&fits(direct)) {begin(direct);return}
   setFromList(Boolean(dialog.current?.open));
   let last="";
   try{last=localStorage.getItem(storageKey(id))??""}catch{/* Browser storage is optional. */}
   const match=programmes.some(p=>p.countryId===id&&p.id===last)?last:"";
   setQuery(dest.name);setOpen(false);setCursor(0);setSelected(id);setRemembered(match);setActive(preferred??match);
   showPanel(direct?"compare":"pick");
 }
 function remember(){if(programme)try{localStorage.setItem(storageKey(selected),programme.id)}catch{/* Optional preference. */}}
 function showAll(){setQuery("");setOpen(true);setCursor(0);input.current?.focus()}
 function search(){
   if(!query.trim()){browse();return}
   const hit=results[cursor];
   if(query.trim()&&hit&&(open||results.length===1||hit.name===query.trim()))choose(hit.id);
   else{setOpen(true);input.current?.focus()}
 }
 const cents=Math.round(Number(programme?.fee)*100)*size,available=Math.round(Number(balance)*100);
 const known=balance.trim()!==""&&Number.isSafeInteger(available)&&Number.isSafeInteger(cents)&&cents>=0,low=known&&available<cents;
 const description = (programme?.description ?? "").split(/(\*\*[^*]+\*\*)/g);
 const docs=programme?requirements[programme.id]:null;
 const required=docs?.filter(r=>r.required).length;
 const price=programme?formatAmount(cents/100,"DZD",locale):"";
 const money=price.endsWith(" DZD")?price.slice(0,-4):price;
 const listId=uid+"-countries";
 const other=items.find(p=>p.id===second&&p.id!==programme?.id)??items.find(p=>p.id!==programme?.id);
 return <><style>{destinationDesktopCss}</style>
 <section className="p36-hero" aria-busy={opening} aria-labelledby={uid+"-title"}>
  <div className="p36-scenery" style={{backgroundImage:"url("+lagoon.src+")"}}/>
  <h1 id={uid+"-title"}>{labels.title}</h1>
  <div className="p36-rail">
   <div className="p36-picker" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false)}}>
    <label htmlFor={uid+"-search"}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
      <span>{tx.dest}</span>
    </label>
    <input id={uid+"-search"} dir={query?"auto":locale==="ar"?"rtl":"ltr"} ref={input} value={query} type="text" role="combobox"
      aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
      aria-activedescendant={open&&results[cursor]?listId+"-"+cursor:undefined} placeholder={labels.search} autoComplete="off"
      onClick={()=>{setOpen(true);setCursor(0);input.current?.select()}}
      onFocus={()=>input.current?.select()} spellCheck={false}
      onChange={e=>{setQuery(e.target.value);setOpen(true);setCursor(0)}}
      onKeyDown={e=>{
       if(e.nativeEvent.isComposing)return;
       if(e.key==="Escape"){if(open)e.stopPropagation();setOpen(false);return}
       if(e.key==="Enter"){e.preventDefault();if(open&&results[cursor])choose(results[cursor]!.id);else search();return}
       if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;
       e.preventDefault();
       const next=open?Math.max(0,Math.min(results.length-1,cursor+(e.key==="ArrowUp"?-1:1))):0;
       setOpen(true);setCursor(next);
       requestAnimationFrame(()=>document.getElementById(listId+"-"+next)?.scrollIntoView({block:"nearest"}));
      }}/>
    <button type="button" className="p36-clear" data-empty={!query} aria-label={query?tx.clear:tx.show} onClick={()=>{if(open&&!query)setOpen(false);else showAll()}}>{query?"×":<Chevron/>}</button>
    <div className="p36-options" hidden={!open}>
     <button type="button" className="pt-edit" onMouseDown={e=>e.preventDefault()} onClick={editFavorites}>{c.pick} <span aria-hidden="true">☆</span></button>
     <div id={listId} role="listbox" aria-label={labels.all}>
      {open&&results.map((o,i)=><div key={o.id} role="option" id={listId+"-"+i} aria-selected={cursor===i} onMouseDown={e=>e.preventDefault()} onPointerMove={event=>{if(event.pointerType==="mouse"&&cursor!==i)setCursor(i)}} onClick={()=>choose(o.id)}>
       <CountryFlag iso={o.iso}/><span>{o.name}</span><Arrow/>
      </div>)}
      {open&&!results.length&&<p role="presentation">{options.length?labels.miss:labels.empty}</p>}
     </div>
    </div>
    <span className="sr-only" role="status">{open&&!results.length?(options.length?labels.miss:labels.empty):""}</span>
   </div>
   {limit>1&&<div className="p36-party" role="group" aria-label={tx.travellers}>
     <span>{tx.travellers}<output aria-live="polite">{people}</output></span>
     <button type="button" disabled={size<=1} onClick={()=>setSize(s=>Math.max(1,s-1))} aria-label={tx.minus}>−</button>
     <button type="button" disabled={size>=limit} onClick={()=>setSize(s=>Math.min(limit,s+1))} aria-label={tx.plus}>+</button>
   </div>}
   <button type="button" className="p36-submit" aria-label={tx.go} disabled={opening} onClick={search}>{opening?<span className="p36-spin" role="status" aria-label={words36.start}/>:<SearchIcon/>}<span>{tx.go}</span></button>
  </div>
  <div className="p36-tools" data-overlay={open}>
   {recent&&previous&&<button type="button" onClick={()=>choose(previous.id,recent.id)} aria-haspopup={fits(recent)?undefined:"dialog"}>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4v6h6M3 10a9 9 0 1 1 1 6M12 7v5l4 2"/></svg>
    <span>{tx.last}</span><strong>{previous.name} · {recent.name}</strong><Arrow/>
   </button>}
  </div>
 </section>
 {follow}
 {shortcuts.length>0&&<section className="p36-favourites" aria-labelledby={uid+"-destinations"}>
   <div className="p36-heading"><h2 id={uid+"-destinations"}>{tx.section}</h2>
     <button type="button" aria-haspopup="dialog" onClick={browse}>{labels.all}<Arrow/></button>
   </div>
   <div className="p36-grid">
   {shortcuts.map(o=>{
     const photo=destinationPhoto(o.iso,true),types=programmes.filter(p=>p.countryId===o.id);
     const floor=Math.min(...types.map(p=>Number(p.fee)));
     const memo=drafts.find(d=>types.some(p=>p.id===new URLSearchParams(d.href.split("?")[1]).get("programme")));
     return <div className="pt-spot" key={o.id}><button type="button" aria-haspopup={types.length===1&&fits(types[0]!)?undefined:"dialog"} onClick={()=>choose(o.id)}>
       <span className="p36-photo" aria-hidden="true">{photo?<span className="p36-scene" style={{backgroundImage:"url("+photo+")"}}/>:<CountryFlag iso={o.iso}/>}</span>
       <strong>{o.name}<Arrow/></strong>
       <span>{types.length} {types.length===1?tx.oneVisa:tx.manyVisas}{Number.isFinite(floor)&&floor>=0&&<> · {types.length>1?tx.from+" ":""}<bdi>{formatAmount(floor,"DZD",locale)}</bdi>{size>1&&" "+words36.per}</>}</span>
     </button>{memo&&<Link href={memo.href} className="pt-resume" prefetch={false}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18l-7-5-7 5z"/></svg>{c.resume}</Link>}</div>;
   })}
   </div>
 </section>}
 <dialog ref={dialog} dir={locale==="ar"?"rtl":"ltr"} className="home-programme-dialog destination-experience" data-multiple={view==="compare"&&items.length>1} data-view={view} aria-busy={opening||saving} aria-labelledby={uid} onCancel={e=>{if(saving)e.preventDefault()}} onClose={()=>{restore.current?.focus({preventScroll:true});setSelected("");setActive("");setRemembered("")}} onClick={e=>{if(!saving&&e.target===e.currentTarget)dialog.current?.close()}}>
 <div className="destination-shell">
 {view==="pair"&&programme&&other?<div className="pt-dual">
   <header className="p36-sheet-head"><h2 id={uid}>{words36.compare}</h2><button type="button" className="destination-close" aria-label={t.close} onClick={()=>dialog.current?.close()}>×</button></header>
   <div className="pt-dual-meta"><button type="button" className="p36-back" onClick={()=>showPanel("pick")}><Arrow/>{country?.name}</button><span>{people}</span></div>
   <div className="pt-pair">{[programme,other].map((p,i)=>{
     const req=requirements[p.id],total=Math.round(Number(p.fee)*100)*size;
     const insufficient=!fits(p);
     return <section key={i}>
      <div className="pt-offer-select"><select aria-label={c.offer+" "+(i+1)} value={p.id} onChange={e=>{
       const id=e.currentTarget.value;
       if(i===0){setSecond(id===other.id?programme.id:other.id);setActive(id)}
       else{if(id===programme.id)setActive(other.id);setSecond(id)}
      }}>{items.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></div>
      <strong><bdi>{formatAmount(total/100,"DZD",locale)}</bdi></strong>
      <span>{formatVisaProcessingDays(p.code,p.minDays,p.maxDays,locale)}</span>
      <button type="button" className="pt-choose" disabled={opening} aria-label={c.open+" · "+p.name} onClick={()=>{if(insufficient){setActive(p.id);showPanel("compare")}else begin(p)}}>{c.open}<Arrow/></button>
      {insufficient&&<p className="pt-shortfall">{t.shortfall} <bdi>{formatAmount((total-available)/100,"DZD",locale)}</bdi></p>}
      <b>{req?documentCount(req.filter(r=>r.required).length,locale):t.unknown}</b>
      <ul>{req?.map(r=><li key={r.id}><span>{r.name}{!r.required&&" · "+t.optional}</span>{r.notes&&<small>{r.notes}</small>}</li>)}</ul>
      {p.description&&<details><summary>{t.conditions}</summary><p>{p.description.replaceAll("**","")}</p></details>}
     </section>
   })}</div>
 </div>:view==="prefs"?<>
  <header className="p36-sheet-head"><h2 id={uid}>{c.pick}</h2><button type="button" disabled={saving} className="destination-close" aria-label={t.close} onClick={()=>dialog.current?.close()}>×</button></header>
  <div className="p36-browse pt-prefs">
   <p>{c.hint}</p>
   {options.length>6&&<label><SearchIcon/><input value={filter} placeholder={labels.search} aria-label={labels.search} autoComplete="off" onChange={e=>setFilter(e.target.value)}/></label>}
   <div className="p36-browse-results">{filtered.map(d=>{
    const pos=editing.indexOf(d.id);
    return <button type="button" key={d.id} disabled={saving||pos<0&&editing.length>=4} aria-pressed={pos>=0} onClick={()=>{setEditing(old=>old.includes(d.id)?old.filter(id=>id!==d.id):[...old,d.id].slice(0,4));setFailed(false)}}>
     <CountryFlag iso={d.iso}/><strong>{d.name}</strong><b>{pos>=0?pos+1:"+"}</b>
    </button>
   })}</div>
   {!filtered.length&&<p>{labels.miss}</p>}
   {failed&&<p role="alert">{c.error}</p>}
   <footer><bdi>{editing.length} / 4</bdi><button className="pt-choose" type="button" disabled={saving} onClick={saveFavorites}>{saving?<span className="p36-spin"/>:null}{c.save}</button></footer>
  </div>
 </>:view==="browse"?<>
   <header className="p36-sheet-head"><h2 id={uid}>{browseText.title}</h2>
     <button type="button" className="destination-close" aria-label={t.close} onClick={()=>dialog.current?.close()}>×</button>
   </header>
   <div className="p36-browse">
     <div className="p36-browse-controls"><label><SearchIcon/><input value={filter} placeholder={labels.search} aria-label={labels.search} autoComplete="off"
       onChange={e=>setFilter(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing&&filtered.length===1)choose(filtered[0]!.id)}}/>
       {filter&&<button type="button" aria-label={words36.reset} onClick={()=>{setFilter("");dialog.current?.querySelector("input")?.focus()}}>×</button>}</label>
     {limit>1&&<div className="p36-browse-count" role="group" aria-label={tx.travellers}>
       <svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.65"><circle cx="9" cy="7" r="3.5"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 4a3.5 3.5 0 0 1 0 7m2 3a6 6 0 0 1 4 5v2"/></svg>
       {tx.travellers}
       <button type="button" disabled={size<=1} onClick={()=>setSize(s=>Math.max(1,s-1))} aria-label={tx.minus}>−</button>
       <output aria-live="polite">{size}</output>
       <button type="button" disabled={size>=limit} onClick={()=>setSize(s=>Math.min(limit,s+1))} aria-label={tx.plus}>+</button>
     </div>}</div>
     <div className="p36-browse-title"><h3>{browseText.destinations} <span>{filtered.length}</span></h3>
       <button className="pt-edit" type="button" onClick={editFavorites}>{c.pick}</button>
     </div>
     {failed&&<p role="alert">{c.error}</p>}
     {filtered.length?<div className="p36-browse-results">{filtered.map(d=>{
       const picture=destinationPhoto(d.iso);
       const prices=programmes.filter(p=>p.countryId===d.id).map(p=>Number(p.fee));
       const pinned=favorites.includes(d.id);
       const action=(pinned?browseText.unpin:favorites.length===4?c.pick:browseText.pin)+" · "+d.name;
       return <div key={d.id} className="p36-destination-row">
        <button type="button" disabled={opening||saving} onClick={()=>choose(d.id)}>
         {picture?<span className="p36-mini" style={{backgroundImage:"url("+picture+")"}}/>:<CountryFlag iso={d.iso}/>}
         <span><strong>{d.name}</strong><small>{prices.length>1?tx.from+" ":""}<bdi>{formatAmount(Math.min(...prices),"DZD",locale)}</bdi>{size>1&&" "+words36.per}</small></span>
        </button>
        <button className="p36-pin" type="button" aria-label={action} title={action} aria-pressed={pinned} disabled={opening||saving} onClick={()=>toggleFavourite(d.id)}>
         <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill={pinned?"currentColor":"none"} strokeLinejoin="round" strokeWidth="1.7">
           <path d="m12 2 3 6.4 7 1-5 4.9 1.2 7L12 18l-6.2 3.3 1.2-7-5-4.9 7-1z"/>
         </svg>
        </button>
       </div>
     })}</div>:<p role="status">{options.length?labels.miss:labels.empty}</p>}
   </div>
 </>:view==="pick"?<>
   <header className="p36-sheet-head"><h2 id={uid}>{words36.pick}</h2>
     <button type="button" className="destination-close" aria-label={t.close} onClick={()=>dialog.current?.close()}>×</button>
   </header>
   <div className="p36-pick">
     <div className="p36-origin" style={{backgroundImage:country&&destinationPhoto(country.iso,true)?"linear-gradient(0deg,#071e37da,transparent 97%),url("+destinationPhoto(country.iso,true)+")":undefined}}>
       <strong>{country?.name}</strong><span>{people}</span>
     </div>
     {items.map(p=><button key={p.id} type="button" className="p36-option" disabled={opening} onClick={()=>{
       if(fits(p))begin(p);else{setActive(p.id);showPanel("compare")}
     }}>
       <span><strong>{p.name}</strong><small>{formatVisaProcessingDays(p.code,p.minDays,p.maxDays,locale)}</small></span>
       <bdi>{formatAmount(Math.round(Number(p.fee)*100)*size/100,"DZD",locale)}</bdi><Arrow/>
     </button>)}
     <div className="p36-pick-actions">
       <button type="button" onClick={browse}>{words36.change}</button>
       <button type="button" onClick={()=>{setSecond("");showPanel("pair")}}>{words36.compare}<Arrow/></button>
     </div>
   </div>
 </>:<>
 <header className="destination-hero"><div className="destination-identity"><span className="destination-flag">{country?<CountryFlag iso={country.iso}/>:null}</span><div><p>{items.length===1?t.one:items.length+" · "+t.programmes}</p><h2 id={uid}>{country?.name??t.programmes}</h2></div></div><button type="button" className="destination-close" aria-label={t.close} onClick={()=>dialog.current?.close()}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
 {programme?<div className="destination-body">
 {items.length>1?<section className="destination-comparison" aria-label={t.compare}><h3>{t.compare}</h3><div className="destination-options">{items.map(p=><button type="button" key={p.id} aria-pressed={p.id===programme.id} onClick={()=>setActive(p.id)}><span><strong>{p.name}</strong>{p.id===remembered?<small>{t.last}</small>:null}<small>{formatVisaProcessingDays(p.code,p.minDays,p.maxDays,locale)}
  {requirements[p.id] && <> · {documentCount(requirements[p.id]?.filter(r=>r.required).length ?? 0,locale)}</>}
 </small></span><bdi>{formatAmount(Math.round(Number(p.fee)*100)*size/100,"DZD",locale)}</bdi><span className="destination-selection" aria-hidden="true"/></button>)}</div></section>:null}
 <section className="destination-detail" key={programme.id}>
 {(items.length>1||fromList)&&<button className="p36-back" type="button" onClick={()=>items.length>1?showPanel("pick"):browse()}><Arrow/>{items.length>1?words36.back:labels.all}</button>}
 <h3>{programme.name}</h3>
 <div className="destination-essentials"><div><span>{size>1?tx.total+" · "+people:t.fee}</span><strong className="destination-price"><bdi>{money}</bdi>{price.endsWith(" DZD")?<small>DZD</small>:null}</strong></div><div><span>{t.estimate}</span><strong className="destination-time">{formatVisaProcessingDays(programme.code,programme.minDays,programme.maxDays,locale)}</strong></div></div>
 {low && <div className="destination-wallet-state" data-low="true" role="status">
   <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/></svg>
   <div><strong>{t.wallet}</strong><p>{t.shortfall} · <bdi>{formatAmount((cents-available)/100,"DZD",locale)}</bdi></p></div>
 </div>}
 <details className="destination-disclosure"><summary><span>{t.documents}{required!==undefined?<small>{documentCount(required,locale)}</small>:null}</span><Chevron/></summary><div className="destination-disclosure-body">{docs==null?<p>{t.unknown}</p>:docs.length===0?<p>{t.noDocs}</p>:<ul>{docs.map(r=><li key={r.id}><span>{r.name}{!r.required?<small> · {t.optional}</small>:null}</span>{r.notes?<p>{r.notes}</p>:null}</li>)}</ul>}</div></details>
 {programme.description?<details className="destination-disclosure" open={description.length>1}><summary><span>{t.conditions}</span><Chevron/></summary><div className="destination-disclosure-body"><p>{description.map((part,i)=>i%2?<strong key={i}>{part.slice(2,-2)}</strong>:part)}</p></div></details>:null}
 <footer className="destination-footer"><p>{t.review}</p>{low&&canTopup?<Link className="destination-cta" href="/portal/wallet#topup" onClick={()=>dialog.current?.close()}>{t.topup}<Arrow/></Link>:<Link className="destination-cta" href={applicationLink(programme)} onClick={()=>{remember();dialog.current?.close()}}>{t.choose}<Arrow/></Link>}</footer>
 </section></div>:<p className="destination-empty">{t.none}</p>}
 </>}
 {opening&&<p className="p36-progress" role="status"><span className="p36-spin"/>{words36.start}</p>}
 </div></dialog></>
}

function documentCount(n:number,locale:Locale){
 if(locale==="fr")return n+" "+(n===1?"pièce requise":"pièces requises");
 if(locale==="en")return n+" "+(n===1?"required document":"required documents");
 return n===0?"لا وثائق مطلوبة":n===1?"وثيقة واحدة":n===2?"وثيقتان":n+(n<=10?" وثائق":" وثيقة");
}

const destinationDesktopCss = `
@media(min-width:1024px){
 .destination-experience .destination-options button{font-variant-numeric:tabular-nums;min-height:66px}
 .destination-experience .destination-options button[aria-pressed=true]{background:#f3f6f8;color:#0b1c30}
 .destination-experience .destination-options button:focus-visible,
 .destination-experience .destination-cta:focus-visible,
 .smart-home .home-action-row:focus-visible{outline:2px solid #215777;outline-offset:-2px}
 .destination-experience .destination-detail .destination-price{font-variant-numeric:tabular-nums}
 .smart-home .home-action-row:hover{background:#f5f7fa}
}
@media(min-width:1024px) and (prefers-reduced-motion:no-preference){
 .destination-experience .destination-options button,.smart-home .home-action-row{transition:background-color 140ms ease-out}
 .destination-experience[open] .destination-detail{animation:agency-option-in 175ms ease-out}
 .destination-experience .destination-cta{transition:transform 130ms ease-out}
 .destination-experience .destination-cta:active{transform:scale(.985)}
 @keyframes agency-option-in{from{transform:translateY(4px);opacity:.45}to{transform:translateY(0);opacity:1}}
}
`;
