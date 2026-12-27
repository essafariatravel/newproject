"use client";

import Link from "next/link";
import {useEffect, useSyncExternalStore} from "react";
import {useRouter} from "next/navigation";
import type {TravellerSource} from "@/lib/traveller-hub-policy";
import "./request-drafts.css";

type Locale="fr"|"en"|"ar";
export type DraftPerson={
  key:number; name:string; nationality:string; passport:string; expiry:string;
  source:TravellerSource|null; files:Record<string,File[]>;
};
export type DraftData={
  mode:"single"|"group"; countryId:string; visaId:string; country:string; programme:string;
  fingerprint:string; people:DraftPerson[]; departure:string; notes:string; owner:string|null;
  suppressed:string[]; reused:File[]; batch:File[]; active:number;
};
export type RequestDraftLink={
  id:string; href:string; name:string; programme:string; country:string; count:number; files:number;
};
type RecordEntry={data:DraftData; until:number; timer:number; link:RequestDraftLink};

// Tab memory only. No names, passport numbers, file handles or draft bodies in
// URLs, server records, Web Storage or IndexedDB. Recheck the live catalogue.
const drafts=new Map<string,RecordEntry>();
const listeners=new Set<()=>void>();
const empty:RequestDraftLink[]=[];
let currentScope="";
let links=empty;
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
function changed(){
  links=Array.from(drafts.values(),d=>d.link).reverse();
  for(const listener of listeners)listener();
}
function clear(){
  for(const d of drafts.values())window.clearTimeout(d.timer);
  drafts.clear();currentScope="";changed();
}
if(typeof window!=="undefined")window.addEventListener("pagehide",clear);
function activate(scope:string){
  if(!scope)return;
  if(currentScope&&currentScope!==scope)clear();
  currentScope=scope;
  for(const [id,entry] of drafts)if(entry.until<=Date.now())discardDraft(scope,id);
}
export function discardDraft(scope:string,id?:string){
  if(!id||currentScope!==scope)return;
  const entry=drafts.get(id);
  if(!entry)return;
  window.clearTimeout(entry.timer);
  drafts.delete(id);
  changed();
}
export function readDraft(scope:string,id:string){
  activate(scope);
  return currentScope===scope?drafts.get(id)?.data:undefined;
}
export function useRequestDrafts(scope:string){
  useEffect(()=>{activate(scope)},[scope]);
  return useSyncExternalStore(subscribe,()=>currentScope===scope?links:empty,()=>empty);
}
function keep(scope:string,data:DraftData,priorId?:string){
  activate(scope);
  const id=priorId&&drafts.has(priorId)?priorId:crypto.randomUUID();
  if(!scope||!data.people.length||!data.fingerprint||(!drafts.has(id)&&drafts.size>=8))return false;
  const params=new URLSearchParams({destination:data.countryId,programme:data.visaId,resume:id});
  if(data.mode==="group"){params.set("mode","group");params.set("size",String(data.people.length))}
  const link={id,href:"/portal/applications/new?"+params,name:data.people.find(p=>p.name.trim())?.name??"",
    programme:data.programme,country:data.country,count:data.people.length,
    files:data.people.reduce((n,p)=>n+Object.values(p.files).flat().length,data.batch.length)};
  discardDraft(scope,id);
  const ttl=30*60*1000;
  drafts.set(id,{link,data,until:Date.now()+ttl,timer:window.setTimeout(()=>discardDraft(scope,id),ttl)});
  changed();
  return true;
}
export const draftCopy={
  fr:{title:"Brouillons",resume:"Reprendre plus tard",remove:"Retirer",expire:"Dans cet onglet pendant 30 min, jusqu’à actualisation.",absent:"Brouillon expiré ou programme modifié. Vérifiez votre demande avant de continuer.",full:"Vous avez 8 brouillons. Retirez-en un avant de poursuivre.",other:"Seul le mode affiché sera conservé. Quitter les deux préparations ?",confirm:"Retirer ce brouillon et ses pièces de cet onglet ?"},
  en:{title:"Drafts",resume:"Resume later",remove:"Remove",expire:"In this tab for 30 min or until refreshed.",absent:"Draft expired or programme changed. Check the application before continuing.",full:"You have 8 drafts. Remove one to save another.",other:"Only the visible mode will be saved. Leave both preparations?",confirm:"Remove this draft and its files from this tab?"},
  ar:{title:"المسودات",resume:"المتابعة لاحقًا",remove:"حذف",expire:"في هذا التبويب لمدة 30 دقيقة أو حتى التحديث.",absent:"انتهت صلاحية المسودة أو تغير البرنامج. تحققوا من الطلب قبل المتابعة.",full:"لديكم 8 مسودات. احذفوا واحدة منها لحفظ مسودة أخرى.",other:"سيتم حفظ الوضع الحالي فقط. هل تريدون مغادرة التحضيرين؟",confirm:"حذف المسودة وملفاتها من هذا التبويب؟"}
};
export function SavePreparation({locale,scope,priorId,disabled,otherDirty,prepare}:{locale:Locale;scope:string;priorId?:string;disabled:boolean;otherDirty?:boolean;prepare:()=>DraftData}){
  const t=draftCopy[locale],router=useRouter();
  return <div className="p36-park">
    <button type="button" disabled={disabled} onClick={()=>{
      if(disabled||(otherDirty&&!window.confirm(t.other)))return;
      if(!keep(scope,prepare(),priorId)){window.alert(t.full);return}
      router.push("/portal");
    }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Z"/></svg>{t.resume}</button>
    <small>{t.expire}</small>
  </div>;
}
export function RequestDrafts({scope,locale}:{scope:string;locale:Locale}){
  const t=draftCopy[locale],list=useRequestDrafts(scope);
  if(!list.length)return null;
  return <section className="p36-tab-drafts">
    <h3>{t.title} · {list.length}</h3><small>{t.expire}</small>
    {list.map(d=><div key={d.id}>
      <Link href={d.href} prefetch={false}>
        <strong><bdi>{d.name||d.country}</bdi>{d.count>1?" × "+d.count:""}</strong>
        <small>{d.name?d.country+" · ":""}{d.programme}</small>
      </Link>
      <button type="button" aria-label={t.remove+" · "+(d.name||d.country)} onClick={()=>{if(window.confirm(t.confirm))discardDraft(scope,d.id)}}>{t.remove}</button>
    </div>)}
  </section>;
}
