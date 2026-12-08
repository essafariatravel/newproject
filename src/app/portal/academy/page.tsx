import {portalPageUser} from "@/lib/page-auth";
import {hasPermission} from "@/lib/rbac";
import {getUiLocale} from "@/lib/ui-i18n";
import {AcademyWorkspace} from "./workspace";
export const dynamic="force-dynamic";
export default async function AcademyPage(){
 const u=await portalPageUser(),locale=await getUiLocale();
 return <AcademyWorkspace key={u.id} locale={locale} scope={u.id} canCreate={hasPermission(u,"applications.create")} canWallet={hasPermission(u,"wallet.view.own")}/>;
}
