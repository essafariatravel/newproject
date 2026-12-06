import {algerDay, type Agency,type Product,type Usage} from "./marketing-intelligence";
export const STUDIO_ENTITY="marketing_campaign_studio";
export const STUDIO_SAVE="MARKETING_CAMPAIGN_DRAFT_SAVED";
export const STUDIO_CANCEL="MARKETING_CAMPAIGN_DRAFT_CANCELLED";
export const SEGMENTS=["all","discovery","crossSell","reactivation","loyalty"] as const;
export type Segment=typeof SEGMENTS[number];
export type CampaignPlan={name:string;productId:string;segment:Segment;subjectA:string;subjectB:string;preheader:string;title:string;body:string;reviewDate:string;mode:"draft"|"queued";cta?:"portal"|"register"|"academy";locale?:"fr"|"en"|"ar"};
export const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function parsePlan(raw:Record<string,unknown>,now:Date):CampaignPlan{
 const field=(key:string,max:number,required=true)=>{const v=raw[key];if(typeof v!=="string"||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)||required&&!v.trim())throw Error("Invalid "+key);return v.trim()};
 const name=field("name",100),productId=raw.productId,segment=raw.segment,mode=raw.mode;
 if(!uuid(productId)||typeof segment!=="string"||!(SEGMENTS as readonly string[]).includes(segment)||!(mode==="draft"||mode==="queued"))throw Error("Invalid selection");
 const subjectA=field("subjectA",160),subjectB=field("subjectB",160,false),preheader=field("preheader",180,false),title=field("title",120),body=field("body",1800),reviewDate=field("reviewDate",10);
 if(/[\r\n]/.test(subjectA+subjectB+preheader)||!/^\d{4}-\d{2}-\d{2}$/.test(reviewDate)||!Number.isFinite(Date.parse(reviewDate))||new Date(reviewDate).toISOString().slice(0,10)!==reviewDate||reviewDate<algerDay(now)||reviewDate>algerDay(new Date(now.getTime()+90*86400000)))throw Error("Invalid date or subject");
 if(subjectB&&subjectA===subjectB)throw Error("Variants must differ");
 const cta=raw.cta??"portal",locale=raw.locale??"fr";
 if(cta!=="portal"&&cta!=="register"&&cta!=="academy"||locale!=="fr"&&locale!=="en"&&locale!=="ar")throw Error("Invalid creative settings");
 return {name,productId,segment:segment as Segment,subjectA,subjectB,preheader,title,body,reviewDate,mode,...(raw.cta!==undefined?{cta}:{}),...(raw.locale!==undefined?{locale}:{})};
}
export function audienceFor(agencies:Agency[],usage:Usage[],product:Product,segment:Segment,now:Date,dates:Map<string,string|null>){
 const cutoff=now.getTime()-60*86400000;
 const grouped=new Map<string,Usage[]>();for(const u of usage){const rows=grouped.get(u.agencyId);if(rows)rows.push(u);else grouped.set(u.agencyId,[u])}
 return agencies.flatMap(a=>{
  const own=grouped.get(a.id)??[],same=own.find(u=>u.productId===product.id);
  const kind:Exclude<Segment,"all">=!own.length?"discovery":!same?"crossSell":same.last.getTime()<=cutoff?"reactivation":"loyalty";
  if(segment!=="all"&&segment!==kind)return [];
  const date=dates.get(a.id);
  const reason=a.duplicate?"duplicate":a.status!=="consented"||a.frequency==="none"?"permission":a.destinations.length&&!a.destinations.includes(product.iso)?"destination":!date||date>algerDay(now)?"frequency":"review";
  return [{agency:a,kind,reason}];
 });
}
export function chooseVariant(campaignId:string,agencyId:string,hasB:boolean):"A"|"B"{
 if(!hasB)return "A";let h=2166136261;for(const c of campaignId+":"+agencyId){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0)%2===0?"A":"B";
}

/** Optimistic revision token checked under the existing campaign transaction lock. */
export function revisionAllowed(latest:{id:string;action:string}|undefined,expected:unknown){return !!latest&&latest.action===STUDIO_SAVE&&uuid(expected)&&latest.id===expected}

/** Only validated snapshots are exposed; legacy dates may be in the past. */
export function readStoredPlan(raw:Record<string,unknown>|null):CampaignPlan|null{
 if(!raw||typeof raw.reviewDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(raw.reviewDate))return null;
 const at=new Date(raw.reviewDate+"T00:00:00Z");if(!Number.isFinite(at.getTime()))return null;
 try{return parsePlan(raw,at)}catch{return null}
}
export function samePlan(a:CampaignPlan,b:CampaignPlan){return JSON.stringify(a)===JSON.stringify(b)}
export function planOffset(value:unknown){return typeof value==="string"&&/^\d{1,5}$/.test(value)?Math.min(10000,Math.floor(Number(value)/25)*25):0}
