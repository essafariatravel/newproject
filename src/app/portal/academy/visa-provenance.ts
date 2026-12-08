export type VisaEvidence={state:"reviewed"|"stale"|"unverified"|"not-yet-effective"|"expired";date:string|null;source:string|null;nationalities:string[]};
function date(x:unknown):string|null{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x)return null;return x}
export function visaEvidence(raw:unknown,today:string):VisaEvidence{const e=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};let source:string|null=null;
 if(typeof e.officialSource==="string"&&e.officialSource.length<=2048)try{const u=new URL(e.officialSource);if(u.protocol==="https:"&&!u.username&&!u.password)source=u.href}catch{}
 const verified=date(e.verificationDate),from=date(e.effectiveFrom),to=date(e.effectiveTo),nationalities=Array.isArray(e.nationalityApplicability)?[...new Set(e.nationalityApplicability.filter((v):v is string=>typeof v==="string"&&/^[A-Z]{3}$/.test(v)))].slice(0,250):[];
 const invalidBounds=(e.effectiveFrom!=null&&e.effectiveFrom!==""&&!from)||(e.effectiveTo!=null&&e.effectiveTo!==""&&!to);
 const valid=!!verified&&verified<=today&&!!source&&!!date(today)&&!invalidBounds&&!(from&&to&&from>to);
 const state:VisaEvidence["state"]=!valid||e.state!=="ACTIVE"&&e.state!=="STALE"?"unverified":from&&from>today?"not-yet-effective":to&&to<today?"expired":e.state==="STALE"?"stale":"reviewed";
 return {state,date:verified,source:valid?source:null,nationalities:state==="reviewed"?nationalities:[]}
}
