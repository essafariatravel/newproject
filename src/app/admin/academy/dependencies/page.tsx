import Link from "next/link";
import {notFound} from "next/navigation";
import {adminPageUser} from "@/lib/page-auth";
import {getUiLocale} from "@/lib/ui-i18n";
import {hasPermission} from "@/lib/rbac";
import {PageHeader} from "@/components/ui";
import {academyDependencies,studioFor} from "@/lib/academy-lms";
import {loadAcademyCatalogue} from "@/app/portal/academy/catalogue";
import {moduleIds,lessons,type ModuleId} from "@/app/portal/academy/curriculum";
import {DependencyEditor} from "./editor";
import "../studio.css";
export const dynamic="force-dynamic";
export default async function Dependencies(){const user=await adminPageUser();if(user.role!=="SUPER_ADMIN"||user.agencyId||!hasPermission(user,"config.manage"))notFound();const locale=await getUiLocale(),[data,studio,catalogue]=await Promise.all([academyDependencies(user).catch(()=>null),studioFor(user).catch(()=>null),loadAcademyCatalogue(locale)]);const c=({fr:{title:"Dépendances visa et formation",back:"Retour au Studio"},en:{title:"Visa and learning dependencies",back:"Back to Studio"},ar:{title:"تبعيات التأشيرات والتكوين",back:"العودة إلى الاستوديو"}})[locale];const bank=(studio?.curriculum??lessons)[locale];const titles=Object.fromEntries(moduleIds.map(id=>[id,bank[id].title])) as Record<ModuleId,string>;const options=(catalogue??[]).flatMap(country=>country.programs.filter(p=>p.version!==undefined).map(p=>({id:p.id,name:country.name+" — "+p.name,version:p.version!})));return <section className="academy-studio" dir={locale==="ar"?"rtl":"ltr"}><PageHeader title={c.title}/><Link className="btn-secondary mb-4" href="/admin/academy">{c.back}</Link><DependencyEditor locale={locale} titles={titles} versions={data?.versions??null} items={data?.items??[]} options={options} enabled={!!data&&catalogue!==null}/></section>}
