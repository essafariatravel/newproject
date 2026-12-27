"use client";

import {useEffect,useState} from "react";
import {maskPassport} from "@/lib/traveller-hub-policy";

export function PassportNumber({locale,number}:{locale:"fr"|"en"|"ar";number:string}){
  const [visible,show]=useState(false);
  useEffect(()=>{
    if(!visible)return;
    const hide=()=>show(false);
    const timer=window.setTimeout(hide,15000);
    window.addEventListener("blur",hide);
    document.addEventListener("visibilitychange",hide);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener("blur",hide);
      document.removeEventListener("visibilitychange",hide);
    };
  },[visible]);
  const label=visible
    ?{fr:"Masquer le passeport",en:"Hide passport number",ar:"إخفاء رقم الجواز"}[locale]
    :{fr:"Afficher le numéro du passeport",en:"Show passport number",ar:"إظهار رقم الجواز"}[locale];
  return <span className="p36-number">
    <strong><bdi dir="ltr">{visible?number:maskPassport(number)}</bdi></strong>
    <button type="button" aria-label={label} title={label} onClick={()=>show(!visible)}
      onBlur={()=>show(false)} onKeyDown={e=>{if(e.key==="Escape")show(false)}}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
        <path d="M2 12C7 2 17 2 22 12 17 22 7 22 2 12Z"/><circle cx="12" cy="12" r="3.25"/>
        {visible&&<path d="M3 3l18 18"/>}
      </svg>
    </button>
  </span>;
}
