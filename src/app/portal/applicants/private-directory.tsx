"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import "./private-directory.css";
import Link from "next/link";
import {Mark} from "../applications/register-icon";
import {CaseSelectField} from "../applications/case-select-field";

export type DirectoryPage = { content: ReactNode; page: number; total: number; pageCount: number; counts?:Record<string,number> };
export type DirectoryFilter = { page: number; q: string; status: string };
const copy = {
  fr: { clear: "Effacer", reset: "Réinitialiser", prev: "Précédent", next: "Suivant", loading: "Recherche…", error: "Recherche interrompue. Les résultats précédents restent affichés.", retry: "Réessayer", count: "Résultats" },
  en: { clear: "Clear", reset: "Reset", prev: "Previous", next: "Next", loading: "Searching…", error: "Search interrupted. The previous results are still displayed.", retry: "Retry", count: "Results" },
  ar: { clear: "مسح", reset: "إعادة الضبط", prev: "السابق", next: "التالي", loading: "جارٍ البحث…", error: "توقف البحث. لا تزال النتائج السابقة معروضة.", retry: "إعادة المحاولة", count: "النتائج" },
};

// Search terms live in this component. Pagination and tabs never interpolate them into an href.
export function PrivateDirectory({ initial, filter, title, hint, locale, tabs, statusFilter, searchAction }: {
  initial: DirectoryPage; filter: DirectoryFilter; title: string; hint: string; locale: keyof typeof copy;
  tabs?: { key: string; label: string }[];
  statusFilter?: {label:string; cases:string; states:{value:string;label:string}[]};
  searchAction: (criteria: DirectoryFilter) => Promise<DirectoryPage>;
}) {
  const t = copy[locale];
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const pageChanged = useRef(false);
  const [current, setCurrent] = useState(filter);
  const [result, setResult] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const composing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const number = new Intl.NumberFormat(locale);
  useEffect(() => () => { generation.current++; if (timer.current) clearTimeout(timer.current); }, []);
  useLayoutEffect(() => {
    if (!pageChanged.current) return;
    pageChanged.current = false;
    if (document.activeElement === input.current) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [result]);
  function update(next: Partial<DirectoryFilter>, wait = 0) {
    const request = ++generation.current;
    if (timer.current) clearTimeout(timer.current);
    const criteria = { ...current, page: 1, ...next };
    setCurrent(criteria);
    setBusy(true);
    setFailed(false);
    timer.current = setTimeout(async () => {
      try {
        const data = await searchAction(criteria);
        if (request === generation.current) {
          pageChanged.current = Boolean(next.page && next.page !== result.page);
          setResult(data);
        }
      } catch {
        if (request === generation.current) setFailed(true);
      } finally {
        if (request === generation.current) setBusy(false);
      }
    }, wait);
  }
  const pager = result.pageCount > 1 && <nav aria-label={title}>
    <button type="button" disabled={busy || result.page <= 1} onClick={()=>update({page:result.page-1})}>{t.prev}</button>
    <bdi dir="ltr">{number.format(result.page)} / {number.format(result.pageCount)}</bdi>
    <button type="button" disabled={busy || result.page >= result.pageCount} onClick={()=>update({page:result.page+1})}>{t.next}</button>
  </nav>;
  return <section className="directory-v3" dir={locale==="ar"?"rtl":"ltr"}>
    <div className="directory-top">
      <h1>{title}</h1>
      {statusFilter&&<Link className="adr-open-cases" prefetch={false} href="/portal/applications"><Mark name="folder"/>{statusFilter.cases}</Link>}
      <form role="search" className="directory-field" onSubmit={event=>{ event.preventDefault(); update({}); }}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
        </svg>
        <input ref={input} type="search" maxLength={160} placeholder={hint} aria-label={hint} value={current.q} autoComplete="off" spellCheck={false}
          onKeyDown={e=>{if(e.key==="Escape" && !e.nativeEvent.isComposing && current.q){e.preventDefault();update({q:""});}}}
          onCompositionStart={()=>{
            composing.current=true;
            generation.current++;
            if(timer.current)clearTimeout(timer.current);
            setBusy(false);
          }}
          onCompositionEnd={e=>{composing.current=false;update({q:e.currentTarget.value},250);}}
          onChange={e=>{
            if(composing.current)setCurrent({...current,q:e.currentTarget.value});
            else update({q:e.currentTarget.value},250);
          }} dir="auto"/>
        {current.q && <button type="button" onClick={()=>{update({q:""});input.current?.focus();}}>{t.clear}</button>}
      </form>
      {statusFilter&&<div className="adr-status">
        <CaseSelectField name="status" id="adr-status" label={statusFilter.label} icon={<Mark name="filters"/>}
          value={statusFilter.states.some(state=>state.value===current.status)?current.status:""}
          options={[{value:"",label:statusFilter.label},...statusFilter.states]}
          onChange={status=>update({status})}/>
        <button type="button" className="adr-reset" title={t.reset} aria-label={t.reset}
          disabled={!current.status&&!current.q&&result.page===1} onClick={()=>update({status:"",q:""})}><Mark name="reset"/></button>
      </div>}
      {tabs && <div className="directory-tabs" role="group" aria-label={title}>
      {tabs.map(tab=><button key={tab.key} type="button" aria-pressed={current.status===tab.key}
        onClick={()=>update({status:tab.key})}>{tab.label}{result.counts&&<bdi>{number.format(result.counts[tab.key]??0)}</bdi>}</button>)}
      </div>}
    </div>
    <div className="directory-nav" ref={heading} tabIndex={-1}>
      <span role="status">{busy ? t.loading : <>{t.count} · <bdi>{number.format(result.total)}</bdi></>}</span>
      {!statusFilter&&(current.status || result.page > 1) ? <button type="button" onClick={()=>update({status:"",q:""})}>{t.reset}</button> : null}
      {!statusFilter&&pager}
    </div>
    {failed && <div role="alert">{t.error} <button type="button" onClick={()=>update(current)}>{t.retry}</button></div>}
    <div className="directory-results" aria-busy={busy} data-stale={failed}>{result.content}</div>
    {pager&&<div className="directory-nav directory-end">{pager}</div>}
  </section>;
}
