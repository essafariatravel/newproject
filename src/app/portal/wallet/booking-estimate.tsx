"use client";
import { useState } from "react";
import Link from "next/link";
import { formatAmount } from "@/lib/format";

type Offer={countryId:string;country:string;id:string;name:string;fee:string};
type Locale="fr"|"en"|"ar";
const copy={
 fr:{destination:"Destination",programme:"Formule",party:"Voyageurs",unit:"Tarif par voyageur",capacity:"Dossiers finançables",amount:"Total estimé",remaining:"Solde après envoi",missing:"Montant manquant",create:"Nouvelle demande",plus:"Ajouter un voyageur",minus:"Retirer un voyageur",balance:"Solde disponible"},
 en:{destination:"Destination",programme:"Visa option",party:"Travellers",unit:"Fee per traveller",capacity:"Applications covered",amount:"Estimated total",remaining:"Balance after submission",missing:"Amount needed",create:"New application",plus:"Add a traveller",minus:"Remove a traveller",balance:"Available balance"},
 ar:{destination:"الوجهة",programme:"نوع التأشيرة",party:"المسافرون",unit:"التعرفة لكل مسافر",capacity:"عدد الطلبات الممكنة",amount:"المجموع التقديري",remaining:"الرصيد بعد الإرسال",missing:"المبلغ الناقص",create:"طلب جديد",plus:"إضافة مسافر",minus:"حذف مسافر",balance:"الرصيد المتاح"}
};
function quote(balance:string,fee:string,size:number){
 const credit=Math.round(Number(balance)*100), unit=Math.round(Number(fee)*100), total=unit*size;
 if(!Number.isSafeInteger(credit)||!Number.isSafeInteger(total)||unit<0||size<1)return null;
 return {covered:unit>0?Math.max(0,Math.floor(credit/unit)):null,total:total/100,net:(credit-total)/100};
}
export function BookingEstimate({locale,offers,balance,limit,canCreate,funding,note}:{
 locale:Locale;offers:Offer[];balance:string;limit:number;canCreate:boolean;funding:{id:string;label:string}|null;note:string;
}){
 const t=copy[locale], [programme,setProgramme]=useState(""),[size,setSize]=useState(1);
 const countries=[...new Map(offers.map(o=>[o.countryId,o.country])).entries()].sort((a,b)=>a[1].localeCompare(b[1],locale));
 const current=offers.find(o=>o.id===programme)??offers[0];
 if(!current)return null;
 const count=Math.min(size,limit),q=quote(balance,current.fee,count);
 if(!q)return null;
 const params=new URLSearchParams({destination:current.countryId,programme:current.id});
 if(count>1){params.set("mode","group");params.set("size",String(count))}
 return <div className="p36-estimate">
   <label>{t.destination}<select className="input" value={current.countryId} onChange={e=>setProgramme(offers.find(o=>o.countryId===e.target.value)?.id??"")}>
     {countries.map(([id,name])=><option key={id} value={id}>{name}</option>)}
   </select></label>
   <label>{t.programme}<select className="input" value={current.id} onChange={e=>setProgramme(e.target.value)}>
     {offers.filter(o=>o.countryId===current.countryId).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
   </select></label>
   {limit>1&&<div className="p36-quantity" role="group" aria-label={t.party}>
     <strong>{t.party}</strong><button type="button" aria-label={t.minus} onClick={()=>setSize(count-1)} disabled={count<=1}>−</button>
     <output>{count}</output><button type="button" aria-label={t.plus} onClick={()=>setSize(count+1)} disabled={count>=limit}>+</button>
   </div>}
   <dl aria-live="polite" aria-atomic="true">
     <div><dt>{t.balance}</dt><dd><bdi>{formatAmount(balance)}</bdi></dd></div>
     <div><dt>{t.unit}</dt><dd><bdi>{formatAmount(current.fee)}</bdi></dd></div>
     {q.covered!==null&&<div><dt>{t.capacity}</dt><dd>{new Intl.NumberFormat(locale).format(q.covered)}</dd></div>}
     <div><dt>{t.amount}</dt><dd><bdi>{formatAmount(q.total)}</bdi></dd></div>
     <div data-low={q.net<0}><dt>{q.net<0?t.missing:t.remaining}</dt><dd><bdi>{formatAmount(Math.abs(q.net))}</bdi></dd></div>
   </dl>
   <small>{note}</small>
   {q.net<0?funding&&<button type="button" className="btn-primary" onClick={e=>{
     const next=document.getElementById(funding.id+"-trigger");
     if(!(next instanceof HTMLButtonElement)||next.disabled)return;
     e.currentTarget.closest("dialog")?.close();
     next.click();
     document.getElementById(funding.id+"-dialog")?.querySelector<HTMLButtonElement>(".wallet-close")?.focus();
   }}>{funding.label}</button>:canCreate&&<Link className="btn-primary" prefetch={false} href={"/portal/applications/new?"+params.toString()}>{t.create}</Link>}
 </div>;
}
