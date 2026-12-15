import Link from "next/link";
import {notFound} from "next/navigation";
import {portalPageUser} from "@/lib/page-auth";
import {activeVisaOptions} from "@/lib/queries";
import {getUiLocale} from "@/lib/ui-i18n";
import {smartAgencyAllowed,smartDraftsEnabled} from "@/lib/smart-rule-draft-policy";
import {CHINA_FIRST_VISA_CODE} from "@/lib/china-minor-policy";
import {PersistentRuleDrafts} from "./persistent-rule-drafts";
import "../rules-preview/rules-preview.css";
export const dynamic="force-dynamic";
export default async function SmartDraftsPage(){
 if(!smartDraftsEnabled())notFound();
 const actor=await portalPageUser();if(!smartAgencyAllowed(actor))notFound();
 const locale=await getUiLocale();
 const visa=(await activeVisaOptions()).find(v=>v.code===CHINA_FIRST_VISA_CODE);
 if(!visa)notFound();
 const t={fr:{title:"Brouillons Chine",back:"Retour"},en:{title:"China drafts",back:"Back"},ar:{title:"مسودات الصين",back:"عودة"}}[locale];
 return <section className="rules-preview" dir={locale==="ar"?"rtl":"ltr"}><header className="rules-preview-header"><Link className="btn-secondary" href="/portal/applications/new">{t.back}</Link><h1>{t.title}</h1></header><PersistentRuleDrafts locale={locale} visaTypeId={visa.id} preview={process.env.VERCEL_ENV==="preview"}/></section>
}
