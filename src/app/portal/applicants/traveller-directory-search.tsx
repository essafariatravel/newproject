"use client";
import {useEffect,useRef,useState,type KeyboardEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {directoryCopy,directoryFinishingCopy} from "@/lib/traveller-directory-copy";
import {hubCopy} from "@/lib/traveller-hub-copy";
import {nationalityLabel} from "@/lib/nationalities";
import {useAgencyPopover} from "@/components/agency-popover-controller";
type Match={id:string;name:string;nationality:string;reference:string;passport:string};
export function TravellerDirectorySearch({locale,q,filter,sort}:{locale:"fr"|"en"|"ar";q:string;filter:string;sort:"recent"|"name"|"expiry"}){
 const t=directoryCopy[locale],f=directoryFinishingCopy[locale],router=useRouter(),root=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 const [value,setValue]=useState(q),[open,setOpen]=useState(false),[remote,setRemote]=useState<{q:string;rows:Match[];error:boolean}|null>(null);
 const term=value.trim();useAgencyPopover(root,open&&term.length>=2,setOpen,input);
 useEffect(()=>{if(!open||term.length<2)return;const c=new AbortController();const timer=setTimeout(async()=>{try{const r=await fetch("/api/agency/travellers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"directorySearch",q:term,filter,sort}),cache:"no-store",signal:c.signal});if(!r.ok)throw Error("Search");const d=await r.json();if(!c.signal.aborted)setRemote({q:term,rows:d.rows??[],error:false})}catch{if(!c.signal.aborted)setRemote({q:term,rows:[],error:true})}},320);return()=>{clearTimeout(timer);c.abort()}},[term,open,filter,sort]);
 const result=remote?.q===term?remote:null;
 // Keep native links and Enter-to-search. Arrow keys move focus only on explicit request.
 function navigate(event:KeyboardEvent<HTMLDivElement>){
  if(event.nativeEvent.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
  if(event.key==="Escape"&&open&&term.length>=2){
   event.preventDefault();
   input.current?.focus({preventScroll:true});
   setOpen(false);
   return;
  }
  if(!open||(event.key!=="ArrowDown"&&event.key!=="ArrowUp"))return;
  const links=Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>(".td-suggestions a[href]"));
  if(!links.length)return;
  const index=links.findIndex(link=>link===event.target);
  const next=event.key==="ArrowDown"?index+1:index<0?links.length-1:index-1;
  event.preventDefault();
  (links[next]??input.current)?.focus();
 }
 return <div className="td-toolbar"><form className="td-search" action="/portal/applicants" role="search"><div ref={root} className="td-search-main" onKeyDown={navigate} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false)}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><label className="sr-only" htmlFor="traveller-q">{t.search}</label><input ref={input} id="traveller-q" data-directory-shortcut name="q" type="search" dir="auto" autoComplete="off" maxLength={100} value={value} placeholder={t.search} onFocus={()=>setOpen(true)} onChange={e=>{setValue(e.target.value);setRemote(null);setOpen(true)}} aria-controls={open&&term.length>=2?"traveller-suggestions":undefined} aria-keyshortcuts="ArrowDown ArrowUp"/><kbd aria-hidden="true">Ctrl K</kbd><input type="hidden" name="filter" value={filter}/><input type="hidden" name="sort" value={sort}/>{open&&term.length>=2?<div className="td-suggestions" id="traveller-suggestions" role="group" aria-label={t.suggestions}><p role="status">{t.suggestions}{result?.rows.length?<bdi> · {new Intl.NumberFormat(locale).format(result.rows.length)}</bdi>:null}</p>{!result?<small role="status">{t.searching}</small>:result.error?<small role="status">{t.searchFail}</small>:!result.rows.length?<small role="status">{t.noMatches}</small>:result.rows.map(r=><Link key={r.id} href={"/portal/applicants/"+r.id}><span><strong><bdi>{r.name}</bdi></strong><small>{nationalityLabel(r.nationality,locale)}{r.passport?<> · <bdi>{r.passport}</bdi></>:null}</small></span><span aria-hidden="true" className="td-arrow">→</span></Link>)}</div>:null}</div><button className="btn-primary td-search-submit" type="submit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>{hubCopy[locale].searchAction}</button></form><label className="td-sort"><span>{f.sort}</span><select aria-label={f.sort} value={sort} onChange={e=>{const params=new URLSearchParams({q:value.trim(),filter,sort:e.currentTarget.value,page:"1"});router.push("/portal/applicants?"+params.toString())}}><option value="recent">{f.recent}</option><option value="name">{f.name}</option><option value="expiry">{f.expiry}</option></select></label></div>
}
