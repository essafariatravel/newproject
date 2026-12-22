"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {useFormStatus} from "react-dom";
import {markAgencyNotificationsRead} from "./notification-actions";
type Locale="fr"|"en"|"ar";
import {notificationCopy} from "./notification-copy";
export function NotificationIcon({kind}:{kind:"action"|"wallet"|"message"|"case"|"accepted"|"document"|"folder"}){return <span className="sn-icon" data-kind={kind}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind==="folder"?<path d="M3 6h7l2 2h9v12H3z"/>:kind==="message"?<path d="M21 11a9 9 0 0 1-9 9H4l2-4a9 9 0 1 1 15-5Z"/>:kind==="wallet"?<><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M21 10h-6v5h6m-3-2.5h.1"/></>:kind==="document"?<path d="M6 3h8l4 4v14H6zM14 3v5h4m-9 5h6m-6 4h6"/>:kind==="action"?<><path d="M12 3 2 21h20L12 3Zm0 6v5m0 3h.01"/></>:<><path d="M6 3h8l4 4v14H6zM14 3v5h4m-9 6 2 2 4-4"/></>}</svg></span>}
function ReadButton({label,all,disabled}:{label:string;all?:boolean;disabled?:boolean}){const {pending}=useFormStatus();return <button type="submit" className="sn-read" aria-label={label} title={label} disabled={pending||disabled}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={all?"m3 12 4 4 9-9m-5 9 2 2 9-9":"m5 12 4 4L19 6"}/></svg>{all?<span>{label}</span>:null}</button>}
export function NotificationRead({id,label,all,disabled,locale="fr"}:{id?:string;back:string;label:string;all?:boolean;disabled?:boolean;locale?:Locale}){const router=useRouter(),[error,setError]=useState(false);return <form action={async()=>{setError(false);try{if(await markAgencyNotificationsRead(id??null))router.refresh();else setError(true)}catch{setError(true)}}}><ReadButton label={label} all={all} disabled={disabled}/>{error?<span role="alert" className="sn-feedback">{notificationCopy[locale].readError}</span>:null}</form>}
function OpenButton({title,compact}:{title:string;compact?:boolean}){const {pending}=useFormStatus();return <button className={compact?"sn-action":"sn-open-title"} type="submit" disabled={pending}>{title}{compact?<span className="directional-arrow" aria-hidden="true">›</span>:null}</button>}
export function NotificationOpen({id,href,unread,title,compact,locale="fr",rowHit=false,onOpen}:{id:string;href:string;unread:boolean;title:string;compact?:boolean;locale?:Locale;rowHit?:boolean;onOpen?:()=>void}){const router=useRouter(),[error,setError]=useState(false);return unread?<form className={rowHit?"sn-row-hit":undefined} action={async()=>{setError(false);try{if(await markAgencyNotificationsRead(id)){onOpen?.();router.push(href);router.refresh()}else setError(true)}catch{setError(true)}}}>{rowHit?<RowHitButton title={title}/>:<OpenButton title={title} compact={compact}/>} {error?<span role="alert" className="sn-feedback">{notificationCopy[locale].readError}</span>:null}</form>:<Link className={rowHit?"sn-row-hit":compact?"sn-action":"sn-open-title"} href={href} onClick={()=>onOpen?.()} aria-label={title}>{rowHit?<span className="sr-only">{title}</span>:<>{title}{compact?<span className="directional-arrow" aria-hidden="true">›</span>:null}</>}</Link>}
function RowHitButton({title}:{title:string}){const {pending}=useFormStatus();return <button type="submit" aria-label={title} disabled={pending}><span className="sr-only">{title}</span></button>}
export function NotificationCount({initial,label,actionTotal=0,locale="fr"}:{initial:number;label:string;actionTotal?:number;locale?:Locale}){const [count,setCount]=useState(initial);useEffect(()=>setCount(initial),[initial]);useEffect(()=>{const listener=(e:Event)=>{const n=(e as CustomEvent).detail;if(typeof n==="number")setCount(n)};window.addEventListener("essafaria-notifications",listener);return()=>window.removeEventListener("essafaria-notifications",listener)},[]);return <p aria-live="polite">{count?`${count} ${count===1&&locale==="fr"?"non lue":label.toLocaleLowerCase()}`:notificationCopy[locale].readAll}{actionTotal?` · ${actionTotal} ${actionTotal===1?notificationCopy[locale].pendingOne:notificationCopy[locale].pendingMany}`:""}</p>}
export function NotificationFit({page,signature}:{page:number;signature:string}){
 const navigationKey=signature;useLayoutEffect(()=>{const feed=document.querySelector<HTMLElement>(".essafaria-notifications .sn-feed");if(feed)feed.scrollTop=0},[page,navigationKey]);useEffect(()=>{const feed=document.querySelector<HTMLElement>(".essafaria-notifications .sn-feed");if(!feed)return;function navigate(e:KeyboardEvent){if(e.key!=="ArrowUp"&&e.key!=="ArrowDown"||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||document.querySelector(".sn-preview[open]"))return;const active=document.activeElement;const targets=Array.from(feed!.querySelectorAll<HTMLButtonElement>("button.sn-row-hit,button.sn-group-trigger"));const index=targets.findIndex(el=>el===active);if(index<0)return;const next=targets[index+(e.key==="ArrowDown"?1:-1)];if(next){e.preventDefault();next.focus({preventScroll:true});next.scrollIntoView({block:"nearest"})}}feed.addEventListener("keydown",navigate);return()=>feed.removeEventListener("keydown",navigate)},[]);return null
}

/** Native modal: keyboard trap, Escape and focus restoration without routing the feed. */
export function NotificationPreview({title,label,locale,children,actions,trigger,compact=false,kind="case",unreadId}:{title:string;label:string;locale:Locale;children:ReactNode;actions?:ReactNode;trigger?:ReactNode;compact?:boolean;kind?:string;unreadId?:string}){
 const dialog=useRef<HTMLDialogElement>(null),button=useRef<HTMLButtonElement>(null),switching=useRef(false),seen=useRef(false);
 const router=useRouter(),[position,setPosition]=useState({prev:false,next:false}),[readError,setReadError]=useState(false);
 const t=notificationCopy[locale];
 function neighbors(){const all=Array.from(button.current?.closest(".sn-feed")?.querySelectorAll<HTMLButtonElement>("button[data-sn-preview-trigger]")??[]);const index=all.indexOf(button.current!);return {prev:index>0?all[index-1]:undefined,next:index>=0?all[index+1]:undefined}}
 function open(){if(!dialog.current||dialog.current.open)return;switching.current=false;const nearby=neighbors();setPosition({prev:!!nearby.prev,next:!!nearby.next});dialog.current.showModal();dialog.current.querySelector(".sn-preview-body")?.scrollTo(0,0);seen.current=true}
 function close(){dialog.current?.close()}
 function move(direction:"prev"|"next"){const target=neighbors()[direction];if(!target)return;switching.current=true;close();target.click()}
 function onClose(){
  if(!switching.current){button.current?.focus({preventScroll:true});button.current?.scrollIntoView({block:"nearest"})}
  if(!seen.current||!unreadId)return;
  seen.current=false;
  setReadError(false);
  void markAgencyNotificationsRead(unreadId).then(ok=>{
   if(ok)router.refresh();
   else setReadError(true);
  }).catch(()=>setReadError(true));
 }
 return <><button ref={button} data-sn-preview-trigger type="button" className={compact?"sn-group-trigger":"sn-row-hit"} aria-label={label} aria-haspopup="dialog" onClick={open}>{trigger??<span className="sr-only">{label}</span>}</button><dialog ref={dialog} className="sn-preview sn-signature" data-kind={kind} dir={locale==="ar"?"rtl":"ltr"} aria-label={title} onClose={onClose} onKeyDown={event=>{
  if(!event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.nativeEvent.isComposing)return;
  if(event.key==="ArrowUp"||event.key==="ArrowDown"){
   event.preventDefault();
   move(event.key==="ArrowUp"?"prev":"next");
  }
 }} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}}><header><span className="sn-signature-panel-label">{t.title}</span><nav aria-label={t.pages}><button type="button" disabled={!position.prev} onClick={()=>move("prev")} aria-keyshortcuts="Alt+ArrowUp" aria-label={t.priorEvent} title={t.priorEvent}><PanelNavIcon kind="up"/></button><button type="button" disabled={!position.next} onClick={()=>move("next")} aria-keyshortcuts="Alt+ArrowDown" aria-label={t.nextEvent} title={t.nextEvent}><PanelNavIcon kind="down"/></button><button type="button" onClick={close} aria-label={t.close} title={t.close}><PanelNavIcon kind="close"/></button></nav></header><div className="sn-preview-body">{children}</div>{actions||unreadId?<footer className="sn-signature-footer">{actions}{unreadId?<small>{t.panelRead}</small>:null}</footer>:null}</dialog>
 {readError&&unreadId?<span className="sn-feedback" role="alert" style={{gridColumn:"2 / -1"}}>{t.readError}</span>:null}</>
}
function PanelNavIcon({kind}:{kind:"up"|"down"|"close"}){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={kind==="up"?"m6 15 6-6 6 6":kind==="down"?"m6 9 6 6 6-6":"m6 6 12 12M18 6 6 18"}/></svg>}
export function NotificationCopyReference({value,locale}:{value:string;locale:Locale}){const t=notificationCopy[locale],[state,setState]=useState<"idle"|"copied"|"error">("idle");return <span className="sn-copy-reference"><bdi>{value}</bdi><button type="button" aria-label={t.copyReference} title={t.copyReference} onClick={async()=>{try{await navigator.clipboard.writeText(value);setState("copied")}catch{setState("error")}}}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{state==="copied"?<path d="m5 12 4 4L19 6"/>:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/></>}</svg></button><span className="sn-copy-feedback" role="status">{state==="copied"?t.copied:state==="error"?t.copyError:""}</span></span>}
export function NotificationHighlight({value,q}:{value:string;q:string}){
 const words=q.trim().split(/\s+/).filter(x=>x.length>1).slice(0,6);
 if(!words.length)return <>{value}</>;
 const pattern=new RegExp("("+words.map(x=>x.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&")).join("|")+")","gi");
 return <>{value.split(pattern).map((part,index)=>index%2?<mark key={index}>{part}</mark>:part)}</>;
}
