import Link from "next/link";
import {notFound} from "next/navigation";
import {portalPageUser} from "@/lib/page-auth";
import {getUiLocale,localizedDocTypeName} from "@/lib/ui-i18n";
import {activeVisaOptions} from "@/lib/queries";
import {listRequirementsForVisaType} from "@/lib/requests";
import {algeriaToday} from "@/lib/travel-deadline";
import {qualificationProduct,qualificationCatalogue} from "@/lib/smart-rule-preview-catalogue";
import {formatAmount,formatProcessingDays} from "@/lib/format";
import {smartDraftsEnabled} from "@/lib/smart-rule-draft-policy";
import {RulesPreview} from "./rules-preview";
import "./rules-preview.css";
export const dynamic="force-dynamic";
export default async function RulesPreviewPage(){
 if(process.env.VERCEL_ENV!=="preview")notFound();
 await portalPageUser();
 const locale=await getUiLocale();
 const visa=qualificationProduct(await activeVisaOptions());
 if(!visa)notFound();
 const actual=(await listRequirementsForVisaType(visa.id)).map(r=>({code:r.code,documentTypeId:r.documentTypeId,required:r.required,notes:r.notes,name:(locale==="fr"?r.nameFr:locale==="ar"?r.nameAr:null)?.trim()||localizedDocTypeName(r.code,r.name,locale)}));
 const base=qualificationCatalogue(visa,locale,actual);if(!base)notFound();
 const t={fr:{back:"Retour à la nouvelle demande",title:"Chine · Première demande",subtitle:"Qualification des règles documentaires"},en:{back:"Back to new application",title:"China · First application",subtitle:"Document rules qualification"},ar:{back:"العودة إلى الطلب الجديد",title:"الصين · الطلب الأول",subtitle:"اختبار قواعد الوثائق"}}[locale];
 return <section className="rules-preview" dir={locale==="ar"?"rtl":"ltr"}><header className="rules-preview-header"><Link className="btn-secondary" href="/portal/applications/new">{t.back}</Link><h1>{t.title}</h1><p>{t.subtitle} · {formatAmount(visa.fee,"DZD",locale)} · {formatProcessingDays(visa.minDays,visa.maxDays,locale)}</p></header><div className="rules-members">{smartDraftsEnabled()?<Link className="btn-secondary" href="/portal/applications/smart-drafts">{({fr:"Brouillons persistants (test)",en:"Persistent drafts (test)",ar:"المسودات المحفوظة (اختبار)"})[locale]}</Link>:null}</div><RulesPreview locale={locale} catalogue={base} createdOn={algeriaToday()}/></section>;
}
