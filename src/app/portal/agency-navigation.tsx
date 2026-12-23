"use client";
import {useEffect, useRef, type KeyboardEvent} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {activeNavigationHref} from "@/components/workspace-route";
import type {NavSection} from "@/components/nav-list";

const labels={
 fr:["Accueil","Dossiers","Portefeuille","Messages","Plus","Nouvelle demande","Navigation agence"],
 en:["Home","Applications","Wallet","Messages","More","New application","Agency navigation"],
 ar:["الرئيسية","الطلبات","المحفظة","الرسائل","المزيد","طلب جديد","تصفح الوكالة"]
} as const;

const navPaths:Record<string,string>={
 "/portal":"M3 10.5 12 3l9 7.5v9a1.5 1.5 0 0 1-1.5 1.5H15v-7H9v7H4.5A1.5 1.5 0 0 1 3 19.5Z",
 "/portal/applications":"M3 8V5a1.5 1.5 0 0 1 1.5-1.5H10L13 7h6.5A1.5 1.5 0 0 1 21 8.5v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Zm0 2h18",
 "/portal/applicants":"M14.5 7.7a4.2 4.2 0 1 1-8.4 0 4.2 4.2 0 1 1 8.4 0ZM2.7 20.5a7.6 6.8 0 0 1 15.2 0M17 4.2a4.2 4.2 0 0 1 0 7.3m1 2.7a6.5 6.5 0 0 1 3.5 6.3",
 "/portal/communications":"M5 17a9 9 0 1 1 3.6 3L3 21Z"
};
export function AgencyNavigation({sections,locale,canCreate}:{sections:NavSection[];locale:keyof typeof labels;canCreate:boolean}){
 const path=usePathname(),more=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 const [home,cases,wallet,messages,other,create,title]=labels[locale];
 const passengers=sections.flatMap(s=>s.items).find(l=>l.href==="/portal/applicants");
 const links=[{label:home,href:"/portal"},{label:cases,href:"/portal/applications"},
   ...(passengers?[{label:passengers.label,href:passengers.href}]:[]),{label:messages,href:"/portal/communications"}];
 const walletLink={label:wallet, href:"/portal/wallet"};
 const newLink={label:create,href:"/portal/applications/new"};
 const extra=sections.flatMap(s=>s.items).filter(l=>l.href!==walletLink.href&&l.href!==newLink.href&&!links.some(item=>item.href===l.href));
 const active=activeNavigationHref([...links,...extra,newLink,walletLink],path);

 useEffect(()=>{
   const close=()=>more.current?.hidePopover();
   window.addEventListener("resize",close);
   return ()=>window.removeEventListener("resize",close);
 },[]);

 function position(){
   const r=button.current?.getBoundingClientRect();
   if(!r||!more.current)return;
   more.current.style.top=r.bottom+4+"px";
   more.current.style.left=Math.min(innerWidth-338,Math.max(12,locale==="ar"?r.right-322:r.left))+"px";
 }
 function navigate(event:KeyboardEvent){
   const panel=more.current;
   if(!panel||!["ArrowDown","ArrowUp","Home","End"].includes(event.key))return;
   const options=Array.from(panel.querySelectorAll("a"));
   if(!options.length)return;
   event.preventDefault();
   if(!panel.matches(":popover-open")){position();panel.showPopover()}
   const index=options.findIndex(item=>item===event.target);
   const next=event.key==="Home"?0:event.key==="End"?options.length-1:
     event.key==="ArrowDown"?(index+1)%options.length:index<=0?options.length-1:index-1;
   options[next]?.focus();
 }

 return <nav aria-label={title} className="agency-nav">
   {links.map(({href,label})=><Link key={href} prefetch={false} href={href} aria-current={href===active?"page":undefined}>
      <svg className="p36-nav-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" width="18" height="18"><path d={navPaths[href]}/></svg>{label}
    </Link>)}
   <button type="button" ref={button} popoverTarget="agency-more" aria-current={extra.some(l=>l.href===active)?"true":undefined}
    onKeyDown={navigate} onClick={position}>{other}<svg height="16" width="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button>
   <div id="agency-more" popover="auto" ref={more} onKeyDown={navigate}
     onBlur={e=>{if(e.relatedTarget&&e.relatedTarget!==button.current&&!e.currentTarget.contains(e.relatedTarget))more.current?.hidePopover()}}>
     {extra.map(({href,label,comingSoon})=><Link key={href} href={href} prefetch={false} onClick={()=>more.current?.hidePopover()} aria-current={href===active?"page":undefined}>{label}{comingSoon&&<small>{comingSoon}</small>}</Link>)}
   </div>
   <Link prefetch={false} href={walletLink.href} className="p36-nav-wallet" aria-label={wallet}
     aria-current={active===walletLink.href?"page":undefined}>
     <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" fill="none" aria-hidden="true"><path d="M20 10V7H5a2 2 0 0 1 0-4h12v4M3 5v13a2 2 0 0 0 2 2h15v-5m1-5h-5a2.5 2.5 0 0 0 0 5h5z"/></svg>
     <span id="p36-balance"/><span className="p36-wallet-name">{wallet}</span>
   </Link>
   {canCreate&&path!=="/portal"&&path!==newLink.href&&<Link className="agency-create" href={newLink.href} aria-current={active===newLink.href?"page":undefined}>
     <svg height="18" width="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 9h14M9 2v14"/></svg>{create}</Link>}
 </nav>;
}
