import { redirect } from "next/navigation";
import { AcademyHelp } from "@/components/academy-help";
import { Flash } from "@/components/ui";
import { portalPageUser } from "@/lib/page-auth";
import { listStatuses } from "@/lib/applications";
import { flashFrom } from "@/lib/action-helpers";
import { localizedStatusName,getUiLocale } from "@/lib/ui-i18n";
import { hasPermission } from "@/lib/rbac";
import { readAgencyPrefs } from "@/lib/agency-preferences";
import { registerCountries,registerData,type Criteria } from "./register-data";
import { Register } from "./register";
import "./cases.css";
import "./register.css";

export const dynamic="force-dynamic";

export default async function PortalApplicationsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const raw=await searchParams;
  const [user,locale]=await Promise.all([portalPageUser(),getUiLocale(raw)]);
  const sp:Criteria={};
  for(const key of ["status","from","to","per","country","sort","missing","focus","queue","documents","work","page","q","ok","error"]){
    const value=raw[key];if(typeof value==="string")sp[key]=value.slice(0,160);
  }
  const prefs=await readAgencyPrefs(user.id);
  sp.sort ||= prefs.sort;
  const [initial,statuses,countries]=await Promise.all([registerData(user,locale,sp),listStatuses(true),registerCountries(user,locale)]);
  const selectedId=typeof raw.select==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(raw.select)?raw.select.toLowerCase():"";
  if(selectedId&&!initial.rows.some(r=>r.id===selectedId))redirect("/portal/applications/"+selectedId+"?tab=documents");
  return <>
    <Flash {...flashFrom(sp)}/>
    <Register key={initial.context+locale+selectedId} locale={locale} initial={initial}
      scope={user.id} preset={prefs.density} term={sp.q??""} selectedId={selectedId}
      canUpload={hasPermission(user,"documents.upload.own")} canCreate={hasPermission(user,"applications.create")}
      countries={countries} statuses={statuses.filter((s) => !["DRAFT", "CANCELLED"].includes(s.code)).map(s=>({value:s.code,label:localizedStatusName(s.code,s.name,locale)}))}
      help={<AcademyHelp locale={locale} module="tracking"/>}/>
  </>;
}
