import type {Locale} from "./curriculum";
export type ResourceKind="guide"|"video"|"document";
export type ResourceTranslation={title:string;summary:string;body:string};
export type ResourceBundle=Record<Locale,ResourceTranslation>&{kind:ResourceKind;url:string|null;reviewedOn:string|null};
export type ResourceEntry={key:string;version:number;content:ResourceTranslation;kind:ResourceKind;url:string|null;reviewedOn:string|null;availableAt:string};
export function safeResourceUrl(x:unknown):string|null{
 if(typeof x!=="string"||x.length>2048||!/^https:\/\//i.test(x)||/[\s\\\u0000-\u001f]/.test(x))return null;
 try{const u=new URL(x);if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||!/[a-z]/i.test(u.hostname.split(".").at(-1)??"")||/\.(local|internal|localhost|test|invalid|onion)$/i.test(u.hostname)||u.hostname.endsWith(".")||u.search||u.hash)return null;return u.href}catch{return null}
}
export function dateOnly(x:unknown):x is string{return typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x}
function plain(x:unknown,n:number):x is string{return typeof x==="string"&&x.trim().length>0&&x.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x)}
export function cleanResource(x:unknown):ResourceBundle|null{if(!x||typeof x!=="object"||Array.isArray(x))return null;const r=x as Record<string,unknown>;if(r.kind!=="guide"&&r.kind!=="video"&&r.kind!=="document")return null;const url=r.url===null||r.url===""?null:safeResourceUrl(r.url);if(r.url!==null&&r.url!==""&&!url||r.kind!=="guide"&&!url||r.reviewedOn!==null&&!dateOnly(r.reviewedOn))return null;const out={} as Record<Locale,ResourceTranslation>;for(const l of ["fr","en","ar"] as const){const t=r[l] as Record<string,unknown>|undefined;if(!t||!plain(t.title,150)||!plain(t.summary,500)||!plain(t.body,6000))return null;out[l]={title:t.title.trim(),summary:t.summary.trim(),body:t.body.trim()}}return {...out,kind:r.kind,url,reviewedOn:r.reviewedOn as string|null}}
export function resourceFreshness(reviewedOn:unknown,today:string):"reviewed"|"due"|"unverified"{if(!dateOnly(reviewedOn)||!dateOnly(today)||reviewedOn>today)return "unverified";return Date.parse(today)-Date.parse(reviewedOn)>=90*86400000?"due":"reviewed"}
export function ratio(n:number,d:number):number|null{return Number.isFinite(n)&&Number.isFinite(d)&&d>0&&n>=0&&n<=d?Math.round(n*1000/d)/10:null}
