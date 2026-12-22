"use client";
import { CaseSelectField } from "../applications/case-select-field";
import { StaffDocumentViewer, StaffPreviewButton } from "@/components/staff-document-viewer";
import { AgencyDateRange } from "../agency-calendar";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

export function WalletDrawer({id,title,trigger,close,children,className="btn-primary",openFromHash=false}:{id:string;title:string;trigger:ReactNode;close:string;children:ReactNode;className?:string;openFromHash?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const button=useRef<HTMLButtonElement>(null);
 const open=()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal()};
 useEffect(()=>{
   if(!openFromHash)return;
   const check=()=>{if(window.location.hash==="#"+id&&dialog.current&&!dialog.current.open)dialog.current.showModal()};
   check();window.addEventListener("hashchange",check);return()=>window.removeEventListener("hashchange",check);
 },[id,openFromHash]);
 return <><button ref={button} type="button" className={className} aria-haspopup="dialog" aria-controls={id+"-dialog"} onClick={open}>{trigger}</button>
 <dialog id={id+"-dialog"} ref={dialog} className="wallet-drawer" aria-labelledby={id+"-title"} onClose={e=>{if(e.target!==e.currentTarget)return;if(openFromHash&&window.location.hash==="#"+id)window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);if(button.current?.isConnected)button.current.focus({preventScroll:true})}}>
 <div className="wallet-drawer-head"><h2 id={id+"-title"}>{title}</h2><button type="button" className="wallet-close" onClick={()=>dialog.current?.close()} aria-label={close}>×</button></div>
 <div className="wallet-drawer-body">{children}</div></dialog></>
}
type Option = { value: string; label: string };
export function WalletFilters({ q, type, period, from, to, types, periods, today, locale, labels, exportControl }: {
  q: string; type: string; period: string; from: string; to: string; types: Option[]; periods: Option[];
  today: string; locale: "fr" | "en" | "ar";
  labels: { search:string; type:string; period:string; reset:string; from:string; to:string; apply:string; loading:string; all:string; more:string };
  exportControl: ReactNode;
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [search, setSearch] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(q);
  const stopTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => () => stopTimer(), []);
  useEffect(() => { if (!timer.current && pending.current === q) setSearch(q); }, [q]);

  function apply(next: { q?: string; type?: string; period?: string; from?: string; to?: string }) {
    stopTimer();
    const v = { q: search.trim(), type, period, from, to, ...next };
    pending.current = v.q;
    const p = new URLSearchParams({lang: locale});
    const per = new URLSearchParams(window.location.search).get("per");
    if (per) p.set("per", per);
    if (v.q) p.set("q", v.q);
    if (v.type) p.set("type", v.type);
    if (v.period !== "all") p.set("period", v.period);
    if (v.period === "custom") {
      if (v.from) p.set("from", v.from);
      if (v.to) p.set("to", v.to);
    }
    startTransition(() => router.replace("/portal/wallet?" + p.toString(), { scroll: false }));
  }
  const current = periods.find(row => row.value === period)?.label ?? labels.period;
  return <div className="wallet-smart-controls" aria-busy={busy}>
    <div className="wallet-control-top">
      <form className="wallet-smart-search" role="search" onSubmit={e=>{e.preventDefault();apply({});}}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>
        </svg>
        <input aria-label={labels.search} placeholder={labels.search} value={search} type="search" maxLength={120}
          onChange={event => {
            const value = event.target.value;
            setSearch(value);
            stopTimer();
            timer.current = setTimeout(() => apply({q: value.trim()}), 300);
          }}/>
        <button type="submit" className="sr-only">{labels.apply}</button>
      </form>
      <div className="wallet-control-actions">
        <CaseSelectField id="wallet-filter-type" name="type" label={labels.type}
          options={types.map(row=>({value:row.value,label:row.value?row.label:labels.type+" · "+row.label}))}
          value={type} onChange={value=>apply({type:value})}/>
        <AgencyDateRange locale={locale} label={period==="all" || period==="custom" ? labels.period : current}
          todayValue={today} from={period==="custom" ? from : ""} to={period==="custom" ? to : ""}
          presets={periods.filter(o=>o.value!=="all" && o.value!=="custom")}
          onPreset={value=>apply({period:value})}
          onChange={(a,b)=>apply({period:a&&b?"custom":"all",from:a,to:b})}/>
        {q || type || period!=="all" ? <button className="wallet-clear" type="button" onClick={()=>{
          setSearch("");apply({q:"",type:"",period:"all",from:"",to:""});
        }}>{labels.reset}</button> : null}
        {exportControl}
      </div>
      <span role="status" className="sr-only">{busy ? labels.loading : ""}</span>
    </div>
  </div>;
}
export function WalletCopy({value,label,done,failed}:{value:string;label:string;done:string;failed:string}){
 const [status,setStatus]=useState("");
 return <><button className="btn-secondary" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(value);setStatus(done)}catch{setStatus(failed)}}}>{label}</button>{status?<small role="status">{status}</small>:null}</>;
}

/** Server pagination follows available space, without fetching or hiding ledger rows client-side. */
export function WalletViewport({per,page}:{per:number;page:number}){
 const router=useRouter();
 const anchor=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  const measure=()=>{
   if(!anchor.current||window.location.hash||document.querySelector("dialog[open]")||document.activeElement instanceof HTMLInputElement||document.activeElement instanceof HTMLTextAreaElement||document.activeElement instanceof HTMLSelectElement)return;
   const top=anchor.current.getBoundingClientRect().top+window.scrollY;
   const available=window.innerHeight-top-85;
   const rowHeight=window.matchMedia("(max-width:760px)").matches?84:72;
   const next=Math.max(3,Math.min(12,Math.floor(available/rowHeight)));
   if(next===per)return;
   // Changing viewport must not lose the first transaction on the current page.
   const nextPage=Math.floor((page-1)*per/next)+1;
   const p=new URLSearchParams(window.location.search);p.set("per",String(next));if(nextPage>1)p.set("page",String(nextPage));else p.delete("page");
   p.delete("success");p.delete("error");router.replace("/portal/wallet?"+p.toString()+window.location.hash,{scroll:false});
  };
  const schedule=()=>{if(timer)clearTimeout(timer);timer=setTimeout(measure,250)};
  schedule();window.addEventListener("resize",schedule);
  return()=>{if(timer)clearTimeout(timer);window.removeEventListener("resize",schedule)};
 },[per,page,router]);
 return <div ref={anchor} className="wallet-viewport-anchor" aria-hidden="true"/>;
}
export function WalletReceipt({id, name, locale, preview, download, label}: {
  id:string; name:string; locale:"fr"|"en"|"ar"; preview:string; download:string; label:string;
}) {
  const href="/api/topups/"+id+"/proof";
  return <StaffDocumentViewer locale={locale} surface="agency" files={[{id,name,href,label,mime:null}]}>
    <div className="wallet-export-links">
      <StaffPreviewButton id={id} className="btn-secondary">{preview}</StaffPreviewButton>
      <a className="btn-secondary" href={href} download>{download}</a>
    </div>
  </StaffDocumentViewer>;
}
