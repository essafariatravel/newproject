"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";

type Locale="fr"|"en"|"ar";
const titles={
 fr:["Dossiers","Coffre","Visas","Documents"],
 en:["Applications","Vault","Visas","Documents"],
 ar:["الطلبات","الخزانة","التأشيرات","الوثائق"]
} as const;

export function TravellerSections({locale,history,documents,visas,counts}:{
 locale:Locale;history:ReactNode;documents:ReactNode;visas?:ReactNode;counts:(number|null)[];
}){
 const [active,setActive]=useState(0);
 const nav=useRef<HTMLDivElement>(null);
 const names=titles[locale], sections=[history,documents,...(visas?[visas]:[])];
 const labels=[names[0],visas?names[1]:names[3],names[2]];
 const hasVisas=Boolean(visas);
 useEffect(()=>{
   function reveal(){
     const hash=window.location.hash;
     if(["#traveller-documents","#traveller-vault"].includes(hash))setActive(1);
     else if(hasVisas&&hash==="#traveller-visas")setActive(2);
     else if(!hash||hash==="#traveller-cases")setActive(0);
     else return;
     if(hash)nav.current?.scrollIntoView({block:"nearest"});
   }
   reveal();
   window.addEventListener("hashchange",reveal);
   return()=>window.removeEventListener("hashchange",reveal);
 },[hasVisas]);
 const index=active<sections.length?active:0;
 function select(i:number){
   setActive(i);
   const hash=["#traveller-cases","#traveller-documents","#traveller-visas"][i];
   if(hash)window.history.replaceState(window.history.state,"",hash);
 }
 return <>
   <div className="p36-travel-tabs" ref={nav} role="tablist" aria-label={labels.slice(0,sections.length).join(" · ")}>
     {sections.map((_,i)=><button key={i} type="button" role="tab" id={"p36-tab-"+i} aria-controls={"p36-travel-"+i} aria-selected={index===i} tabIndex={index===i?0:-1}
       onClick={()=>select(i)} onKeyDown={e=>{
         const step=locale==="ar"?-1:1;
         const next=e.key==="ArrowRight"?i+step:e.key==="ArrowLeft"?i-step:e.key==="Home"?0:e.key==="End"?sections.length-1:null;
         if(next===null)return;
         e.preventDefault();const target=(next+sections.length)%sections.length;
         select(target);nav.current?.querySelectorAll("button")[target]?.focus();
       }}>{labels[i]}{counts[i]!=null&&<bdi> · {counts[i]}</bdi>}</button>)}
   </div>
   {sections.map((content,i)=><div className="p36-travel-panel" id={"p36-travel-"+i} key={i} role="tabpanel" aria-labelledby={"p36-tab-"+i} hidden={index!==i} tabIndex={0}>{content}</div>)}
 </>;
}
