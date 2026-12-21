"use client";
import {useState, type ReactNode} from "react";

type Density="standard"|"compact";
type Props={initial:Density; locale:"fr"|"en"|"ar"; children:ReactNode; heading:ReactNode};

// A temporary view switch never overwrites the user's saved defaults.
export function CaseDensity({initial,locale,children,heading}:Props){
 const [density,setDensity]=useState(initial);
 const labels={
  fr:{group:"Affichage des dossiers",standard:"Vue confortable",compact:"Vue compacte"},
  en:{group:"Case display",standard:"Comfortable view",compact:"Compact view"},
  ar:{group:"عرض الطلبات",standard:"عرض مريح",compact:"عرض مضغوط"}
 }[locale];
 return <div className="essafaria-cases fluid-cases fluid-case-list agency-register" data-density={density} dir={locale==="ar"?"rtl":"ltr"}>
  <header className="case-title fluid-title">
   {heading}
   <div className="register-density" role="group" aria-label={labels.group}>
    {(["standard","compact"] as const).map(value=><button type="button" key={value}
     onClick={()=>setDensity(value)} aria-label={labels[value]} title={labels[value]} aria-pressed={density===value}>
     <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="2"/>
      <path d={value==="compact"?"M3 9h18M3 15h18":"M3 12h18"}/>
     </svg>
    </button>)}
   </div>
  </header>
  {children}
 </div>
}
