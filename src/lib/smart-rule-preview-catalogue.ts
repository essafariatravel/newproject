import {CHINA_FIRST_VISA_CODE} from "./china-minor-policy";
import type {CatalogueRequirement} from "./application-rule-draft";
type Locale="fr"|"en"|"ar";
type Product={code:string;countryIso2:string|null;fee:string;minDays:number;maxDays:number};
type Env=Record<string,string|undefined>;
/** Only for isolated, non-persisted qualification. Never map CLV in the submission API. */
export function previewChinaQualification(product:Product,env:Env=process.env){
 if(env.VERCEL_ENV!=="preview"||env.DATABASE_SCHEMA!=="visa_os_preview"||env.SMART_RULES_SUBMISSION_ENABLED==="true"||product.countryIso2!=="CN")return false;
 return product.code===CHINA_FIRST_VISA_CODE||(product.code==="CLV"&&Number(product.fee)===11000&&product.minDays===3&&product.maxDays===5);
}
const rows=[
 ["COD-PASS","Passeport","Passport","جواز السفر"],
 ["DOC-ID-PHOTO","Photo d’identité","Passport photo","صورة الهوية"],
 ["DOC-CRIMINAL-RECORD","Casier judiciaire","Criminal record","صحيفة السوابق القضائية"],
 ["DOC-EMPLOYMENT-OR-BUSINESS","Attestation de travail ou registre du commerce","Employment certificate or business registration","شهادة العمل أو السجل التجاري"],
 ["DOC-REL","Relevé bancaire","Bank statement","كشف الحساب البنكي"]
] as const;
/** Synthetic identifiers deliberately cannot be used as production document UUIDs. */
export function chinaQualificationFixture(locale:Locale):CatalogueRequirement[]{
 const i=locale==="fr"?1:locale==="en"?2:3;
 return rows.map(r=>({code:r[0],name:r[i],documentTypeId:"qualification:"+r[0],required:true,notes:null}));
}
export function qualificationCatalogue(product:Product,locale:Locale,actual:CatalogueRequirement[],env:Env=process.env){
 if(!previewChinaQualification(product,env))return undefined;
 return product.code==="CLV"?chinaQualificationFixture(locale):actual;
}
export function qualificationProduct<T extends Product>(products:T[],env:Env=process.env){
 return products.find(p=>p.code===CHINA_FIRST_VISA_CODE&&previewChinaQualification(p,env))??products.find(p=>previewChinaQualification(p,env));
}
