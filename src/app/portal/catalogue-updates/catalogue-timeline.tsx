"use client";
import {useMemo,useState} from "react";
import Link from "next/link";
import {DestinationThumbnail} from "../agency-destination";
import type {ChangeKind} from "@/lib/catalogue-change-model";
import {operationalCopy} from "@/lib/operational-copy";
export type TimelineRow={id:string;kind:ChangeKind;country:string;iso:string;programme:string;day:string;dayLabel:string;dayShort:string;before:string;after:string;currentPrice:string;currentTime:string;href:string};
const kinds=["all","published","price","duration","requirements","details"] as const;
type Filter=typeof kinds[number];
const labels={
 fr:{current:"Tarif et délai actuels",country:"Tous les pays",all:"Toutes",published:"Programmes",price:"Tarifs",duration:"Délais",requirements:"Documents",details:"Informations",search:"Pays ou visa",ask:"Demande",count:"évolutions affichées",old:"Avant",next:"Après",open:"Créer une demande",empty:"Aucun résultat pour ces critères.",reset:"Réinitialiser",period:"30 derniers jours",filter:"Type de modification",lower:"Baisse de tarif",higher:"Hausse de tarif"},
 en:{current:"Current price and processing time",country:"All countries",all:"All",published:"Programmes",price:"Prices",duration:"Processing",requirements:"Documents",details:"Information",search:"Country or visa",ask:"Apply",count:"updates displayed",old:"Before",next:"After",open:"Start application",empty:"No matching updates.",reset:"Reset",period:"Last 30 days",filter:"Change type",lower:"Price decreased",higher:"Price increased"},
 ar:{current:"السعر والمدة الحاليان",country:"كل البلدان",all:"الكل",published:"البرامج",price:"الأسعار",duration:"المدد",requirements:"الوثائق",details:"المعلومات",search:"البلد أو التأشيرة",ask:"طلب",count:"تحديثات معروضة",old:"قبل",next:"بعد",open:"بدء طلب",empty:"لا توجد نتائج مطابقة.",reset:"إعادة ضبط",period:"آخر 30 يوماً",filter:"نوع التغيير",lower:"انخفاض السعر",higher:"ارتفاع السعر"}
} as const;
function normalize(s:string){return s.normalize("NFD").replace(/\p{M}/gu,"").replace(/[ٱ]/gu,"ا").replace(/ى/gu,"ي").replace(/[٠-٩۰-۹]/gu,d=>String(d.charCodeAt(0)&15)).toLowerCase().trim()}
export function CatalogueHeading({locale,group}:{locale:keyof typeof labels;group:boolean}){
 const [visible,setVisible]=useState(true);
 const t={
  fr:{title:"Actualités visas",hide:"Masquer la présentation des groupes",show:"Afficher la présentation des groupes",family:"Une demande pour toute la famille",hint:"Réunissez de deux à cinq voyageurs sur la même formule.",start:"Choisir le pays"},
  en:{title:"Visa updates",hide:"Hide group applications",show:"Show group applications",family:"One application for the whole family",hint:"Choose the same visa for two to five travellers.",start:"Choose a country"},
  ar:{title:"مستجدات التأشيرات",hide:"إخفاء عرض الطلبات الجماعية",show:"عرض الطلبات الجماعية",family:"طلب واحد لجميع أفراد العائلة",hint:"اختاروا التأشيرة نفسها لمسافرين اثنين إلى خمسة.",start:"اختيار البلد"}
 }[locale];
 return <>
  <header className="p36-news-heading">
    <h1>{t.title}</h1>
    {group&&<button type="button" aria-expanded={visible} aria-controls="family-offer" aria-label={visible?t.hide:t.show} title={visible?t.hide:t.show} onClick={()=>setVisible(v=>!v)}>
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
       <path d={visible?"m3 3 18 18M9 5q8-2 13 7l-2 3M5 6l-3 6q6 10 15 6M10 10a3 3 0 0 0 4 4":"M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0"}/>
      </svg>
    </button>}
  </header>
  {group&&<section hidden={!visible} id="family-offer" className="p36-news-family">
    <h2>{t.family}</h2><p>{t.hint}</p>
    <Link href="/portal?start=group" prefetch={false}>{t.start}<span className="directional-arrow" aria-hidden="true">→</span></Link>
  </section>}
 </>;
}
export function CatalogueTimeline({rows,locale}:{rows:TimelineRow[];locale:"fr"|"en"|"ar"}){
 const t=labels[locale],copy=operationalCopy[locale];
 const [filter,setFilter]=useState<Filter>("all"),[search,setSearch]=useState("");
 const [country,setCountry]=useState("");
 const countries=useMemo(()=>Array.from(new Set(rows.map(r=>r.country))).sort((a,b)=>a.localeCompare(b,locale)),[rows,locale]);
 const matching=useMemo(()=>{
  const terms=normalize(search).split(/\s+/u);
  return rows.filter(r=>{
   if(country&&r.country!==country)return false;
   const text=normalize([r.country,r.iso,r.programme,copy[r.kind]].join(" "));
   return terms.every(term=>text.includes(term));
  });
 },[rows,country,search,copy]);
 const filtered=useMemo(()=>matching.filter(r=>filter==="all"||r.kind===filter),[matching,filter]);
 return <div className="p36-news">
  <div className="p36-news-controls">
   <div className="p36-news-search">
    <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
    <input type="search" value={search} onChange={e=>setSearch(e.target.value)} aria-label={t.search} placeholder={country||t.search}/>
    {countries.length>1&&<label className="p36-news-country" data-active={!!country} title={country||t.country}>
     <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 6h18m-15 6h12m-9 6h6"/></svg>
     <select aria-label={t.country} value={country} onChange={e=>setCountry(e.target.value)}>
      <option value="">{t.country}</option>
      {countries.map(name=><option key={name} value={name}>{name}</option>)}
     </select>
    </label>}
   </div>
   <div className="p36-news-tabs" role="group" aria-label={t.filter}>
    {kinds.map(k=><button type="button" key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{t[k]}</button>)}
   </div>
  </div>
  <div className="p36-news-count" aria-live="polite">
    <span className="sr-only"><bdi>{filtered.length}</bdi> {locale==="fr"&&filtered.length===1?"évolution affichée":locale==="en"&&filtered.length===1?"update displayed":t.count}</span>
    {(country||search||filter!=="all")&&<button type="button" onClick={()=>{setCountry("");setSearch("");setFilter("all")}}>{country&&country+" · "}{t.reset}</button>}
  </div>
  {!filtered.length?<p className="ops-feed-empty" role="status">{t.empty}</p>:<ol>
   {filtered.map(r=><li key={r.id} id={"change-"+r.id} data-create={!!r.href}>
    <details>
     <summary>
      <span className="p36-news-location"><DestinationThumbnail iso={r.iso}/><b>{r.country}</b></span>
      <span className="p36-news-title"><strong><bdi>{r.programme}</bdi></strong><span>{t[r.kind]}</span></span>
      <span className="p36-news-values">
       {(r.kind==="price"||r.kind==="duration")&&<>
        <span className="sr-only">{t.old}</span><s><bdi>{r.before}</bdi></s>
        <span aria-hidden="true" className="directional-arrow">→</span>
        <span className="sr-only">{t.next}</span><b><bdi>{r.after}</bdi></b>
       </>}
      </span>
      <time dateTime={r.day} title={r.dayLabel}>{r.dayShort}</time>
      <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
     </summary>
     <div className="p36-news-detail">
       <p>{copy[r.kind]} · <time dateTime={r.day}>{r.dayLabel}</time></p>
       <span>{t.current}</span><b><bdi>{r.currentPrice}</bdi> · <bdi>{r.currentTime}</bdi></b>
     </div>
    </details>
    {r.href&&<Link href={r.href} aria-label={t.open+" · "+r.country+" · "+r.programme} prefetch={false}>
      <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg><span>{t.ask}</span>
    </Link>}
   </li>)}
  </ol>}
  <p className="p36-news-period">{copy.history}</p>
 </div>
}
