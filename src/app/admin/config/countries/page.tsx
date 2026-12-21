import { CountryFlag } from "@/components/country-flag";
import "../visa-types/catalogue.css";
import { catalogueLabels, catalogueText } from "../visa-types/catalogue-view";
import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { listCountries } from "@/lib/applications-exports";
import { flashFrom } from "@/lib/action-helpers";
import { createCountryAction, deleteCountryAction, updateCountryAction } from "@/app/actions/config";
import { SubmitButton } from "@/components/forms";
import { ActiveBadge, EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { countryName } from "@/lib/country-names";

export const dynamic = "force-dynamic";
const REGIONS = ["Africa","Asia","Europe","Middle East","North America","South America","Oceania"];

export default async function CountriesConfigPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const staff = await pageUser();
  const locale = await getUiLocale(sp);
  const ct = contentT(locale);
  if (!hasPermission(staff, "config.view")) {
    return <div className="card"><EmptyState title={ct("Not authorized")} /></div>;
  }
  const flash = flashFrom(sp);
  const focusId = typeof sp.focusId === "string" ? sp.focusId : "";
  const t = catalogueLabels[locale];
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const allRows = await listCountries();
  const rows = allRows.filter(c => (!focusId || c.id === focusId) && (!q ||
    catalogueText([c.name, countryName(c,locale), c.iso2, c.region, c.region ? ct(c.region) : ""].join(" ")).includes(catalogueText(q))));
  const canManage = hasPermission(staff, "config.manage");

  return (
    <>
      <PageHeader
        title={ct("Countries")}
        subtitle={ct("Destination countries — safe hard-delete blocked when referenced by visa types or applications.")}
        actions={
          <form className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <input name="q" defaultValue={typeof sp.q === "string" ? sp.q : ""} aria-label={ct("Search country, ISO, region…")} placeholder={ct("Search country, ISO, region…")} className="input min-w-0 flex-1 text-base sm:w-64" />
            <button type="submit" className="btn-secondary btn-sm">{ct("Search")}</button>
            {q || focusId ? <Link href="/admin/config/countries" className="btn-secondary btn-sm">{ct("Clear")}</Link> : null}
          </form>
        }
      />
      <Flash {...flash} />

      <TableWrap>
        <thead className="border-b border-slate-100 bg-ivory-50/60">
          <tr>
            <th className="th">{ct("Country")}</th>
            <th className="th">ISO</th>
            <th className="th">{ct("Region")}</th>
            <th className="th">{ct("Sort")}</th>
            <th className="th">{ct("Used by visa programmes")}</th>
            <th className="th">{ct("Status")}</th>
            {canManage ? <th className="th text-right">{ct("Actions")}</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((c) => (
            <tr id={"country-"+c.id} key={c.id} className="tr-hover vc-target">
              <td className="td font-semibold text-navy-900"><span className="vc-destination"><CountryFlag iso={c.iso2}/><bdi>{countryName(c, locale)}</bdi></span></td>
              <td className="td"><span className="badge bg-navy-900/5 text-navy-800">{c.iso2}</span></td>
              <td className="td">{c.region ? ct(c.region) : "—"}</td>
              <td className="td tabular-nums text-xs">{c.sortOrder}</td>
              <td className="td tabular-nums text-xs">{(c.usageCount) > 0 ? <Link className="vc-usage" aria-label={t.link+" · "+countryName(c,locale)+" · "+(c.usageCount)} href={"/admin/config/visa-types?countryId="+encodeURIComponent(c.id)+"&lang="+locale}>{c.usageCount}<span aria-hidden="true">{locale==="ar"?"←":"→"}</span></Link> : 0}</td>
              <td className="td"><ActiveBadge active={c.active} locale={locale} /></td>
              {canManage ? (
                <td className="td text-right">
                  <span className="inline-flex items-center gap-2">
                    <details className="text-start"><summary className="btn-secondary btn-sm cursor-pointer">{ct("Edit")}</summary>
                      <form action={updateCountryAction} className="space-y-4 p-4 min-w-60">
                        <input type="hidden" name="id" value={c.id}/>
                        <label className="label">{ct("Name")} · EN<input name="name" required className="input" defaultValue={c.name}/></label>
                        <label className="label">{ct("Name")} · FR<input name="nameFr" className="input" defaultValue={c.nameFr??""}/></label>
                        <label className="label">{ct("Name")} · AR<input name="nameAr" className="input" dir="rtl" defaultValue={c.nameAr??""}/></label>
                        <label className="label">ISO-2<input name="iso2" required maxLength={2} minLength={2} className="input" defaultValue={c.iso2}/></label>
                        <label className="label">{ct("Region")}<input name="region" list="business-country-regions" maxLength={128} dir="auto" className="input" defaultValue={c.region??''}/></label>
                        <label className="label">{ct("Sort order")}<input name="sortOrder" type="number" min={0} className="input" defaultValue={c.sortOrder}/></label>
                        <SubmitButton className="btn-primary btn-sm" pendingLabel={ct("Saving…")}>{ct("Save")}</SubmitButton>
                      </form>
                    </details>
                    <form action={updateCountryAction} className="inline">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="name" value={c.name} />
                      <input type="hidden" name="iso2" value={c.iso2} />
                      <input type="hidden" name="region" value={c.region ?? ""} />
                      <input type="hidden" name="sortOrder" value={c.sortOrder} />
                      <input type="hidden" name="toggle" value="1" />
                      <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">
                        {ct(c.active ? "Deactivate" : "Activate")}
                      </SubmitButton>
                    </form>
                    <form action={deleteCountryAction} className="inline">
                      <input type="hidden" name="id" value={c.id} />
                      <SubmitButton className="btn-danger btn-sm" pendingLabel="…">{ct("Delete")}</SubmitButton>
                    </form>
                  </span>
                </td>
              ) : null}
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr><td colSpan={canManage ? 7 : 6} className="td py-8 text-center text-slate-500">{ct("No countries found")}{q ? ` ${ct("for")} “${q}”` : ""}.</td></tr>
          ) : null}
        </tbody>
      </TableWrap>

      {canManage ? (
        <div className="mt-8">
          <h2 className="mb-4 font-serif text-lg text-navy-900">{ct("Add country")}</h2>
          <form action={createCountryAction} className="card grid grid-cols-1 gap-4 p-6 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="country-create-name">{ct("Name")} *</label>
              <input id="country-create-name" name="name" required className="input" placeholder="Portugal" />
            </div>
            <div>
              <label className="label" htmlFor="country-create-iso">ISO-2 *</label>
              <input id="country-create-iso" name="iso2" required maxLength={2} minLength={2} className="input uppercase" placeholder="PT" />
            </div>
            <div>
              <label className="label" htmlFor="country-create-region">{ct("Region")}</label>
              <input id="country-create-region" name="region" list="business-country-regions" maxLength={128} dir="auto" className="input" />
            </div>
            <label className="label">{ct("Name")} · FR<input name="nameFr" className="input"/></label>
            <label className="label">{ct("Name")} · AR<input name="nameAr" className="input" dir="rtl"/></label>
            <div className="sm:col-span-4">
              <SubmitButton className="btn-primary" pendingLabel={ct("Saving…")}>{ct("Add country")}</SubmitButton>
            </div>
          </form>
        </div>
      ) : null}
      <datalist id="business-country-regions">{REGIONS.map(region=><option key={region} value={region}>{ct(region)}</option>)}</datalist>
    </>
  );
}
