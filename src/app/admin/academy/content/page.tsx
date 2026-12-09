import {adminPageUser} from "@/lib/page-auth";
import {hasPermission} from "@/lib/rbac";
import {notFound} from "next/navigation";
import {getUiLocale} from "@/lib/ui-i18n";
import {PageHeader} from "@/components/ui";
import Link from "next/link";
import {academyContentStudio} from "@/lib/academy-lms";
import {builtinAssessmentBank} from "@/lib/academy-assessment-bank";
import {ContentEditor} from "./editor";
import "../studio.css";
export const dynamic="force-dynamic";
export default async function AcademyContentPage(){const user=await adminPageUser();if(user.role!=="SUPER_ADMIN"||user.agencyId||!hasPermission(user,"config.manage"))notFound();const locale=await getUiLocale(),data=await academyContentStudio(user).catch(()=>null);const c={fr:{title:"Contenus pédagogiques",subtitle:"Modules complémentaires et banque de questions.",back:"Retour au Studio"},en:{title:"Learning content",subtitle:"Supplementary modules and question bank.",back:"Back to Studio"},ar:{title:"المحتوى التعليمي",subtitle:"الوحدات الإضافية وبنك الأسئلة.",back:"العودة إلى الاستوديو"}}[locale];return <section className="academy-studio" dir={locale==="ar"?"rtl":"ltr"}><PageHeader title={c.title} subtitle={c.subtitle}/><Link className="btn-secondary mb-4" href="/admin/academy">{c.back}</Link><ContentEditor key={data?.revisions.map(r=>r.id).join(":")??"local"} locale={locale} initial={data?.revisions??[]} initialBank={data?.bank??builtinAssessmentBank} bankVersion={data?.bankVersion??1} enabled={!!data}/></section>}
