/** Commercial analytics and planning. Pure, no sending, pricing or wallet effects. */
import { ACQUISITION_TARGET } from "./agency-growth";
export const TARGET=ACQUISITION_TARGET;
export const DAY=86400000;
export const CAMPAIGN_FAMILIES=[
 ["acquisition-intro","acquisition"],["acquisition-demo","acquisition"],["acquisition-registration","acquisition"],["acquisition-referral","acquisition"],["acquisition-seo","acquisition"],
 ["activation-welcome","activation"],["activation-first-order","activation"],["activation-catalogue","activation"],["activation-wallet","activation"],["activation-tutorial","activation"],
 ["sales-destination","expansion"],["sales-related-product","expansion"],["sales-diversification","expansion"],["sales-seasonal","expansion"],["sales-group","expansion"],
 ["pricing-destination","pricing"],["pricing-agency","pricing"],["pricing-volume","pricing"],["pricing-temporary","pricing"],["pricing-first-order","pricing"],
 ["loyalty-recognition","loyalty"],["loyalty-progress","loyalty"],["loyalty-reactivation","loyalty"],["loyalty-referral","loyalty"],["loyalty-feedback","loyalty"],
 ["product-documents","product"],["product-tracking","product"],["product-notifications","product"],["product-finance","product"],["product-academy","product"]
] as const;
const validInt=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function cents(v:unknown):bigint|null{
 if(typeof v!=="string"||!/^\d{1,12}(\.\d{1,2})?$/.test(v))return null;
 const [whole,decimal=""]=v.split(".");return BigInt(whole!)*100n+BigInt(decimal.padEnd(2,"0"));
}
export type EligibleOrder={id:string;agencyId:string;countryId:string;productId:string;submittedAt:Date;net:string};
export type FinancialCandidate=EligibleOrder&{currency:string|null;statusCode:string;draft:boolean;charges:number;invalid:number;refunds:number;ledgerNet:string;cancelled:boolean};
export function isEligible(o:FinancialCandidate,now:Date){
 const n=cents(o.net),l=cents(o.ledgerNet);
 return o.currency==="DZD"&&!o.draft&&!o.cancelled&&o.statusCode!=="CANCELLED"&&o.charges===1&&o.invalid===0&&o.refunds===0&&n!==null&&n>0n&&n===l&&Number.isFinite(o.submittedAt.getTime())&&o.submittedAt<=now;
}
export type NetworkAccount={id:string;createdAt:Date|null;stage:string;priority:number;name:string};
export function growthMetrics(accounts:NetworkAccount[],orders:EligibleOrder[],now:Date){
 const ids=new Set(accounts.map(a=>a.id));
 const valid=[...new Map(orders.filter(o=>ids.has(o.agencyId)&&Number.isFinite(o.submittedAt.getTime())&&o.submittedAt<=now&&(cents(o.net)??0n)>0n).map(o=>[o.id,o])).values()];
 const byAgency=new Map<string,EligibleOrder[]>();
 for(const o of valid){const group=byAgency.get(o.agencyId);if(group)group.push(o);else byAgency.set(o.agencyId,[o]);}
 const age=(o:EligibleOrder)=>(now.getTime()-o.submittedAt.getTime())/DAY;
 const recent=valid.filter(o=>age(o)>=0&&age(o)<30),prior=valid.filter(o=>age(o)>=30&&age(o)<60);
 const sum=(rows:EligibleOrder[])=>rows.reduce((n,o)=>n+(cents(o.net)??0n),0n);
 const current=sum(recent),previous=sum(prior);
 const first=new Map<string,Date>();
 for(const o of valid){const f=first.get(o.agencyId);if(!f||o.submittedAt<f)first.set(o.agencyId,o.submittedAt)}
 const cohort=[7,30,90].map(days=>{
  const mature=accounts.filter(a=>a.createdAt&&now.getTime()-a.createdAt.getTime()>=days*DAY);
  const activated=mature.filter(a=>{const f=first.get(a.id);return f&&a.createdAt&&f>=a.createdAt&&f.getTime()-a.createdAt.getTime()<=days*DAY}).length;
  return {days,mature:mature.length,activated,rate:mature.length?activated/mature.length:null};
 });
 const past=new Set(valid.filter(o=>age(o)>=90&&age(o)<120).map(o=>o.agencyId)),buyers=new Set(recent.map(o=>o.agencyId));
 const retained=[...past].filter(id=>buyers.has(id)).length;
 const partners=accounts.map(a=>{const own=(byAgency.get(a.id)??[]).filter(o=>age(o)>=0&&age(o)<90);const destinations=new Set(own.map(o=>o.countryId)).size;return {id:a.id,name:a.name,stage:a.stage,priority:a.priority,orders90:own.length,destinations,net90:sum(own).toString(),daysSinceOrder:(byAgency.get(a.id)??[]).reduce<number|null>((d,o)=>d===null?age(o):Math.min(d,age(o)),null),daysSinceCreation:a.createdAt?Math.max(0,(now.getTime()-a.createdAt.getTime())/DAY):null}}).sort((a,b)=>b.priority-a.priority||b.orders90-a.orders90||a.id.localeCompare(b.id));
 const productTotals=new Map<string,{productId:string;orders:number;agencies:Set<string>;net:bigint}>();for(const o of recent){const row=productTotals.get(o.productId)??{productId:o.productId,orders:0,agencies:new Set<string>(),net:0n};row.orders++;row.agencies.add(o.agencyId);row.net+=cents(o.net)??0n;productTotals.set(o.productId,row)}
 const products=[...productTotals.values()].sort((a,b)=>b.orders-a.orders||a.productId.localeCompare(b.productId)).map(r=>({productId:r.productId,orders:r.orders,buyers:r.agencies.size,net:r.net.toString()}));
 return {products,accounts:accounts.length,activated:accounts.filter(a=>first.has(a.id)).length,buyers30:buyers.size,orders30:recent.length,net30:current.toString(),priorNet30:previous.toString(),growth:previous>0n?Number(current-previous)/Number(previous):null,cohort,retention:{base:past.size,retained,rate:past.size?retained/past.size:null},partners};
}
export function simulateGrowth(accounts:number,bps:number,orders:number,amount:number){
 if(![accounts,bps,orders,amount].every(validInt)||bps>10000)throw Error("Invalid assumptions");
 const buyers=BigInt(accounts)*BigInt(bps)/10000n,monthly=buyers*BigInt(orders),gross=monthly*BigInt(amount);
 if(gross>BigInt(Number.MAX_SAFE_INTEGER)||monthly>BigInt(Number.MAX_SAFE_INTEGER))throw Error("Overflow");
 return {buyers:Number(buyers),orders:Number(monthly),gross:Number(gross)};
}
export function simulatePromotion(price:number,cost:number|null,discount:number,floor:number){
 if(cost===null||cost<=0||![price,cost,discount,floor].every(validInt)||price===0||discount>10000||floor>10000)return null;
 const next=BigInt(price)*BigInt(10000-discount)/10000n,contribution=next-BigInt(cost);
 return {price:Number(next),contribution:Number(contribution),margin:next>0n?Number(contribution)/Number(next):null,eligible:next>0n&&contribution>=0n&&contribution*10000n>=BigInt(floor)*next};
}
export function planCalendar(now:Date){
 // Algeria civil-day boundary; calendar is an editorial review queue, not a scheduler.
 const day=new Date(now.getTime()+3600000).toISOString().slice(0,10),start=Date.parse(day+"T00:00:00Z");
 return CAMPAIGN_FAMILIES.map(([family,pillar],i)=>({family,pillar,date:new Date(start+i*DAY).toISOString().slice(0,10),approval:pillar==="pricing",dispatch:false as const}));
}
export function loyaltyPreview(orders:number,thresholds:number[]|null){
 if(!validInt(orders)||!thresholds||thresholds.length!==4||thresholds[0]!==0||thresholds.some((n,i)=>!validInt(n)||(i>0&&n<=thresholds[i-1]!)))return null;
 const levels=["Partner","Preferred","Premium","Elite"] as const;
 let n=0;thresholds.forEach((v,i)=>{if(orders>=v)n=i});return {level:levels[n]!,next:thresholds[n+1]??null,simulation:true as const};
}
export function referralReview(input:{sponsor:string;referred:string;approved:boolean;duplicate:boolean;reviewed:boolean;rewarded:boolean;eligibleOrders:number}){
 return !!input.sponsor&&!!input.referred&&input.sponsor!==input.referred&&input.approved===true&&input.duplicate===false&&input.reviewed===true&&input.rewarded===false&&validInt(input.eligibleOrders)&&input.eligibleOrders>0;
}

export const PROMOTION_TYPES=["destination","agency","volume","temporary","firstOrder"] as const;
export const FEEDBACK_CATEGORIES=["price","destination","product","technical","service","other"] as const;
export function parseProposal(raw:Record<string,unknown>,now:Date){
 const str=(k:string)=>{const x=raw[k];if(typeof x!=="string")throw Error("Invalid "+k);return x.trim()};
 const kind=str("kind"),requestId=str("requestId"),productId=str("productId"),agencyId=str("agencyId");
 if(!PROMOTION_TYPES.some(v=>v===kind)||kind==="agency"&&!agencyId||kind!=="agency"&&agencyId)throw Error("Invalid scope");
 const cost=cents(str("cost")),discount=cents(str("discount")),floor=cents(str("floor")),volume=Number(str("volume")),minOrders=Number(str("minOrders"));
 if(cost===null||cost<=0n||cost>100000000n||discount===null||discount>10000n||discount===0n||floor===null||floor>10000n||!Number.isSafeInteger(volume)||volume<1||volume>100000||!Number.isSafeInteger(minOrders)||minOrders<1||minOrders>100000||(kind!=="volume"&&minOrders!==1||kind==="volume"&&minOrders<2))throw Error("Invalid amounts");
 const startsOn=str("startsOn"),endsOn=str("endsOn"),today=new Date(now.getTime()+3600000).toISOString().slice(0,10);
 const valid=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 if(!valid(startsOn)||!valid(endsOn)||startsOn<today||endsOn<startsOn||Date.parse(endsOn)-Date.parse(today)>90*DAY)throw Error("Invalid dates");
 return {kind,requestId,productId,agencyId,costMinor:Number(cost),discountBps:Number(discount),floorBps:Number(floor),volume,minOrders,startsOn,endsOn};
}

export const validReferralCode=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{48}$/.test(v);
export function identityConflict(a:{name:string;email:string;phone?:string|null},b:{name:string;email:string;phone?:string|null}){
 const name=(s:string)=>s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
 const email=(s:string)=>s.normalize("NFKC").trim().toLowerCase();
 const phone=(s:string|null|undefined)=>{const n=(s??"").replace(/\D/g,"").replace(/^00/,"");return /^0[567]\d{8}$/.test(n)?"213"+n.slice(1):n};
 const an=name(a.name),bn=name(b.name),ae=email(a.email),be=email(b.email),ap=phone(a.phone),bp=phone(b.phone);
 return Boolean(an&&an===bn||ae&&ae===be||ap.length>=7&&ap===bp);
}
export function referralStage(status:string,active:boolean,distinct:boolean,eligible:boolean,reviewed:boolean):"REJECTED"|"PENDING"|"REVIEW"|"WAITING_ORDER"|"VERIFIED"{
 if(status==="REJECTED")return "REJECTED";
 if(status!=="APPROVED")return "PENDING";
 if(!active||!distinct)return "REVIEW";
 if(!eligible)return "WAITING_ORDER";
 return reviewed?"VERIFIED":"REVIEW";
}

export const calendarLabels={fr:["Présentation du partenariat","Démonstration du portail","Invitation à l’inscription","Programme de parrainage","Découverte via recherche","Bienvenue partenaire","Première demande","Découverte du catalogue","Guide de recharge","Tutoriel de démarrage","Destination à découvrir","Prestation complémentaire","Diversification des destinations","Anticipation saisonnière","Demandes de groupe","Remise destination","Offre ciblée agence","Tarif selon volume","Offre temporaire","Première commande","Reconnaissance partenaire","Progression fidélité","Réactivation","Invitation parrainage","Retour d’expérience","Gestion documentaire","Suivi des dossiers","Notifications","Gestion du portefeuille","ESSAFARIA Academy"],en:["Partnership introduction","Portal demo","Registration invitation","Referral programme","Search discovery","Partner welcome","First application","Catalogue discovery","Top-up guide","Getting started","Destination discovery","Related service","Destination diversification","Seasonal planning","Group applications","Destination discount","Agency offer","Volume pricing","Temporary offer","First order","Partner recognition","Loyalty progress","Reactivation","Referral invitation","Partner feedback","Document management","Case tracking","Notifications","Wallet management","ESSAFARIA Academy"],ar:["التعريف بالشراكة","عرض المنصة","دعوة للتسجيل","برنامج الإحالة","الاكتشاف عبر البحث","ترحيب بالشريك","الطلب الأول","استكشاف الخدمات","دليل التعبئة","دليل البداية","وجهة جديدة","خدمة مكملة","تنويع الوجهات","التخطيط الموسمي","طلبات المجموعات","خصم الوجهة","عرض للوكالة","تسعير حسب الحجم","عرض مؤقت","الطلب الأول","تقدير الشريك","تقدم الولاء","إعادة التفعيل","دعوة للإحالة","رأي الشريك","إدارة الوثائق","متابعة الملفات","الإشعارات","إدارة المحفظة","أكاديمية ESSAFARIA"]} as const;
export function campaignLabel(family:string,locale:keyof typeof calendarLabels){const index=CAMPAIGN_FAMILIES.findIndex(x=>x[0]===family);return calendarLabels[locale][index]??family}
