import { portalFeatureOpen } from "@/lib/portal-feature-access";
import { FeatureComingSoon } from "@/components/feature-coming-soon";
import {portalPageUser} from "@/lib/page-auth";
import {hasPermission} from "@/lib/rbac";
import {getUiLocale} from "@/lib/ui-i18n";
import {loadAcademyCatalogue} from "./catalogue";
import {isModuleId} from "./curriculum";
import {learningFor,teamSummary,assessmentHistory,academySupplements,academyResources,learnerProfile} from "@/lib/academy-lms";
import {academyEnabled} from "./lms-model";
import {academyOperationalSignals} from "@/lib/academy-operational-signals";
import {algeriaDay} from "./learning-v5";
import {parseAcademyView} from "./experience-model";
import {AcademyWorkspace} from "./workspace";
export const dynamic="force-dynamic";
export default async function AcademyPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const u=await portalPageUser(),locale=await getUiLocale();
 if(!await portalFeatureOpen("academy"))return <FeatureComingSoon feature="academy" locale={locale}/>;
 const [catalogue,params,lms,team,history,signals,supplements,resources,profile]=await Promise.all([loadAcademyCatalogue(locale),searchParams,learningFor(u).catch(()=>null),u.role==="AGENCY_ADMIN"?teamSummary(u).catch(()=>null):Promise.resolve(null),assessmentHistory(u).catch(()=>[]),academyOperationalSignals(u),academySupplements(u,locale).catch(()=>null),academyResources(u,locale).catch(()=>null),learnerProfile(u).catch(()=>null)]);
 return <AcademyWorkspace profile={profile} resources={resources} supplements={supplements} day={algeriaDay(new Date())} explicitView={typeof params.view==="string"} signals={signals} initialView={parseAcademyView(params.view)} history={history} lmsUnavailable={academyEnabled(process.env)&&!lms} lms={lms} team={team} catalogue={catalogue} initialModule={isModuleId(params.module)?params.module:null} key={u.id+":"+u.agencyId+":"+parseAcademyView(params.view)+":"+String(isModuleId(params.module)?params.module:"home")+":"+JSON.stringify(lms?.versions??null)} locale={locale} scope={u.id+":"+u.agencyId} canCreate={hasPermission(u,"applications.create")} canWallet={hasPermission(u,"wallet.view.own")}/>;
}
