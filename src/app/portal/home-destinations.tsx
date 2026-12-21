"use client";
import {useState,useRef,useId,type ReactNode,type ComponentProps} from "react";
import {destinationPhoto} from "./agency-destination";
import Link from "next/link";
import {DashboardDestination,CountryFlag} from "./dashboard-interactions";
import {formatAmount,formatVisaProcessingDays} from "@/lib/format";
type Locale="fr"|"en"|"ar";
type Programme={id:string;code:string;countryId:string;name:string;description:string;fee:string;minDays:number;maxDays:number};
type Requirement={id:string;name:string;required:boolean;notes:string|null};
const words={
 fr:{programmes:"Programmes disponibles",one:"1 programme disponible",close:"Fermer",choose:"Choisir cette formule",conditions:"Conditions du programme",wallet:"Solde insuffisant",shortfall:"Montant manquant",topup:"Recharger le portefeuille",fee:"Frais de dossier",estimate:"Délai indicatif",none:"Aucun programme disponible",review:"Aucun débit à cette étape.",documents:"Documents nécessaires",required:"obligatoires",optional:"Facultatif",unknown:"Liste temporairement indisponible. Elle sera vérifiée dans la demande.",noDocs:"Aucune pièce configurée pour ce programme.",last:"Dernier programme choisi",compare:"Comparer les programmes",chooseProgramme:"Choisir ce programme",available:"Solde disponible",other:"Autres programmes"},
 en:{programmes:"Available programmes",one:"1 programme available",close:"Close",choose:"Choose this option",conditions:"Programme conditions",wallet:"Insufficient balance",shortfall:"Amount missing",topup:"Top up wallet",fee:"Application fee",estimate:"Indicative timeframe",none:"No programme available",review:"No charge at this stage.",documents:"Required documents",required:"required",optional:"Optional",unknown:"List temporarily unavailable. It will be verified in the application.",noDocs:"No documents configured for this programme.",last:"Last selected programme",compare:"Compare programmes",chooseProgramme:"Choose this programme",available:"Available balance",other:"Other programmes"},
 ar:{programmes:"البرامج المتاحة",one:"برنامج واحد متاح",close:"إغلاق",choose:"اختيار هذا البرنامج",conditions:"شروط البرنامج",wallet:"الرصيد غير كافٍ",shortfall:"المبلغ الناقص",topup:"شحن المحفظة",fee:"رسوم الطلب",estimate:"المدة التقديرية",none:"لا توجد برامج متاحة",review:"لا يتم الخصم في هذه المرحلة.",documents:"الوثائق المطلوبة",required:"إلزامية",optional:"اختياري",unknown:"القائمة غير متاحة مؤقتًا. سيتم التحقق منها داخل الطلب.",noDocs:"لا توجد وثائق محددة لهذا البرنامج.",last:"آخر برنامج تم اختياره",compare:"مقارنة البرامج",chooseProgramme:"اختيار هذا البرنامج",available:"الرصيد المتاح",other:"برامج أخرى"}
};
function Arrow(){return <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>}
function Chevron(){return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>}
export function HomeDestinations({programmes,requirements,scope,balance,canTopup,locale,heading,featuredId,...props}:Omit<ComponentProps<typeof DashboardDestination>,"locale"|"onChoose">&{programmes:Programme[];requirements:Record<string,Requirement[]|null>;scope:string;balance:string;canTopup:boolean;locale:Locale;heading?:ReactNode;featuredId?:string}){
 const t=words[locale],uid=useId(),dialog=useRef<HTMLDialogElement>(null),restore=useRef<HTMLElement|null>(null),[selected,setSelected]=useState(""),[active,setActive]=useState(""),[remembered,setRemembered]=useState("");
 const country=props.options.find(x=>x.id===selected),items=programmes.filter(p=>p.countryId===selected),programme=items.find(p=>p.id===active)??items[0];
 const storageKey=(countryId:string)=>"essafaria:programme:"+scope+":"+countryId;
 function choose(id:string){restore.current=document.activeElement instanceof HTMLElement?document.activeElement:null;let previous="";try{previous=localStorage.getItem(storageKey(id))??""}catch{};const match=programmes.some(p=>p.countryId===id&&p.id===previous)?previous:"";setSelected(id);setRemembered(match);setActive(match);if(!dialog.current?.open)dialog.current?.showModal()}
 function remember(){if(programme)try{localStorage.setItem(storageKey(selected),programme.id)}catch{}}
 const fee=Number(programme?.fee),available=Number(balance),known=balance.trim()!==""&&Number.isFinite(available)&&Number.isFinite(fee)&&fee>=0,low=known&&available<fee;
 const description = (programme?.description ?? "").split(/(\*\*[^*]+\*\*)/g);
 const docs=programme?requirements[programme.id]:null;
 const required=docs?.filter(r=>r.required).length;
 const price=programme?formatAmount(programme.fee,"DZD",locale):"";
 const money=price.endsWith(" DZD")?price.slice(0,-4):price;
 const featured=props.options.find(o=>o.id===featuredId);
 const photo=featured&&destinationPhoto(featured.iso,true);
 const prices=programmes.filter(p=>p.countryId===featuredId);
 const minimum=Math.min(...prices.map(p=>p.fee.trim()?Number(p.fee):NaN));
 const from={fr:"À partir de",en:"From",ar:"ابتداءً من"}[locale];
 return <><style>{destinationDesktopCss}</style>
 <div className="agency-opening" data-photo={!!photo}>
  <div>{heading}<section className="dash-command home-destination" aria-label={props.labels?.title}>
   <DashboardDestination {...props} shortcutIds={(props.shortcutIds??[]).filter(id=>!photo||id!==featuredId)} locale={locale} onChoose={choose}/>
  </section></div>
  {featured&&photo?<button type="button" className="agency-featured" aria-haspopup="dialog"
   style={{backgroundImage:"url("+photo+")"}} onClick={()=>choose(featured.id)}>
   <span><strong>{featured.name}</strong>
   <span>{prices.length===1?t.one:prices.length+" · "+t.programmes}
    {Number.isFinite(minimum)&&minimum>=0?<> · {from} <bdi>{formatAmount(minimum,"DZD",locale)}</bdi></>:null}
   </span></span><Arrow/>
  </button>:null}
 </div>
 <dialog ref={dialog} dir={locale==="ar"?"rtl":"ltr"} className="home-programme-dialog destination-experience" data-multiple={items.length>1} aria-labelledby={uid} onClose={()=>{restore.current?.focus({preventScroll:true});setSelected("");setActive("");setRemembered("")}} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
 <div className="destination-shell">
 <header className="destination-hero"><div className="destination-identity"><span className="destination-flag">{country?<CountryFlag iso={country.iso}/>:null}</span><div><p>{items.length===1?t.one:items.length+" · "+t.programmes}</p><h2 id={uid}>{country?.name??t.programmes}</h2></div></div><button type="button" className="destination-close" aria-label={t.close} onClick={()=>dialog.current?.close()}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
 {programme?<div className="destination-body">
 {items.length>1?<section className="destination-comparison" aria-label={t.compare}><h3>{t.compare}</h3><div className="destination-options">{items.map(p=><button type="button" key={p.id} aria-pressed={p.id===programme.id} onClick={()=>setActive(p.id)}><span><strong>{p.name}</strong>{p.id===remembered?<small>{t.last}</small>:null}<small>{formatVisaProcessingDays(p.code,p.minDays,p.maxDays,locale)}
  {requirements[p.id] && <> · {documentCount(requirements[p.id]?.filter(r=>r.required).length ?? 0,locale)}</>}
 </small></span><bdi>{formatAmount(p.fee,"DZD",locale)}</bdi><span className="destination-selection" aria-hidden="true"/></button>)}</div></section>:null}
 <section className="destination-detail" key={programme.id}>
 <h3>{programme.name}</h3>
 <div className="destination-essentials"><div><span>{t.fee}</span><strong className="destination-price"><bdi>{money}</bdi>{price.endsWith(" DZD")?<small>DZD</small>:null}</strong></div><div><span>{t.estimate}</span><strong className="destination-time">{formatVisaProcessingDays(programme.code,programme.minDays,programme.maxDays,locale)}</strong></div></div>
 {low && <div className="destination-wallet-state" data-low="true" role="status">
   <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/></svg>
   <div><strong>{t.wallet}</strong><p>{t.shortfall} · <bdi>{formatAmount((Math.round(fee*100)-Math.round(available*100))/100,"DZD",locale)}</bdi></p></div>
 </div>}
 <details className="destination-disclosure"><summary><span>{t.documents}{required!==undefined?<small>{documentCount(required,locale)}</small>:null}</span><Chevron/></summary><div className="destination-disclosure-body">{docs==null?<p>{t.unknown}</p>:docs.length===0?<p>{t.noDocs}</p>:<ul>{docs.map(r=><li key={r.id}><span>{r.name}{!r.required?<small> · {t.optional}</small>:null}</span>{r.notes?<p>{r.notes}</p>:null}</li>)}</ul>}</div></details>
 {programme.description?<details className="destination-disclosure" open={description.length>1}><summary><span>{t.conditions}</span><Chevron/></summary><div className="destination-disclosure-body"><p>{description.map((part,i)=>i%2?<strong key={i}>{part.slice(2,-2)}</strong>:part)}</p></div></details>:null}
 <footer className="destination-footer"><p>{t.review}</p>{low&&canTopup?<Link className="destination-cta" href="/portal/wallet#topup" onClick={()=>dialog.current?.close()}>{t.topup}<Arrow/></Link>:<Link className="destination-cta" href={"/portal/applications/new?destination="+encodeURIComponent(selected)+"&programme="+encodeURIComponent(programme.id)} onClick={()=>{remember();dialog.current?.close()}}>{t.choose}<Arrow/></Link>}</footer>
 </section></div>:<p className="destination-empty">{t.none}</p>}
 </div></dialog></>
}

function documentCount(n:number,locale:Locale){
 if(locale==="fr")return n+" "+(n===1?"pièce requise":"pièces requises");
 if(locale==="en")return n+" "+(n===1?"required document":"required documents");
 return n===0?"لا وثائق مطلوبة":n===1?"وثيقة واحدة":n===2?"وثيقتان":n+(n<=10?" وثائق":" وثيقة");
}

const destinationDesktopCss = `
@media(min-width:1024px){
 .destination-experience .destination-options button{font-variant-numeric:tabular-nums;min-height:66px}
 .destination-experience .destination-options button[aria-pressed=true]{background:#f3f6f8;color:#0b1c30}
 .destination-experience .destination-options button:focus-visible,
 .destination-experience .destination-cta:focus-visible,
 .smart-home .home-action-row:focus-visible{outline:2px solid #215777;outline-offset:-2px}
 .destination-experience .destination-detail .destination-price{font-variant-numeric:tabular-nums}
 .smart-home .home-action-row:hover{background:#f5f7fa}
}
@media(min-width:1024px) and (prefers-reduced-motion:no-preference){
 .destination-experience .destination-options button,.smart-home .home-action-row{transition:background-color 140ms ease-out}
 .destination-experience[open] .destination-detail{animation:agency-option-in 175ms ease-out}
 .destination-experience .destination-cta{transition:transform 130ms ease-out}
 .destination-experience .destination-cta:active{transform:scale(.985)}
 @keyframes agency-option-in{from{transform:translateY(4px);opacity:.45}to{transform:translateY(0);opacity:1}}
}
`;
