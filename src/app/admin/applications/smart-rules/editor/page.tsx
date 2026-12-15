import Link from "next/link";
import {notFound} from "next/navigation";
import {adminPageUser} from "@/lib/page-auth";
import {getUiLocale} from "@/lib/ui-i18n";
import {activeVisaOptions} from "@/lib/queries";
import {listRequirementsForVisaType} from "@/lib/requests";
import {qualificationProduct,qualificationCatalogue} from "@/lib/smart-rule-preview-catalogue";
import {NEW_CHINA_MINOR_DOCUMENT_CODES} from "@/lib/china-minor-policy";
import {PageHeader} from "@/components/ui";
import {RuleEditor} from "./rule-editor";
import type {RuleRequirement} from "@/lib/application-rules";
export const dynamic="force-dynamic";
export default async function RuleEditorPage(){
 if(process.env.VERCEL_ENV!=="preview")notFound();
 const user=await adminPageUser();if(user.role!=="SUPER_ADMIN"||user.mfaPending)notFound();
 const locale=await getUiLocale(),visa=qualificationProduct(await activeVisaOptions());
 if(!visa)notFound();
 const actual=await listRequirementsForVisaType(visa.id);const catalogue=qualificationCatalogue(visa,locale,actual);if(!catalogue)notFound();
 const base:RuleRequirement[]=catalogue.map(r=>({code:r.code,required:r.required,owner:"traveller",section:"primary"}));
 const allowed=[...base.map(r=>r.code),...NEW_CHINA_MINOR_DOCUMENT_CODES,"DOC-FINANCIAL-SPONSORSHIP","DOC-FAMILY-RECORD","DOC-BIRTH-CERTIFICATE","DOC-SCHOOL-CERTIFICATE"];
 const t={fr:{title:"Éditeur de règles · Qualification",back:"Retour"},en:{title:"Rule editor · Qualification",back:"Back"},ar:{title:"محرر القواعد · اختبار",back:"عودة"}}[locale];
 return <><PageHeader title={t.title} actions={<Link href="/admin/applications" className="btn-secondary">{t.back}</Link>}/><RuleEditor locale={locale} base={base} allowedCodes={allowed}/></>
}
