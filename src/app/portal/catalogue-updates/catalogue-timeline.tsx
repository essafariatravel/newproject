"use client";
import {useMemo,useState} from "react";
import Link from "next/link";
import {CountryFlag} from "@/components/country-flag";
import type {ChangeKind} from "@/lib/catalogue-change-model";
import {operationalCopy} from "@/lib/operational-copy";
export type TimelineRow={id:string;kind:ChangeKind;country:string;iso:string;programme:string;day:string;dayLabel:string;before:string;after:string;currentPrice:string;currentTime:string;href:string};
const kinds=["all","published","price","duration","requirements","details"] as const;
type Filter=typeof kinds[number];
const labels={
 fr:{current:"Tarif et délai actuels",country:"Tous les pays",all:"Toutes",published:"Programmes",price:"Tarifs",duration:"Délais",requirements:"Documents",details:"Informations",search:"Rechercher une destination ou un visa",count:"évolutions affichées",old:"Avant",next:"Après",open:"Créer une demande",empty:"Aucun résultat pour ces critères.",reset:"Réinitialiser",period:"30 derniers jours",filter:"Type de modification",lower:"Baisse de tarif",higher:"Hausse de tarif"},
 en:{current:"Current price and processing time",country:"All countries",all:"All",published:"Programmes",price:"Prices",duration:"Processing",requirements:"Documents",details:"Information",search:"Search a destination or visa",count:"updates displayed",old:"Before",next:"After",open:"Start application",empty:"No matching updates.",reset:"Reset",period:"Last 30 days",filter:"Change type",lower:"Price decreased",higher:"Price increased"},
 ar:{current:"السعر والمدة الحاليان",country:"كل البلدان",all:"الكل",published:"البرامج",price:"الأسعار",duration:"المدد",requirements:"الوثائق",details:"المعلومات",search:"ابحثوا عن وجهة أو تأشيرة",count:"تحديثات معروضة",old:"قبل",next:"بعد",open:"بدء طلب",empty:"لا توجد نتائج مطابقة.",reset:"إعادة ضبط",period:"آخر 30 يوماً",filter:"نوع التغيير",lower:"انخفاض السعر",higher:"ارتفاع السعر"}
} as const;
function normalize(s:string){return s.normalize("NFD").replace(/\p{M}/gu,"").replace(/[ٱ]/gu,"ا").replace(/ى/gu,"ي").replace(/[٠-٩۰-۹]/gu,d=>String(d.charCodeAt(0)&15)).toLowerCase().trim()}
function ChangeIcon({kind}:{kind:ChangeKind}){
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
 {kind==="published"?<><circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/></>:kind==="price"?<><path d="M3 5h9l9 9-7 7-9-9V5Z"/><circle cx="8.5" cy="8.5" r="1"/></>:kind==="duration"?<><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></>:kind==="requirements"?<><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 13h6M9 17h6"/></>:<><circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8h.01"/></>}
 </svg>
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
 const groups=useMemo(()=>{const result:{day:string;label:string;items:TimelineRow[]}[]=[];for(const row of filtered){const group=result.at(-1);if(group?.day===row.day)group.items.push(row);else result.push({day:row.day,label:row.dayLabel,items:[row]})}return result},[filtered]);
 if(!rows.length) return <p className="ops-feed-empty" role="status">{copy.noUpdates}</p>;
 return <div className="ops-timeline">
 <div className="ops-feed-controls"><div className="ops-feed-search"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input className="input" type="search" value={search} onChange={e=>setSearch(e.target.value)} aria-label={t.search} placeholder={t.search}/></div>{countries.length>1?<select className="input ops-country" aria-label={t.country} value={country} onChange={e=>setCountry(e.target.value)}>
  <option value="">{t.country}</option>
  {countries.map(name=><option key={name} value={name}>{name}</option>)}
 </select>:null}<span className="ops-feed-period">{t.period}</span></div>
 <div className="ops-feed-tabs" role="group" aria-label={t.filter}>{kinds.filter(k=>k==="all" || rows.some(r=>r.kind===k)).map(k=><button type="button" key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{t[k]} <bdi>{k==="all"?matching.length:matching.filter(r=>r.kind===k).length}</bdi></button>)}</div>
 <div className="ops-feed-count" aria-live="polite"><span><bdi>{filtered.length}</bdi> {locale==="fr" && filtered.length===1 ? "évolution affichée" : locale==="en" && filtered.length===1 ? "update displayed" : t.count}</span>{country||search||filter!=="all"?<button type="button" onClick={()=>{setCountry("");setSearch("");setFilter("all")}}>{t.reset}</button>:null}</div>
 {!groups.length?<p className="ops-feed-empty" role="status">{t.empty}</p>:groups.map(group=><section key={group.day} className="ops-feed-group" aria-label={group.label}>
 <h2><time dateTime={group.day}>{group.label}</time></h2>
 <ol>{group.items.map(r=><li key={r.id} id={"change-"+r.id} className="ops-feed-row" data-kind={r.kind}>
 <div className="ops-feed-destination"><CountryFlag iso={r.iso}/><div><strong>{r.country}</strong><span><bdi>{r.programme}</bdi></span>
 <p className="ops-current"><span>{t.current}</span><bdi dir="ltr">{r.currentPrice}</bdi> · <bdi>{r.currentTime}</bdi></p></div></div>
 <div className="ops-feed-change"><div className="ops-feed-event"><ChangeIcon kind={r.kind}/><strong>{copy[r.kind]}</strong></div>
 {r.kind==="price"||r.kind==="duration"?<div className="ops-feed-values"><div><small>{t.old}</small><bdi>{r.before}</bdi></div><span className="ops-direction" aria-hidden="true">→</span><div><small>{t.next}</small><strong><bdi>{r.after}</bdi></strong></div></div>:null}</div>
 {r.href?<Link className="ops-feed-action" href={r.href} aria-label={t.open+" · "+r.country+" · "+r.programme}>{t.open}<span aria-hidden="true" className="ops-direction">→</span></Link>:null}
 </li>)}</ol></section>)}
 </div>
}
