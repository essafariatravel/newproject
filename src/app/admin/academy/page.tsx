import {adminPageUser} from "@/lib/page-auth";
import {hasPermission} from "@/lib/rbac";
import {notFound} from "next/navigation";
import {getUiLocale} from "@/lib/ui-i18n";
import {PageHeader} from "@/components/ui";
import {moduleIds,lessons} from "@/app/portal/academy/curriculum";
import {StudioReview} from "./studio-review";
export const dynamic="force-dynamic";
export default async function AcademyStudio(){const user=await adminPageUser();if(user.agencyId||user.role!=="SUPER_ADMIN"||!hasPermission(user,"config.manage"))notFound();const locale=await getUiLocale();const copy={fr:"Inventaire pédagogique et préparation de brouillons hors publication.",en:"Learning inventory and draft preparation without publication.",ar:"جرد المحتوى التعليمي وإعداد المسودات دون نشر."}[locale];return <div dir={locale==="ar"?"rtl":"ltr"}><PageHeader title="Academy Studio" subtitle={copy}/><StudioReview locale={locale} curriculum={lessons} ids={moduleIds}/></div>}
