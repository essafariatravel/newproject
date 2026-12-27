"use client";

import Link from "next/link";
import {useRef,useState} from "react";
import {useAgencyPopover} from "@/components/agency-popover-controller";
import {Mark} from "../applications/register-icon";
import {hubCopy} from "@/lib/traveller-hub-copy";
import {directoryCopy} from "@/lib/traveller-directory-copy";

export function TravellerOptions({id,locale,manage}:{id:string;locale:"fr"|"en"|"ar";manage:boolean}){
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  useAgencyPopover(root,open,setOpen,trigger);
  const d=directoryCopy[locale],t=hubCopy[locale];
  return <div className="p36-person-options" ref={root}>
    <button ref={trigger} type="button" onClick={()=>setOpen(!open)} aria-expanded={open}
      aria-label={{fr:"Options du voyageur",en:"Traveller options",ar:"خيارات المسافر"}[locale]}><Mark name="more"/></button>
    {open&&<div onClick={()=>setOpen(false)}>
      <Link href={"/portal/applicants/"+id} prefetch={false}>{d.open}</Link>
      <a href="#traveller-cases">{t.history}</a>
      <a href="#traveller-documents">{t.documents}</a>
      {manage&&<a href="#traveller-management">{{fr:"Gérer le profil",en:"Manage profile",ar:"إدارة الملف"}[locale]}</a>}
    </div>}
  </div>;
}
