import "./catalogue.css";
import { catalogueAccess, catalogueLabels, catalogueQuery, catalogueText } from "./catalogue-view";
import { CountryFlag } from "@/components/country-flag";
import { ConfigDialog } from "@/components/config-dialog";
import { ConfigTranslations } from "@/components/config-translations";
import { count, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { visaRequirements, documentTypes } from "@/db/schema";
import { configMatches, configName } from "@/lib/config-localization";
import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { NavigableTableRow } from "@/components/navigable-table-row";
import { countryName as localizedCountryName } from "@/lib/country-names";
import { hasPermission } from "@/lib/rbac";
import { listCountries, listVisaCategories, listVisaTypesWithRelations } from "@/lib/applications-exports";
import { resolvePageSize } from "@/lib/queries";
import { PageSizeSelector } from "@/components/app-widgets";
import { flashFrom } from "@/lib/action-helpers";
import { createVisaTypeAction, updateVisaTypeAction } from "@/app/actions/config";
import { formatAmount, formatVisaProcessingDays } from "@/lib/format";
import { SubmitButton } from "@/components/forms";
import { EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";

export const dynamic = "force-dynamic";


export default async function VisaTypesConfigPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const staff = await pageUser();
  const locale = await getUiLocale(sp);
  const t = catalogueLabels[locale];
  const ct = contentT(locale);
  if (!hasPermission(staff, "config.view")) {
    return <div className="card"><EmptyState title={ct("Not authorized")} /></div>;
  }
  const flash = flashFrom(sp);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = sp.status === "active" || sp.status === "inactive" || sp.status === "blocked" ? sp.status : "";
  const countryId = typeof sp.countryId === "string" ? sp.countryId : "";
  const categoryId = typeof sp.categoryId === "string" ? sp.categoryId : "";
  const documentId = typeof sp.documentId === "string" ? sp.documentId : "";
  const validDocument = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(documentId);
  const [allRows, countries, categories, requirementCounts, linkedProgrammes] = await Promise.all([
    listVisaTypesWithRelations(),
    listCountries(),
    listVisaCategories(),
    db.select({ id: visaRequirements.visaTypeId, total: count() }).from(visaRequirements).groupBy(visaRequirements.visaTypeId),
    validDocument
      ? db.select({ id: visaRequirements.visaTypeId, document: documentTypes })
          .from(visaRequirements).innerJoin(documentTypes, eq(visaRequirements.documentTypeId, documentTypes.id))
          .where(eq(visaRequirements.documentTypeId, documentId))
      : [],
  ]);
  const canManage = hasPermission(staff, "config.manage");
  const activeCountries = countries.filter((c) => c.active);
  const destinations = new Map(countries.map((c) => [c.id, c]));
  const groups = new Map(categories.map((c) => [c.id, c]));
  const linked = new Set(linkedProgrammes.map(r => r.id));
  const typeFilter = linkedProgrammes[0]?.document;
  const access = (vt: (typeof allRows)[number]["vt"]) =>
    catalogueAccess(vt, destinations.get(vt.countryId), groups.get(vt.categoryId));
  const activeCategories = categories.filter((c) => c.active);
  const categoryLabels = new Map(categories.map((c) => [c.id, configName(c, locale)]));
  const documents = new Map(requirementCounts.map((row) => [row.id, row.total]));

  const words = catalogueText(q).split(/\s+/u);
  const matches = allRows.filter(({ vt, countryName, categoryName }) => {
    if ((countryId && vt.countryId !== countryId) || (categoryId && vt.categoryId !== categoryId)
        || (documentId && !linked.has(vt.id))) return false;
    if (!q || configMatches(vt, q)) return true;
    const country = destinations.get(vt.countryId);
    const category = groups.get(vt.categoryId);
    const content = catalogueText([
      countryName, country?.iso2, country && localizedCountryName(country, locale),
      categoryName, category?.nameFr, category?.nameAr, vt.code, vt.name, vt.nameFr, vt.nameAr,
    ].filter(Boolean).join(" "));
    return words.every(word => content.includes(word));
  });
  const blocked = matches.filter(({ vt }) => vt.active && access(vt) !== "visible");
  const rows = status === "blocked" ? blocked : matches.filter(({ vt }) => !status || vt.active === (status === "active"));
  const total = rows.length;
  const per = resolvePageSize(sp.per);
  const pageCount = Math.max(1, Math.ceil(total / per));
  const page = Math.min(pageCount, Math.max(1, parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1));
  const paged = rows.slice((page - 1) * per, page * per);
  const filterQuery = { q, status, countryId, categoryId, documentId, lang: locale };
  const backQuery = catalogueQuery({ ...filterQuery, per: String(per), page: String(page) });
  const clearUrl = "/admin/config/visa-types" + catalogueQuery({per:String(per),lang:locale});
  const hasFilters = Boolean(countryId || categoryId || status);

  return (
    <section className="visa-catalogue" dir={locale === "ar" ? "rtl" : "ltr"}>
      <PageHeader title={t.heading} subtitle={t.recent} />
      <Flash {...flash} />
      <div className="vc-tools">
        <form role="search" className="vc-search" key={backQuery}>
          <input name="q" defaultValue={q} type="search" aria-label={t.search} placeholder={t.search} className="input" />
          <input type="hidden" name="per" value={per} />
          <input type="hidden" name="lang" value={locale} />
          {documentId ? <input type="hidden" name="documentId" value={documentId}/> : null}
          <button type="submit" className="btn-primary">{ct("Search")}</button>
          <details open={hasFilters} className="vc-filters">
            <summary>{t.filters}</summary>
            <div className="vc-fields">
              <label>{ct("Country")}
                <select name="countryId" defaultValue={countryId} className="input">
                  <option value="">{ct("All countries")}</option>
                  {countries.map((c) => <option key={c.id} value={c.id}>{localizedCountryName(c, locale)}</option>)}
                </select>
              </label>
              <label>{ct("Category")}
                <select name="categoryId" defaultValue={categoryId} className="input">
                  <option value="">{ct("All categories")}</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{configName(c, locale)}</option>)}
                </select>
              </label>
              <label>{ct("Status")}
                <select name="status" defaultValue={status} className="input">
                  <option value="">{ct("All statuses")}</option>
                  <option value="active">{ct("Active")}</option><option value="inactive">{ct("Inactive")}</option>
                  <option value="blocked">{t.blocked}</option>
                </select>
              </label>
            </div>
          </details>
        </form>
        <div className="vc-create">
      {canManage ? (
        <ConfigDialog title={ct("Add visa type (DZD only)")} closeLabel={ct("Close")}>

          <form action={createVisaTypeAction} className="card grid grid-cols-1 gap-4 p-6 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="new-visa-name">{ct("Name *")} · EN</label>
              <input id="new-visa-name" name="name" required minLength={1} maxLength={512} dir="auto" className="input" placeholder="Portugal Schengen Tourist Visa" />
            </div>
            <div>
              <label className="label" htmlFor="new-visa-code">{ct("Code *")}</label>
              <input id="new-visa-code" name="code" required maxLength={256} className="input" placeholder="PT-SCH-TOUR" />
            </div>
            <div>
              <label className="label" htmlFor="new-visa-country">{ct("Country *")}</label>
              <select id="new-visa-country" name="countryId" required className="input">
                {activeCountries.map((c) => (
                  <option key={c.id} value={c.id}>{localizedCountryName(c, locale)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="new-visa-category">{ct("Category *")}</label>
              <select id="new-visa-category" name="categoryId" required className="input">
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>{configName(c, locale)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="new-visa-fee">{ct("Fee (DZD) *")}</label>
              <input id="new-visa-fee" name="fee" type="number" step="0.01" min="0" required className="input" placeholder="12000.00" />
              <input type="hidden" name="currency" value="DZD" />
            </div>
            <div>
              <label className="label" htmlFor="new-visa-min-days">{ct("Processing min days *")}</label>
              <input id="new-visa-min-days" name="processingMinDays" type="number" min="0" required className="input" defaultValue={5} />
            </div>
            <div>
              <label className="label" htmlFor="new-visa-max-days">{ct("Processing max days *")}</label>
              <input id="new-visa-max-days" name="processingMaxDays" type="number" min="0" required className="input" defaultValue={15} />
            </div>
            <div className="sm:col-span-3">
              <label className="label" htmlFor="new-visa-description">{ct("Description")} · EN</label>
              <textarea id="new-visa-description" name="description" rows={2} maxLength={50000} dir="auto" className="input" />
            </div>
            <div className="sm:col-span-3">
              <SubmitButton className="btn-primary" pendingLabel={ct("Saving…")}>{ct("Add visa type")}</SubmitButton>
            </div>
            <ConfigTranslations locale={locale} />
          </form>
        </ConfigDialog>
      ) : null}
      </div>

      </div>
      <div className="vc-results">
        <strong>{t.results} · <bdi>{total}</bdi></strong>
        {typeFilter ? <bdi>{configName(typeFilter, locale)}</bdi> : null}
        {blocked.length && status !== "blocked" && status !== "inactive" ?
          <Link aria-label={t.check+" ("+blocked.length+")"} href={"/admin/config/visa-types" + catalogueQuery({...filterQuery, status:"blocked", per:String(per)})}>
            {t.blocked} · <bdi>{blocked.length}</bdi>
          </Link> : null}
        {q || hasFilters || documentId ? <Link href={clearUrl}>{ct("Clear")}</Link> : null}
      </div>
      <div className="vc-table">
      <TableWrap>
        <thead className="border-b border-slate-100 bg-ivory-50/60">
          <tr>
            <th scope="col" className="th">{ct("Country")}</th>
            <th scope="col" className="th">{ct("Visa type")}</th>
            <th scope="col" className="th">{ct("Fee (DZD)")}</th>
            <th scope="col" className="th">{ct("Processing")}</th>
            <th scope="col" className="th">{t.linked}</th>
            <th scope="col" className="th">{t.access}</th>
            {canManage ? <th scope="col" className="th">{ct("Actions")}</th> : null}
          </tr>
        </thead>
        <tbody>
          {paged.map(({ vt, countryName, categoryName }) => {
            const href = "/admin/config/visa-types/" + encodeURIComponent(vt.id) + backQuery;
            const country = destinations.get(vt.countryId);
            const state = access(vt);
            const name = configName(vt, locale);
            return <NavigableTableRow key={vt.id} href={href} className="tr-hover">
              <td className="td vc-country">
                <span><CountryFlag iso={country?.iso2}/><bdi>{country ? localizedCountryName(country, locale) : countryName}</bdi></span>
              </td>
              <td className="td vc-name"><Link href={href}><bdi>{name}</bdi></Link>
                <small><bdi dir="ltr">{vt.code}</bdi> · <bdi>{categoryLabels.get(vt.categoryId) ?? categoryName}</bdi></small>
              </td>
              <td className="td vc-number"><bdi dir="ltr">{vt.currency === "DZD" ? formatAmount(vt.fee, "DZD", locale) : "—"}</bdi></td>
              <td className="td vc-time">{formatVisaProcessingDays(vt.code, vt.processingMinDays, vt.processingMaxDays, locale)}</td>
              <td className="td vc-docs">
                <Link href={href+"#vc-documents"} aria-label={name+" · "+t.linked+" · "+(documents.get(vt.id) ?? 0)}>
                  <bdi>{documents.get(vt.id) ?? 0}</bdi><span>{t.linked}</span>
                </Link>
              </td>
              <td className="td vc-access">
                <span className="vc-status" data-access={state}>{t[state]}</span>
              </td>
              {canManage ? <td className="td vc-manage">
                  <form action={updateVisaTypeAction} className="inline">
                    <input type="hidden" name="id" value={vt.id} />
                    <input type="hidden" name="toggle" value="1" />
                    <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
                      {ct(vt.active ? "Deactivate" : "Activate")}
                    </SubmitButton>
                  </form>
              </td> : null}
            </NavigableTableRow>;
          })}
          {paged.length === 0 ? (
            <tr><td colSpan={canManage ? 7 : 6} className="td py-8 text-center text-slate-500">{ct("No visa types found")}{q ? ` ${ct("for")} “${q}”` : ""}.</td></tr>
          ) : null}
        </tbody>
      </TableWrap>
      </div>

      {pageCount > 1 ? (
        <div className="mt-4 flex items-center justify-between text-xs">
          <span className="text-slate-500">{ct("Page")} {page} / {pageCount} — {total} {ct("total")}</span>
          <span className="flex gap-2">
            {page > 1 ? <Link href={`/admin/config/visa-types?${new URLSearchParams({ ...filterQuery, ...(per !== 20 ? { per: String(per) } : {}), page: String(page - 1) }).toString()}`} className="btn-secondary btn-sm">{ct("← Prev")}</Link> : null}
            {page < pageCount ? <Link href={`/admin/config/visa-types?${new URLSearchParams({ ...filterQuery, ...(per !== 20 ? { per: String(per) } : {}), page: String(page + 1) }).toString()}`} className="btn-secondary btn-sm">{ct("Next →")}</Link> : null}
          </span>
        </div>
      ) : null}

      <div className="mt-2 flex justify-end">
        <PageSizeSelector pageSize={per} basePath="/admin/config/visa-types" query={filterQuery} />
      </div>


    </section>
  );
}
