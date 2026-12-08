import {portalPageUser} from "@/lib/page-auth";
import {hasPermission} from "@/lib/rbac";
import {getUiLocale} from "@/lib/ui-i18n";
import {loadAcademyCatalogue} from "./catalogue";
import {isModuleId} from "./curriculum";
import {learningFor,teamSummary} from "@/lib/academy-lms";
import {AcademyWorkspace} from "./workspace";
export const dynamic="force-dynamic";
export default async function AcademyPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const u=await portalPageUser(),locale=await getUiLocale();
 const [catalogue,params,lms,team]=await Promise.all([loadAcademyCatalogue(locale),searchParams,learningFor(u).catch(()=>null),u.role==="AGENCY_ADMIN"?teamSummary(u).catch(()=>null):Promise.resolve(null)]);
 return <AcademyWorkspace lms={lms} team={team} catalogue={catalogue} initialModule={isModuleId(params.module)?params.module:null} key={u.id+":"+String(isModuleId(params.module)?params.module:"home")} locale={locale} scope={u.id} canCreate={hasPermission(u,"applications.create")} canWallet={hasPermission(u,"wallet.view.own")}/>;
}
