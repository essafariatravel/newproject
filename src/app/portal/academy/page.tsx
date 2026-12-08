import {portalPageUser} from "@/lib/page-auth";
import {hasPermission} from "@/lib/rbac";
import {getUiLocale} from "@/lib/ui-i18n";
import {loadAcademyCatalogue} from "./catalogue";
import {isModuleId} from "./curriculum";
import {learningFor,teamSummary,assessmentHistory} from "@/lib/academy-lms";
import {academyEnabled} from "./lms-model";
import {AcademyWorkspace} from "./workspace";
export const dynamic="force-dynamic";
export default async function AcademyPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const u=await portalPageUser(),locale=await getUiLocale();
 const [catalogue,params,lms,team,history]=await Promise.all([loadAcademyCatalogue(locale),searchParams,learningFor(u).catch(()=>null),u.role==="AGENCY_ADMIN"?teamSummary(u).catch(()=>null):Promise.resolve(null),assessmentHistory(u).catch(()=>[])]);
 return <AcademyWorkspace history={history} lmsUnavailable={academyEnabled(process.env)&&!lms} lms={lms} team={team} catalogue={catalogue} initialModule={isModuleId(params.module)?params.module:null} key={u.id+":"+String(isModuleId(params.module)?params.module:"home")+":"+JSON.stringify(lms?.versions??null)} locale={locale} scope={u.id} canCreate={hasPermission(u,"applications.create")} canWallet={hasPermission(u,"wallet.view.own")}/>;
}
