import Link from "next/link";
import { portalPageUser } from "@/lib/page-auth";
import { requireAgencyUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { listApplicants } from "@/lib/queries";
import { flashFrom } from "@/lib/action-helpers";
import { personName } from "@/lib/format";
import { Flash } from "@/components/ui";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { nationalityLabel } from "@/lib/nationalities";
import { maskPassport } from "@/lib/traveller-hub-policy";
import { algeriaToday } from "@/lib/travel-deadline";
import { formatCivilDate } from "../civil-calendar";
import { PrivateDirectory, type DirectoryFilter } from "./private-directory";

const directoryTitle = {fr:"Voyageurs", en:"Travellers", ar:"المسافرون"} as const;
const searchHint = {fr:"Nom ou numéro de passeport", en:"Name or passport number", ar:"الاسم أو رقم جواز السفر"} as const;

async function directory(agencyId: string, {q, page}: DirectoryFilter) {
  const locale = await getUiLocale();
  const ct = contentT(locale);
  const result = await listApplicants({
    agencyId, q: typeof q==="string" ? q.trim().slice(0,160) : "",
    page: Number.isSafeInteger(page) ? Math.max(1,Math.min(999999,page)) : 1,
  });
  const title = directoryTitle[locale];
  const labels = [ct("Name"),ct("Passport"),ct("Nationality"),ct("Application"),ct("Added")];
  const content = !result.rows.length ? <p className="people-empty">{ct("No applicants found")}</p> :
    <table className="people-table" aria-label={title}>
      <thead><tr>{labels.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{result.rows.map(({applicant,applicationId,applicationReference})=>{
        const href = "/portal/applications/"+applicationId;
        return <tr key={applicant.id}>
          <td><Link href={href}><bdi>{personName(applicant)}</bdi></Link></td>
          <td><span className="mobile-label">{labels[1]}</span><bdi dir="ltr">{maskPassport(applicant.passportNumber)}</bdi>
            {applicant.passportExpiryDate && <small>{ct("Passport expiry")} · <bdi>{formatCivilDate(applicant.passportExpiryDate,locale)}</bdi></small>}</td>
          <td><span className="mobile-label">{labels[2]}</span><bdi>{nationalityLabel(applicant.nationality,locale)}</bdi></td>
          <td><Link href={href}><bdi>{applicationReference}</bdi><span aria-hidden="true">{locale==="ar"?"←":"→"}</span></Link></td>
          <td><span className="mobile-label">{labels[4]} · </span><bdi>{formatCivilDate(algeriaToday(applicant.createdAt),locale,true)}</bdi></td>
        </tr>;
      })}</tbody>
    </table>;
  return {content,page:result.page,pageCount:result.pageCount,total:result.total};
}

async function searchApplicants(filter: DirectoryFilter) {
  "use server";
  const actor = await requireAgencyUser();
  requirePermission(actor,"applicants.view.all");
  return directory(actor.agencyId, filter);
}

export default async function PortalApplicantsPage({searchParams}: {
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const raw = await searchParams;
  const sp: Record<string,string|undefined> = {};
  for (const [key,val] of Object.entries(raw)) if(typeof val==="string") sp[key]=val;
  const user = await portalPageUser();
  requirePermission(user,"applicants.view.all");
  const locale = await getUiLocale();
  const filter = {q:sp.q?.slice(0,160) ?? "",status:"",page:Number(sp.page)||1};
  const initial = await directory(user.agencyId,filter);
  return <>
    <Flash {...flashFrom(sp)}/>
    <PrivateDirectory initial={initial} filter={filter} title={directoryTitle[locale]} locale={locale}
      hint={searchHint[locale]} searchAction={searchApplicants}/>
  </>;
}
