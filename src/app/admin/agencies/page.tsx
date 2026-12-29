import { journeyOwner, journeyRoute } from "@/lib/agency-journey-profile";
import { journeyCopy } from "@/lib/agency-journey-copy";
import { directorySuffix } from "./directory";
import "../billing/operations.css";
import { pageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { listAgencies } from "@/lib/queries";
import { flashFrom } from "@/lib/action-helpers";
import { formatAmount } from "@/lib/format";
import { getUiLocale } from "@/lib/ui-i18n";
import { createAgencyWithAdminAction } from "@/app/actions/admin";
import { PasswordField, SubmitButton } from "@/components/forms";
import { ActiveBadge, EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";
import BrandMark from "@/components/brand-mark";
import { agencyLogoUrl } from "@/lib/branding";
import { contentT } from "@/lib/i18n-content";
import { agencyPrimaryLabel } from "@/lib/agency-display";
import { AgencyListIdentity } from "@/components/agency-list-identity";
import { NavigableTableRow } from "@/components/navigable-table-row";
import Link from "next/link";
import { agencyClosureCopy } from "@/lib/agency-closure-copy";

export const dynamic = "force-dynamic";

export default async function AdminAgenciesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await pageUser();
  const uiLocale = await getUiLocale(sp);
  const ct = contentT(uiLocale);
  if (!hasPermission(user, "agencies.view")) {
    return (
      <>
        <PageHeader title={ct("Agencies")} />
        <div className="card"><EmptyState title={ct("Not authorized")} /></div>
      </>
    );
  }
  const flash = flashFrom(sp);
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const closed = sp.closed === "1";
  const closureT = agencyClosureCopy(uiLocale);
  const rows = await listAgencies(q, closed);

  const suffix = directorySuffix("agencies", sp);
  const labels = {
    fr: { empty: "Aucune agence pour cette recherche", archives: "Aucune agence clôturée", add: "Créer une agence", count: "Agences affichées" },
    en: { empty: "No agencies match this search", archives: "No closed agencies", add: "Create agency", count: "Agencies shown" },
    ar: { empty: "لا توجد وكالة مطابقة للبحث", archives: "لا توجد وكالات مغلقة", add: "إنشاء وكالة", count: "الوكالات المعروضة" },
  }[uiLocale];
  return (
    <div className="ops-records" dir={uiLocale === "ar" ? "rtl" : "ltr"}>
      <PageHeader title={ct("Agencies")} actions={user.role === "SUPER_ADMIN" ? <a className="btn-secondary" href="#agency-creation">{labels.add}</a> : undefined} />
      <Flash {...flash} />
      <nav className="ops-index" aria-label={ct("Agencies")}>
        <Link href={"/admin/agencies" + directorySuffix("agencies", { q })} aria-current={!closed ? "page" : undefined}>{closureT("current")}</Link>
        <Link href={"/admin/agencies" + directorySuffix("agencies", { q, closed:"1" })} aria-current={closed ? "page" : undefined}>{closureT("archives")}</Link>
        {journeyOwner(user) && <Link prefetch={false} href={journeyRoute + "?lang=" + uiLocale}>{journeyCopy[uiLocale].queue}</Link>}
        <span>{labels.count} <bdi>{rows.length}</bdi></span>
      </nav>
      <form method="get" action="/admin/agencies" className="filter-bar flex flex-wrap items-end gap-3">
        {closed && <input type="hidden" name="closed" value="1" />}
        <div className="min-w-0 flex-1">
          <label htmlFor="agency-query" className="label">{ct("Search")}</label>
          <input type="search" id="agency-query" name="q" defaultValue={q} key={q} className="input" placeholder={ct("Name or email…")} />
        </div>
        <button className="btn-primary" type="submit">{ct("Search")}</button>
        {q && <Link href={closed ? "/admin/agencies?closed=1" : "/admin/agencies"} className="filter-reset">{ct("Reset")}</Link>}
      </form>

      {rows.length === 0 ? (
        <div className="card">
          <EmptyState title={q ? labels.empty : closed ? labels.archives : ct("No agencies yet")} />
        </div>
      ) : (
        <TableWrap>
          <thead className="border-b border-slate-100 bg-ivory-50/60">
            <tr>
              <th className="th">{ct("Agency")}</th>
              <th className="th">{ct("Country")}</th>
              <th className="th">{ct("Status")}</th>
              <th className="th">{ct("Users")}</th>
              <th className="th">{ct("Applications")}</th>
              <th className="th text-end">{ct("Wallet (DZD)")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ agency, userCount, applicationCount }) => {
              const cells = <>
                <td className="td">
                  <div className="flex items-center gap-2">
                    <BrandMark className="h-8 w-8 shrink-0" src={agencyLogoUrl(agency)} alt={agencyPrimaryLabel(agency)} />
                    <AgencyListIdentity
                      id={agency.id}
                      listSuffix={suffix}
                      legalName={agency.legalName}
                      tradingName={agency.tradingName}
                      email={agency.email}
                    />
                  </div>
                </td>
                <td className="td">{agency.country ?? "—"}</td>
                <td className="td">{closed ? closureT("closedLabel") : <ActiveBadge locale={uiLocale} active={agency.status === "ACTIVE"} />}</td>
                <td className="td tabular-nums">{userCount}{userCount === 0 ? <p className="mt-1 text-sm text-slate-600">{ct("No user configured")}</p> : null}</td>
                <td className="td tabular-nums">{applicationCount}</td>
                <td className="td whitespace-nowrap font-semibold tabular-nums text-end"><bdi dir="ltr">{formatAmount(agency.balance, "DZD", uiLocale)}</bdi></td>
              </>;
              return suffix
                ? <NavigableTableRow key={agency.id} href={`/admin/agencies/${agency.id}${suffix}`} className="tr-hover">{cells}</NavigableTableRow>
                : <NavigableTableRow key={agency.id} href={`/admin/agencies/${agency.id}`} className="tr-hover">{cells}</NavigableTableRow>;
            })}
          </tbody>
        </TableWrap>
      )}

      {user.role === "SUPER_ADMIN" ? (
        <section className="ops-section" id="agency-creation" tabIndex={-1}>
          <h2 className="mb-1 font-serif text-lg text-navy-900">{ct("Onboard agency + first administrator")}</h2>
          <p className="mb-4 text-xs text-slate-500">{ct("One step: agency + AGENCY_ADMIN with temporary password (forced change at first login). DZD wallet.")}</p>
          <form action={createAgencyWithAdminAction} className="card grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
            <div><label className="label" htmlFor="agency-onboard-legal-name">{ct("Legal name")} *</label><input id="agency-onboard-legal-name" name="legalName" required className="input" /></div>
            <div><label className="label" htmlFor="agency-onboard-trading-name">{ct("Trading name")}</label><input id="agency-onboard-trading-name" name="tradingName" className="input" /></div>
            <div><label className="label" htmlFor="agency-onboard-email">{ct("Agency email")} *</label><input id="agency-onboard-email" name="email" type="email" required className="input" /></div>
            <div><label className="label" htmlFor="agency-onboard-phone">{ct("Phone")}</label><input id="agency-onboard-phone" name="phone" className="input" /></div>
            <div><label className="label" htmlFor="agency-onboard-city">{ct("City")}</label><input id="agency-onboard-city" name="city" className="input" /></div>
            <div><label className="label" htmlFor="agency-onboard-country">{ct("Country")}</label><input id="agency-onboard-country" name="country" className="input" /></div>
            <input type="hidden" name="currency" value="DZD" />
            <div><label className="label" htmlFor="agency-onboard-tax-id">{ct("Billing tax ID")}</label><input id="agency-onboard-tax-id" name="billingTaxId" className="input" /></div>
            <div className="sm:col-span-2 lg:col-span-3 mt-2 border-t border-ivory-200 pt-4"><p className="mb-4 text-base font-semibold text-navy-800">{ct("First administrator")}</p></div>
            <div><label className="label" htmlFor="agency-onboard-admin-name">{ct("Administrator name")} *</label><input id="agency-onboard-admin-name" name="adminName" required className="input" /></div>
            <div><label className="label" htmlFor="agency-onboard-admin-email">{ct("Email")} *</label><input id="agency-onboard-admin-email" name="adminEmail" type="email" required maxLength={254} className="input" dir="ltr" /></div>
                        <PasswordField
              id="a-admin-password"
              name="adminPassword"
              label={ct("Temporary password")}
              required
              hint={ct("At least 10 characters. The agency administrator must change it at first sign-in.")}
              showLabel={ct("Show")}
              hideLabel={ct("Hide")}
            />
            <div className="flex items-end lg:col-span-3"><SubmitButton className="btn-primary" pendingLabel={ct("Onboarding…")}>{ct("Onboard agency + administrator")}</SubmitButton></div>
          </form>
        </section>
      ) : null}
    </div>
  );
}
