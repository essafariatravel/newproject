/** Draft-only creative and commercial qualification contracts. No I/O. */
export type GrowthLocale="fr"|"en"|"ar";
export const BRAND_ORIGIN="https://visa.essafariavoyages.com";
export const CHANNELS=["EMAIL","IN_APP","WHATSAPP","WEB_PUSH"] as const;
export type Channel=typeof CHANNELS[number];
export type Draft={locale:GrowthLocale;title:string;body:string;subject:string;preheader:string;product?:{country:string;name:string};cta:"register"|"portal"|"academy"};
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
const copy={
fr:{draft:"BROUILLON · À VALIDER",portal:"Accéder à votre espace",register:"Inscrire votre agence",academy:"Découvrir Academy",foot:"Conditions à vérifier sur le portail. Aucun visa garanti.",whatsapp:"Découvrez les services disponibles",push:"Consultez votre espace professionnel."},
en:{draft:"DRAFT · REVIEW REQUIRED",portal:"Open your workspace",register:"Register your agency",academy:"Explore Academy",foot:"Check current conditions in the portal. Visa issuance is not guaranteed.",whatsapp:"Explore available services",push:"Open your professional workspace."},
ar:{draft:"مسودة · للمراجعة",portal:"الدخول إلى فضاء الوكالة",register:"تسجيل الوكالة",academy:"استكشاف الأكاديمية",foot:"تحققوا من الشروط في المنصة. إصدار التأشيرة غير مضمون.",whatsapp:"استكشفوا الخدمات المتاحة",push:"اطلعوا على فضائكم المهني."}
} as const;
export function creativeV51(d:Draft){
 const c=copy[d.locale];if(!c||!d.title.trim()||!d.body.trim()||d.title.length>120||d.body.length>1800||d.subject.length>160||d.preheader.length>180||/[\r\n]/.test(d.subject+d.preheader))return null;
 const target={register:"/agency/register",portal:"/portal",academy:"/portal/academy"}[d.cta];if(!target)return null;
 const url=BRAND_ORIGIN+target,dir=d.locale==="ar"?"rtl":"ltr",e=escape;
 const product=d.product?'<tr><td style="border-top:1px solid #e5e8eb;padding:20px 28px;font-size:15px;color:#071a33">'+e(d.product.country)+' · '+e(d.product.name)+'</td></tr>':"";
 const html='<!doctype html><html lang="'+d.locale+'" dir="'+dir+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https://visa.essafariavoyages.com; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+e(d.subject)+'</title></head><body style="margin:0;background:#f1f5f6;color:#071a33;font-family:Arial,Segoe UI,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;overflow-wrap:anywhere;max-width:620px;background:#fff;text-align:'+(dir==="rtl"?"right":"left")+'"><tr><td style="padding:24px 28px;border-bottom:1px solid #e5e8eb"><img src="'+BRAND_ORIGIN+'/images/essafaria-logo-header.webp" alt="ESSAFARIA TRAVEL" width="145" style="height:auto;max-width:100%"><p style="font-size:11px;color:#647182;letter-spacing:1px">VISA OS · B2B</p></td></tr><tr><td style="padding:32px 28px 16px"><p style="font-size:11px;color:#a52b38;font-weight:bold">'+c.draft+'</p><h1 style="font-size:28px;line-height:1.25;overflow-wrap:anywhere;margin:16px 0;font-weight:600">'+e(d.title)+'</h1><p style="font-size:16px;line-height:1.65;color:#344456;white-space:pre-wrap;overflow-wrap:anywhere">'+e(d.body)+'</p></td></tr>'+product+'<tr><td style="padding:20px 28px"><span style="background:#071a33;color:#fff;padding:12px 18px;display:inline-block;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;font-size:14px;font-weight:bold">'+c[d.cta]+'</span><p style="font-size:12px;color:#647182;overflow-wrap:anywhere">'+e(url)+'</p></td></tr><tr><td style="padding:20px 28px;border-top:1px solid #e5e8eb;font-size:12px;color:#647182">'+c.foot+'<p>ESSAFARIA TRAVEL · VISA OS</p></td></tr></table></td></tr></table></body></html>';
 const shorten=(s:string,n:number)=>Array.from(s).length<=n?s:Array.from(s).slice(0,n-1).join("")+"…";
 return {html,whatsapp:[d.title,d.body,c[d.cta]+": "+url,c.foot].join("\n\n"),inApp:{title:shorten(d.title,80),body:shorten(d.body,240),url},webPush:{title:shorten(d.title,60),body:c.push,url},reviewOnly:true as const};
}
export type ContactEvidence={channel:Channel;campaign:string;at:number;state:"SENT"|"UNKNOWN"|"RESERVED"};
export function channelReview(x:{channel:Channel;campaign:string;now:number;consent:boolean;globalOptOut:boolean;historyComplete:boolean;frequencyDays:number;connectorReady:boolean;history:ContactEvidence[]}){
 if(!CHANNELS.includes(x.channel)||!x.campaign||!Number.isFinite(x.now)||!Number.isSafeInteger(x.frequencyDays)||x.frequencyDays<1)return "INVALID";
 if(x.globalOptOut||!x.consent)return "NO_CONSENT";
 if(!x.historyComplete||x.history.some(h=>!Number.isFinite(h.at)||h.at>x.now||h.state==="UNKNOWN"))return "HISTORY_REVIEW";
 if(x.history.some(h=>h.campaign===x.campaign))return "DUPLICATE";
 if(x.history.some(h=>h.at>x.now-x.frequencyDays*86400000))return "COOLDOWN";
 if(!x.connectorReady)return "CHANNEL_UNAVAILABLE";
 return "REVIEW_ONLY";
}
export function loyaltyDistribution(volumes:number[],thresholds:number[]){
 if(thresholds.length!==4||thresholds[0]!==0||thresholds.some((n,i)=>!Number.isSafeInteger(n)||n<0||(i>0&&n<=thresholds[i-1]!))||volumes.some(n=>!Number.isSafeInteger(n)||n<0))return null;
 const levels=[0,0,0,0];for(const v of volumes){let i=3;while(v<thresholds[i]!)i--;levels[i]!++}return levels;
}
export function learningResult(answers:(number|null)[],key:number[]){
 if(answers.length!==key.length||key.some(n=>!Number.isInteger(n)||n<0))return null;
 return {answered:answers.filter(n=>n!==null).length,correct:answers.filter((n,i)=>n===key[i]).length,total:key.length,complete:answers.every(n=>n!==null)};
}

/** Compare identical-volume scenarios and compute the additional orders needed to preserve contribution. Integer minor units. */
export function promotionImpact(price:number,cost:number,discounted:number,volume:number){
 if(![price,cost,discounted,volume].every(v=>Number.isSafeInteger(v)&&v>=0)||price<=0||cost<=0||discounted>price||volume<1)return null;
 const p=BigInt(price),c=BigInt(cost),d=BigInt(discounted),v=BigInt(volume),before=(p-c)*v,after=(d-c)*v;
 const breakEven=d>c&&before>0n?(before+d-c-1n)/(d-c):null;
 return {before:before.toString(),after:after.toString(),difference:(after-before).toString(),discountCost:((p-d)*v).toString(),breakEven:breakEven?.toString()??null};
}
