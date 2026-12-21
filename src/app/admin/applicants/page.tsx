import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { getUiLocale } from "@/lib/ui-i18n";
import { hasPermission } from "@/lib/rbac";
import { listApplicants } from "@/lib/queries";
import { flashFrom } from "@/lib/action-helpers";
import { formatDate, personName } from "@/lib/format";
import { FilterBar, Pagination } from "@/components/app-widgets";
import { EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";
import { NavigableTableRow } from "@/components/navigable-table-row";

export const dynamic = "force-dynamic";

export default async function AdminApplicantsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await pageUser();
  const uiLocale = await getUiLocale();
  const t = {
    fr: { title: "Voyageurs", denied: "Accès restreint", search: "Rechercher", hint: "Nom ou numéro de passeport", empty: "Aucun voyageur trouvé", reset: "Voir tous les voyageurs", name: "Voyageur", identity: "Nationalité et naissance", passport: "Passeport", reveal: "Afficher le numéro", expiry: "Expiration", case: "Dossier et agence", info: "Retrouvez le dossier d’un voyageur par nom ou numéro de passeport." },
    en: { title: "Travellers", denied: "Access restricted", search: "Search", hint: "Name or passport number", empty: "No matching travellers", reset: "Show all travellers", name: "Traveller", identity: "Nationality and birth date", passport: "Passport", reveal: "Show number", expiry: "Expires", case: "Case and agency", info: "Find a traveller’s case by name or passport number." },
    ar: { title: "المسافرون", denied: "الوصول مقيّد", search: "بحث", hint: "الاسم أو رقم جواز السفر", empty: "لم يتم العثور على مسافرين", reset: "عرض كل المسافرين", name: "المسافر", identity: "الجنسية وتاريخ الميلاد", passport: "جواز السفر", reveal: "إظهار الرقم", expiry: "الانتهاء", case: "الطلب والوكالة", info: "ابحث عن طلب المسافر بالاسم أو رقم جواز السفر." },
  }[uiLocale];
  if (!hasPermission(user, "applicants.view.all")) {
    return <><PageHeader title={t.title} /><EmptyState title={t.denied} /></>;
  }
  const flash = flashFrom(sp);
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const n = Number(sp.page);
  const page = Number.isSafeInteger(n) && n >= 1 && n <= 10000 ? n : 1;
  const result = await listApplicants({ q, page });

  return (
    <>
      <PageHeader title={t.title} subtitle={t.info} />
      <Flash {...flash} />
      <FilterBar
        locale={uiLocale}
        action="/admin/applicants"
        fields={[
          {name:"q", label:t.search, type:"text", value:q, placeholder:t.hint},
        ]}
      />
      {result.rows.length === 0 ? (
        <div className="ops-no-results">
          <EmptyState title={t.empty} />
          {(q || page > 1) ? <Link className="btn-secondary" href="/admin/applicants">{t.reset}</Link> : null}
        </div>
      ) : (
        <div className="ops-directory">
          <TableWrap>
            <thead><tr>
              {[t.name, t.identity, t.passport, t.case].map(label => <th key={label} className="th" scope="col">{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {result.rows.map(({applicant, applicationReference, applicationId, agencyName}) => (
                <NavigableTableRow key={applicant.id} href={`/admin/applications/${applicationId}`} className="tr-hover">
                  <td className="td"><Link href={`/admin/applications/${applicationId}`}><bdi>{personName(applicant)}</bdi></Link></td>
                  <td className="td">
                    <bdi>{applicant.nationality}</bdi>
                    <small><bdi>{formatDate(applicant.dateOfBirth, uiLocale)}</bdi></small>
                  </td>
                  <td className="td tabular-nums">
                    {applicant.passportNumber ? <details data-row-navigation-ignore className="ops-passport">
                      <summary><span className="sr-only">{t.reveal}</span><bdi dir="ltr">•••• {applicant.passportNumber.length > 4 ? applicant.passportNumber.slice(-4) : ""}</bdi></summary>
                      <bdi dir="ltr">{applicant.passportNumber}</bdi>
                    </details> : "—"}
                    {applicant.passportExpiryDate ? <small>{t.expiry} · <bdi>{formatDate(applicant.passportExpiryDate, uiLocale)}</bdi></small> : null}
                  </td>
                  <td className="td">
                    <Link href={`/admin/applications/${applicationId}`}><bdi>{applicationReference}</bdi></Link>
                    <small><bdi>{agencyName}</bdi></small>
                  </td>
                </NavigableTableRow>
              ))}
            </tbody>
          </TableWrap>
          <Pagination locale={uiLocale} page={result.page} pageCount={result.pageCount} total={result.total} basePath="/admin/applicants" query={{ q }} />
        </div>
      )}
    </>
  );
}
