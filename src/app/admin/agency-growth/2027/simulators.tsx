"use client";
import {useState} from "react";
import {simulateGrowth,simulatePromotion} from "@/lib/growth-2027";
type Locale="fr"|"en"|"ar";
const copy={
fr:{growth:"Simulateur de croissance",promotion:"Simulateur de promotion",fields:["Agences","Acheteuses (%)","Commandes / agence","Panier (DA)","Prix (DA)","Coût fournisseur (DA)","Remise (%)","Marge minimale (%)"],metrics:["Acheteurs","Commandes","Volume brut (DA)","Prix proposé (DA)","Contribution unitaire (DA)","Marge"],missing:"Coût réel requis — simulation bloquée",eligible:"Proposition à valider",blocked:"Marge insuffisante",note:"Hypothèses uniquement. Aucun prix, portefeuille ou paiement modifié."},
en:{growth:"Growth simulator",promotion:"Promotion simulator",fields:["Agencies","Buyers (%)","Orders / agency","Basket (DZD)","Price (DZD)","Supplier cost (DZD)","Discount (%)","Minimum margin (%)"],metrics:["Buyers","Orders","Gross volume (DZD)","Proposed price (DZD)","Unit contribution (DZD)","Margin"],missing:"Actual cost required — simulation blocked",eligible:"Proposal for approval",blocked:"Insufficient margin",note:"Assumptions only. No price, wallet or payment changed."},
ar:{growth:"محاكاة النمو",promotion:"محاكاة العروض",fields:["الوكالات","المشترية (%)","طلبات لكل وكالة","المتوسط (دج)","السعر (دج)","تكلفة المورد (دج)","الخصم (%)","الهامش الأدنى (%)"],metrics:["المشترون","الطلبات","القيمة الإجمالية (دج)","السعر المقترح (دج)","مساهمة الوحدة (دج)","الهامش"],missing:"التكلفة مطلوبة — المحاكاة محظورة",eligible:"اقتراح للموافقة",blocked:"هامش غير كاف",note:"افتراضات فقط. لا تغيير للأسعار أو المحفظة أو الدفع."}
} as const;
export function GrowthSimulators({locale}:{locale:Locale}){
 const c=copy[locale], [values,setValues]=useState(["500","50","4","8000","10000","","10","20"]);
 const limits=[10000,100,100,1000000,1000000,1000000,100,100];
 const v=(i:number)=>Number(values[i]??0);
 const f=(i:number)=><label key={i} className="block text-sm text-slate-600">{c.fields[i]}<input type="number" min={0} max={limits[i]} step={1} value={values[i]} onChange={e=>{const raw=e.target.value;setValues(old=>old.map((x,j)=>j===i?(raw===""?"":String(Math.min(limits[i]!,Math.max(0,Math.trunc(Number(raw)||0))))):x))}} className="input mt-2 w-full tabular-nums"/></label>;
 const g=simulateGrowth(v(0),v(1)*100,v(2),v(3)*100),p=simulatePromotion(v(4)*100,values[5]===""?null:v(5)*100,v(6)*100,v(7)*100);
 const n=(x:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(x);
 const metric=(label:string,value:string)=><div key={label} className="border-b border-line py-3"><p className="text-xs text-slate-600">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p></div>;
 return <section className="space-y-4 border-t border-line pt-4"><h2 className="text-lg font-semibold">{c.growth}</h2><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0,1,2,3].map(f)}</div><div className="grid grid-cols-3 gap-4">{metric(c.metrics[0],n(g.buyers))}{metric(c.metrics[1],n(g.orders))}{metric(c.metrics[2],n(g.gross/100))}</div><h2 className="text-lg font-semibold">{c.promotion}</h2><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[4,5,6,7].map(f)}</div>{p?<><div className="grid grid-cols-3 gap-4">{metric(c.metrics[3],n(p.price/100))}{metric(c.metrics[4],n(p.contribution/100))}{metric(c.metrics[5],p.margin===null?"—":n(p.margin*100)+" %")}</div><p className="text-sm font-medium">{p.eligible?c.eligible:c.blocked}</p></>:<p className="text-sm">{c.missing}</p>}<p className="text-xs text-slate-600">{c.note}</p></section>
}
