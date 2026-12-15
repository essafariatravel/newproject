"use client";
import { useEffect,useId,useMemo,useRef,useState,useTransition,type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CaseRangeCalendar } from "./case-range-calendar";
import { CaseSelectField } from "./case-select-field";
import { useAgencyPopover } from "@/components/agency-popover-controller";
import { CASE_FOCUSES, caseLink, detailLink, casePeriod, caseSearch, caseFocus } from "./case-workspace";
import { caseFilterDraft, caseFilterQuery, creationPeriodLabel, followUpLabels, removeCaseCriterion } from "./case-list-filters";
import styles from "./case-filters.module.css";
type Item={id:string;title:string;detail:string;href:string;aliases?:string[]};
type Labels={search:string;placeholder:string;filters:string;status:string;all:string;reset:string;suggestions:string;searching:string;unavailable:string;noSuggestions:string;loading:string};
function fold(s:string){return s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[أإآٱ]/g,"ا").trim()}
export function CaseFilters({locale,labels:t,query,currentPage,recent,statuses,countries,resetHref}:{locale:"fr"|"en"|"ar";labels:Labels;query:Record<string,string|undefined>;currentPage:number;recent:Item[];statuses:{value:string;label:string}[];countries:{value:string;label:string}[];resetHref:string}){
 const router=useRouter(),uid=useId(),root=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),filterDialog=useRef<HTMLDialogElement>(null),filterButton=useRef<HTMLButtonElement>(null);
 const [value,setValue]=useState(query.q??""),[open,setOpen]=useState(false),[active,setActive]=useState(-1),[advanced,setAdvanced]=useState(false),[filterVersion,setFilterVersion]=useState(0),[matching,setMatching]=useState<{key:string;total:number}|null>(null),[remote,setRemote]=useState<{q:string;items:Item[];error:boolean}|null>(null);
 const [draft,setDraft]=useState(()=>caseFilterDraft(query));
 const [pending,startTransition]=useTransition();const [rangeError,setRangeError]=useState(false);
 const cache=useRef(new Map<string,Item[]>());
 useAgencyPopover(root,open,setOpen,input);
 const q=value.trim(),searchable=q.length>=3&&q.length<=80;
 const params=caseFilterQuery(query,value,draft);
 const countKey=JSON.stringify(params);
 useEffect(()=>{if(!advanced)return;const a=new AbortController(),timer=setTimeout(async()=>{try{const r=await fetch("/api/agency/cases/count",{method:"POST",headers:{"Content-Type":"application/json"},body:countKey,cache:"no-store",signal:a.signal});if(!r.ok)return;const data=await r.json() as {total:number};if(!a.signal.aborted)setMatching({key:countKey,total:data.total})}catch{}},450);return()=>{clearTimeout(timer);a.abort()}},[advanced,countKey]);
 useEffect(()=>{
  if(!open||!searchable)return;
  const hit=cache.current.get(q);if(hit){setRemote({q,items:hit,error:false});return}
  const abort=new AbortController();
  const timer=window.setTimeout(async()=>{
   try{
    const res=await fetch("/api/agency/cases/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({q,filters:query}),cache:"no-store",signal:abort.signal});
    if(!res.ok)throw Error("search");
    const data=await res.json() as {items:Item[]};
    if(!abort.signal.aborted){if(cache.current.size>=12)cache.current.clear();cache.current.set(q,data.items);setActive(-1);setRemote({q,items:data.items,error:false})}
   }catch{if(!abort.signal.aborted)setRemote({q,items:[],error:true})}
  },250);
  return()=>{window.clearTimeout(timer);abort.abort()};
 },[q,open,searchable]);

 const items=useMemo(()=>{
  const local=recent.filter(i=>[i.title,i.detail,...(i.aliases??[])].some(s=>fold(s).includes(fold(q))));
  const server=remote?.q===q&&!remote.error?remote.items:[];
  return (q.length>=3&&remote?.q===q&&!remote.error?server:[...new Map([...server,...local].map(i=>[i.id,i])).values()]).slice(0,5);
 },[recent,q,remote]);
 useEffect(()=>{if(open&&active>=0)document.getElementById(uid+"-"+active)?.scrollIntoView({block:"nearest"})},[open,active,uid]);
 function choose(item:Item){setOpen(false);setActive(-1);startTransition(()=>router.push(detailLink(item.id,caseLink({...query,page:String(currentPage)}))))}
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setOpen(false);setActive(-1);
  if(params.from&&params.to&&params.from>params.to){setRangeError(true);if(!filterDialog.current?.open)filterDialog.current?.showModal();setAdvanced(true);return}setRangeError(false);
  if(filterDialog.current?.open)filterDialog.current.close();
  startTransition(()=>router.push(caseLink(params)));
 }
 const busy=open&&searchable&&remote?.q!==q;
 const interpretedPeriod=casePeriod(query.q),interpreted=caseSearch(interpretedPeriod.text);
 const focus=caseFocus(query.focus);
 const extra={
  fr:{country:"Destination",sort:"Trier par",recent:"Dernière activité",submitted:"Soumission récente",oldest:"Plus anciens",priority:"Action prioritaire",missing:"Pièces manquantes"},
  en:{country:"Destination",sort:"Sort by",recent:"Last activity",submitted:"Recently submitted",oldest:"Oldest first",priority:"Action priority",missing:"Missing documents"},
  ar:{country:"الوجهة",sort:"الترتيب",recent:"آخر نشاط",submitted:"أحدث تقديم",oldest:"الأقدم",priority:"أولوية الإجراء",missing:"وثائق ناقصة"}
 }[locale];
 const views=followUpLabels[locale];
 const fluid={
  fr:{title:"Affiner les dossiers",close:"Fermer",followUp:"Suivi",clear:"Retirer",clearSearch:"Effacer la recherche",active:"Filtres appliqués",show:"Afficher les dossiers"},
  en:{title:"Refine cases",close:"Close",followUp:"Follow-up",clear:"Remove",clearSearch:"Clear search",active:"Applied filters",show:"Show cases"},
  ar:{title:"تصفية الطلبات",close:"إغلاق",followUp:"المتابعة",clear:"إزالة",clearSearch:"مسح البحث",active:"عوامل التصفية المطبقة",show:"عرض الطلبات"}
 }[locale];
 const chips=([
  {key:"status",label:query.status&&(statuses.find(s=>s.value===query.status)?.label??t.status)},
  {key:"country",label:query.country&&(countries.find(s=>s.value===query.country)?.label??extra.country)},
  {key:"period",label:creationPeriodLabel(query,locale)},
  {key:"missing",label:query.missing==="1"?extra.missing:undefined},
  {key:"focus",label:focus?views[focus]:undefined},
 ] as const).filter(c=>c.label);
 const count=chips.length;
 return <form className={"case-filters "+styles.form} action="/portal/applications" method="get" onSubmit={submit} aria-busy={pending} role="search">
  {["queue","documents","per"].map(k=>query[k]?<input key={k} type="hidden" name={k} value={query[k]}/>:null)}
  <div className="case-search-line fluid-search-line"><div className="fluid-search-shell">
   <div ref={root} className="case-search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false)}}>
    <div className="case-search-input"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
     <label className="sr-only" htmlFor={uid}>{t.search}</label>
     <input ref={input} id={uid} data-directory-shortcut aria-keyshortcuts="Control+k Meta+k" name="q" type="search" dir="auto" className="input" value={value} placeholder={t.placeholder} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={uid+"-list"} aria-activedescendant={open&&items[active]?uid+"-"+active:undefined}
      onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)} onChange={e=>{setValue(e.target.value);setRemote(null);setActive(-1);setOpen(true)}} onKeyDown={e=>{
       if(e.nativeEvent.isComposing)return;
       if(e.key==="Enter"&&open&&items[active]){e.preventDefault();choose(items[active]!)}
       else if(e.key==="Escape"&&open){e.preventDefault();setOpen(false);setActive(-1)}
       else if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();setOpen(true);setActive(i=>items.length?Math.max(0,Math.min(items.length-1,i+(e.key==="ArrowDown"?1:-1))):-1)}
      }}/>
     {value||query.q?<button type="button" className={styles.clearSearch} aria-label={fluid.clearSearch} onClick={()=>{
       setValue("");setRemote(null);setActive(-1);input.current?.focus();setOpen(false);
       if(query.q)startTransition(()=>router.push(removeCaseCriterion(query,"q")));
     }}><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>:<kbd aria-hidden="true">Ctrl K</kbd>}
    </div>
    <div className="case-search-popup" hidden={!open}>
     <p className="case-search-scope">{({fr:"Suggestions dans la vue actuelle",en:"Suggestions in current view",ar:"اقتراحات في العرض الحالي"}[locale])}</p><div id={uid+"-list"} role="listbox" aria-label={t.suggestions}>
      {items.map((item,i)=><div key={item.id} id={uid+"-"+i} role="option" aria-selected={i===active} onMouseDown={e=>e.preventDefault()} onMouseMove={()=>setActive(i)} onClick={()=>choose(item)}><div><strong><bdi>{item.title}</bdi></strong><small><bdi>{item.detail}</bdi></small></div><span aria-hidden="true">›</span></div>)}
     </div>
     <p role="status" aria-live="polite">{busy?t.searching:remote?.q===q&&remote.error?t.unavailable:!items.length?t.noSuggestions:""}</p>
    </div>
   </div>
   <button type="submit" className="btn-primary fluid-search-submit" aria-label={t.search} disabled={pending}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><span className={styles.searchAction}>{t.search}</span></button></div>
   <button ref={filterButton} className="btn-secondary case-filter-toggle" type="button" aria-haspopup="dialog" aria-expanded={advanced} aria-controls={uid+"-filters"} onClick={()=>{setOpen(false);filterDialog.current?.showModal();setAdvanced(true)}}><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 5h14M6 10h8m-5 5h2"/></svg>{t.filters}{count?" ("+count+")":""}<span aria-hidden="true">{advanced?"⌃":"⌄"}</span></button>
  <div className="case-sort-line">
   <label htmlFor={uid+"-sort"}>{extra.sort}</label>
   <CaseSelectField id={uid+"-sort"} name="sort" label={extra.sort} value={query.sort??"recent"} compact
    options={[{value:"recent",label:extra.recent},{value:"submitted",label:extra.submitted},{value:"oldest",label:extra.oldest},{value:"priority",label:extra.priority}]}
    onChange={sort=>{setOpen(false);startTransition(()=>router.push(caseLink({...params,sort})))}}/>
  </div></div>
  <dialog ref={filterDialog} id={uid+"-filters"} className="fluid-filter-dialog" aria-labelledby={uid+"-filter-title"}
    onClose={()=>{
      setAdvanced(false);setRangeError(false);setFilterVersion(v=>v+1);
      setDraft(caseFilterDraft(query));setMatching(null);filterButton.current?.focus({preventScroll:true});
    }} onClick={e=>{if(e.target===e.currentTarget)filterDialog.current?.close()}}>
   <div className="fluid-filter-inner">
    <header className="fluid-filter-header">
     <h2 id={uid+"-filter-title"}>{fluid.title}</h2>
     <button className="fluid-close" type="button" aria-label={fluid.close} onClick={()=>filterDialog.current?.close()}>×</button>
    </header>
    <div key={filterVersion} className="case-advanced case-advanced-v4 fluid-filter-fields">
     <div>
      <label htmlFor={uid+"-status"}>{t.status}</label>
      <CaseSelectField name="status" id={uid+"-status"} label={t.status} value={draft.status}
       onChange={status=>setDraft({...draft,status})} options={[{value:"",label:t.all},...statuses]}/>
     </div>
     <div>
      <label htmlFor={uid+"-country"}>{extra.country}</label>
      <CaseSelectField id={uid+"-country"} name="country" label={extra.country} value={draft.country}
       onChange={country=>setDraft({...draft,country})} options={[{value:"",label:t.all},...countries]}/>
     </div>
     <div>
      <label htmlFor={uid+"-focus"}>{fluid.followUp}</label>
      <CaseSelectField id={uid+"-focus"} name="focus" label={fluid.followUp} value={draft.focus}
       onChange={next=>setDraft({...draft,focus:caseFocus(next)??""})}
       options={[{value:"",label:t.all},...CASE_FOCUSES.map(value=>({value,label:views[value]}))]}/>
     </div>
     <label className={styles.missing}>
      <input type="checkbox" name="missing" value="1" checked={draft.missing} onChange={e=>setDraft({...draft,missing:e.target.checked})}/>
      {extra.missing}
     </label>
     <CaseRangeCalendar locale={locale} value={draft} onChange={v=>{setDraft({...draft,...v});setRangeError(false)}}/>
     {rangeError?<p role="alert" className="adaptive-range-error">{({fr:"Période invalide",en:"Invalid period",ar:"فترة غير صالحة"}[locale])}</p>:null}
    </div>
    <footer className="case-filter-actions fluid-filter-footer">
     <Link href={resetHref} className="case-reset" onClick={()=>filterDialog.current?.close()}>{t.reset}</Link>
     <button type="submit" className="btn-primary" disabled={pending}>
      <span aria-live="polite" aria-atomic="true">{fluid.show}{matching?.key===countKey?<> (<bdi>{matching.total.toLocaleString(locale)}</bdi>)</>:null}</span>
     </button>
    </footer>
   </div>
  </dialog>
  {(interpreted.statusCode||interpreted.missing||interpretedPeriod.period)&&query.q?<p className="case-interpreted" role="status">{({fr:"Recherche interprétée :",en:"Interpreted search:",ar:"تفسير البحث:"}[locale])} {[(interpreted.q??""),statuses.find(s=>s.value===interpreted.statusCode)?.label,interpreted.missing?extra.missing:null,interpretedPeriod.period?({fr:{today:"Aujourd’hui",week:"Cette semaine",month:"Ce mois-ci"},en:{today:"Today",week:"This week",month:"This month"},ar:{today:"اليوم",week:"هذا الأسبوع",month:"هذا الشهر"}}[locale][interpretedPeriod.period]):null].filter(Boolean).join(" · ")}</p>:null}
  {count>0?<div className={styles.applied} role="group" aria-label={fluid.active}>
   {chips.map(c=><Link key={c.key} href={removeCaseCriterion(query,c.key)} aria-label={fluid.clear+" "+c.label}>
    <bdi>{c.label}</bdi>
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>
   </Link>)}
   {count>1||query.q?<Link href={resetHref} className="case-reset">{t.reset}</Link>:null}
  </div>:null}
  {pending?<p className="case-loading" role="status" aria-live="polite">{t.loading}</p>:null}
 </form>;
}
