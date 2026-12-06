import {CAMPAIGN_FAMILIES,DAY} from "./growth-2027";
export function monthlyEditorialPlan(now:Date){
 const civil=new Date(now.getTime()+3600000),year=civil.getUTCFullYear(),month=civil.getUTCMonth();
 const days=new Date(Date.UTC(year,month+1,0)).getUTCDate(),start=Date.UTC(year,month,1);
 return CAMPAIGN_FAMILIES.map(([family,pillar],i)=>({family,pillar,date:new Date(start+Math.floor(i*days/CAMPAIGN_FAMILIES.length)*DAY).toISOString().slice(0,10),approval:pillar==="pricing",dispatch:false as const}));
}
export function partnerHealth(input:{daysSinceOrder:number|null;orders90:number;destinations:number;daysSinceCreation:number|null}){
 const {daysSinceOrder:d,orders90:o,destinations:n,daysSinceCreation:age}=input;
 if(!Number.isSafeInteger(o)||o<0||!Number.isSafeInteger(n)||n<0||n>o||d!==null&&(!Number.isFinite(d)||d<0)||age!==null&&(!Number.isFinite(age)||age<0)||d===null&&o>0)return null;
 if(d===null)return {score:null,action:age!==null&&age>=7?"activation":"onboarding"} as const;
 const recency=d<=7?50:d<=30?40:d<=60?25:d<=90?10:0;
 const score=recency+Math.min(30,o*5)+Math.min(20,n*5);
 return {score,action:d>60?"reactivation":n<2?"diversification":"retention"} as const;
}
export function rankUnusedDestinations<T extends {id:string;name:string}>(items:T[],used:ReadonlySet<string>,demand:ReadonlyMap<string,number>){
 return items.filter(i=>!used.has(i.id)).sort((a,b)=>(demand.get(b.id)??0)-(demand.get(a.id)??0)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
