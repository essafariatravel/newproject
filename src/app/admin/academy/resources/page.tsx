import Link from "next/link";
import {notFound} from "next/navigation";
import {adminPageUser} from "@/lib/page-auth";
import {hasPermission} from "@/lib/rbac";
import {getUiLocale} from "@/lib/ui-i18n";
import {PageHeader} from "@/components/ui";
import {academyResourceStudio} from "@/lib/academy-lms";
import {ResourceEditor} from "./editor";
import "../studio.css";
export const dynamic="force-dynamic";
export default async function ResourcePage(){const u=await adminPageUser();if(u.role!=="SUPER_ADMIN"||u.agencyId||!hasPermission(u,"config.manage"))notFound();const locale=await getUiLocale(),data=await academyResourceStudio(u).catch(()=>null);const c={fr:{title:"Bibliothèque pédagogique",back:"Retour au Studio"},en:{title:"Learning library",back:"Back to Studio"},ar:{title:"المكتبة التعليمية",back:"العودة إلى الاستوديو"}}[locale];return <section className="academy-studio" dir={locale==="ar"?"rtl":"ltr"}><PageHeader title={c.title}/><Link className="btn-secondary mb-4" href="/admin/academy">{c.back}</Link><ResourceEditor key={data?"server":"local"} locale={locale} initial={data??[]} enabled={!!data}/></section>}
