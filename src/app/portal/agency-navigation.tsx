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

export function AgencyNavigation({sections,locale,canCreate}:{sections:NavSection[];locale:keyof typeof labels;canCreate:boolean}){
 const path=usePathname(),more=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 const [home,cases,wallet,messages,other,create,title]=labels[locale];
 const links=[{label:home,href:"/portal"},{label:cases,href:"/portal/applications"},{label:wallet,href:"/portal/wallet"},{label:messages,href:"/portal/communications"}];
 const newLink={label:create,href:"/portal/applications/new"};
 const extra=sections.flatMap(s=>s.items).filter(l=>l.href!==newLink.href&&!links.some(item=>item.href===l.href));
 const active=activeNavigationHref([...links,...extra,newLink],path);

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
   {links.map(({href,label})=><Link key={href} prefetch={false} href={href} aria-current={href===active?"page":undefined}>{label}</Link>)}
   <button type="button" ref={button} popoverTarget="agency-more" aria-current={extra.some(l=>l.href===active)?"true":undefined}
    onKeyDown={navigate} onClick={position}>{other}<svg height="16" width="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button>
   <div id="agency-more" popover="auto" ref={more} onKeyDown={navigate}
     onBlur={e=>{if(e.relatedTarget&&e.relatedTarget!==button.current&&!e.currentTarget.contains(e.relatedTarget))more.current?.hidePopover()}}>
     {extra.map(({href,label,comingSoon})=><Link key={href} href={href} prefetch={false} onClick={()=>more.current?.hidePopover()} aria-current={href===active?"page":undefined}>{label}{comingSoon&&<small>{comingSoon}</small>}</Link>)}
   </div>
   {canCreate&&<Link className="agency-create" href={newLink.href} aria-current={active===newLink.href?"page":undefined}>
     <svg height="18" width="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 9h14M9 2v14"/></svg>{create}</Link>}
 </nav>;
}
