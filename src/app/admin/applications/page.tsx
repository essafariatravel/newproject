import { configName } from "@/lib/config-localization";
import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { searchApplications, resolvePageSize } from "@/lib/queries";
import { staffDirectory } from "@/app/actions/communications";
import { listAgencies, activeVisaOptions, listStatuses, listPriorities } from "@/lib/applications-exports";
import { flashFrom } from "@/lib/action-helpers";
import { formatAmount, formatDate } from "@/lib/format";
import { applicationElapsedMs, formatElapsed, waitingBand, type WaitingBand } from "@/lib/time-in-status";
import { type FilterField, Pagination, PageSizeSelector } from "@/components/app-widgets";
import { EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";
import { PriorityBadge, StatusBadge } from "@/components/badges";
import { BulkTools } from "./bulk-tools";
import { CaseFilters } from "./case-filters";
import { groupEnabled } from "@/lib/group-policy";
import { criteria, desk, Destination, OpenCase } from "./desk";
import "./operations.css";
import { getUiLocale, localizedPriority, localizedStatusName } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { NavigableTableRow } from "@/components/navigable-table-row";

export const dynamic = "force-dynamic";

/** Presentation-only tone for the waiting column (§31). */
function waitingClass(band: WaitingBand): string {
  if (band === "aging") return "font-semibold text-rose-600";
  if (band === "waiting") return "text-amber-600";
  return "text-slate-500";
}

export default async function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const uiLocale = await getUiLocale();
  const ct = contentT(uiLocale);
  const sp: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(raw)) sp[k] = typeof v === "string" ? v : undefined;
  const user = await pageUser();
  const flash = flashFrom(sp);
  const queue = sp.queue === "active" ? "active" : undefined;
  const queueLabel = {fr:"Dossiers ouverts",en:"Open cases",ar:"الطلبات المفتوحة"}[uiLocale];
  const hasActiveFilters = Boolean(
    sp.q || sp.agency || sp.visa || sp.status || sp.priority || sp.from || sp.to ||
    sp.assigned || sp.documents || sp.aging || sp.view || queue
  );

  // §27 — saved operational views. Each one is a plain, shareable URL that
  // applies the same server-side filters as doing it by hand.
  const savedViews = [
    { id: "mine", label: ct("My applications"), query: "assigned=me" },
    { id: "unassigned", label: ct("Unassigned"), query: "assigned=unassigned&queue=active" },
    { id: "docs-requested", label: ct("Documents requested"), query: "documents=requested" },
    { id: "docs-missing", label: ct("Documents missing"), query: "documents=missing" },
    { id: "in-process", label: ct("In process"), query: "status=IN_PROCESS" },
    { id: "embassy", label: ct("Sent to embassy"), query: "status=EMBASSY_SENT" },
    { id: "urgent", label: ct("Urgent"), query: "priority=URGENT&queue=active" },
    { id: "aging", label: ct("Waiting over 7 days"), query: "aging=7" },
  ];
  const matches = savedViews.filter((v) => {
    return Array.from(new URLSearchParams(v.query)).every(([key,value]) => sp[key] === value);
  });
  const activeView = matches.find((v) => v.id===sp.view) ?? matches[0];
  const t=desk[uiLocale];
  const canReadDocs=hasPermission(user,"documents.view.all");
  const canGroups=groupEnabled() && hasPermission(user,"applications.view.all") && hasPermission(user,"applicants.view.all");
  const canPrioritize=hasPermission(user,"applications.review");
  const returnCriteria=criteria(sp);
  const caseUrl=(id:string)=>"/admin/applications/"+id+(returnCriteria ? "?"+returnCriteria : "");
  const viewLink = (v:typeof savedViews[number]) => (
    <Link key={v.id} href={`/admin/applications?view=${v.id}&${v.query}${sp.per?"&per="+resolvePageSize(sp.per):""}`}
      aria-current={activeView?.id===v.id?"page":undefined}>{v.label}</Link>
  );

  // The export links must carry exactly the filters in the address bar.
  const exportQuery = new URLSearchParams(
    Object.entries({
      q: sp.q,
      agency: sp.agency,
      visa: sp.visa,
      status: sp.status,
      priority: sp.priority,
      from: sp.from,
      to: sp.to,
      queue,
      assigned: sp.assigned,
      documents: sp.documents,
      aging: sp.aging,
      lang: uiLocale,
    }).filter(([, v]) => v !== undefined && v !== "") as [string, string][],
  );
  const canBulk = hasPermission(user, "applications.assign") || hasPermission(user, "applications.review");
  const canAssign = hasPermission(user, "applications.assign");

  const [result, agencies, visaOptions, statuses, priorities] = await Promise.all([
    searchApplications(user, {
      q: sp.q,
      agencyId: sp.agency,
      visaTypeId: sp.visa,
      statusCode: sp.status,
      priorityCode: sp.priority,
      dateFrom: sp.from,
      dateTo: sp.to,
      queue,
      assignedTo: sp.assigned,
      documents: sp.documents === "requested" || sp.documents === "missing" ? sp.documents : undefined,
      agingDays: Number(sp.aging ?? "") > 0 ? Number(sp.aging) : undefined,
      page: Number(sp.page ?? "1") || 1,
      pageSize: resolvePageSize(sp.per),
    }),
    hasPermission(user, "agencies.view") ? listAgencies() : Promise.resolve([]),
    activeVisaOptions(),
    listStatuses(true),
    listPriorities(true),
  ]);
  // Only staff assignable to dossiers (never agency accounts) — same directory
  // the dossier page uses, so the two screens can never disagree.
  const officers = hasPermission(user, "applications.assign") ? await staffDirectory() : [];

  // Open dossiers show time spent in their CURRENT status. Final decisions show
  // the immutable total processing time from submission until closure.
  const rowsWithDuration = result.rows.map((r) => ({
    ...r,
    durationMs: applicationElapsedMs({
      isTerminal: r.isTerminal,
      statusSince: r.statusSince,
      submittedAt: r.app.submittedAt,
      decisionAt: r.app.decisionAt,
      completedAt: r.app.completedAt,
    }),
  }));

  const fields:FilterField[]=[
          { name: "q", label: ct("Search"), type: "text", value: sp.q, placeholder: ct("Reference, applicant, passport…") },
          {
            name: "agency",
            label: ct("Agency"),
            type: "select",
            value: sp.agency,
            options: agencies.map((a) => ({ value: a.agency.id, label: a.agency.tradingName ?? a.agency.legalName })),
          },
          {
            name: "visa",
            label: ct("Visa type"),
            type: "select",
            value: sp.visa,
            options: visaOptions.map((v) => ({ value: v.id, label: v.label })),
          },
          { name: "queue", label: {fr:"Périmètre",en:"Scope",ar:"النطاق"}[uiLocale], type:"select", value:queue, options:[{value:"active",label:queueLabel}] },
          { name: "status", label: ct("Status"), type: "select", value: sp.status, options: statuses.map((s) => ({ value: s.code, label: localizedStatusName(s.code, s.name, uiLocale) })) },
          { name: "priority", label: ct("Priority"), type: "select", value: sp.priority, options: priorities.map((p) => ({ value: p.code, label: localizedPriority(p.code, p.name, uiLocale) })) },
          { name: "from", label: ct("From"), type: "date", value: sp.from },
          { name: "to", label: ct("To"), type: "date", value: sp.to },
  ];
  const retained=Object.fromEntries(Object.entries({
    assigned:sp.assigned, documents:sp.documents, aging:sp.aging,
    per:sp.per?String(resolvePageSize(sp.per)):undefined,
  }).filter((pair): pair is [string,string]=>Boolean(pair[1])));
  const secondary=savedViews.filter((v,i)=>i>=3 && activeView?.id!==v.id);
  return (
    <div className="ops-desk" dir={uiLocale==="ar"?"rtl":"ltr"}>
      <PageHeader title={ct("Applications")} actions={canGroups?<Link href="/admin/applications/groups" className="btn-secondary btn-sm">{t.groups}</Link>:undefined}/>
      <Flash {...flash} />
      <nav className="ops-views" aria-label={t.summary} data-testid="saved-views">
        <Link href="/admin/applications" aria-current={!hasActiveFilters?"page":undefined}>{t.all}</Link>
        {savedViews.filter((v,i)=>i<3 || activeView?.id===v.id).map(viewLink)}
        <details><summary>{t.advanced}</summary><div>{secondary.map(viewLink)}</div></details>
      </nav>
      <CaseFilters key={exportQuery.toString()} fields={fields} hidden={retained} locale={uiLocale} active={hasActiveFilters}/>

      {/* §exports — same filters, same rows: the export links carry the ACTIVE
          filter so what leaves the platform is what the user is looking at. */}
      {result.rows.length > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2" data-testid="export-bar">
          <p className="text-xs text-slate-500">
            {ct("Showing")} {result.rows.length} / {result.total} {ct("applications")}
            {result.pageCount > 1 ? ` · ${ct("page")} ${result.page}/${result.pageCount}` : ""}
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">{ct("Export this view")}:</span>
            <a href={`/api/admin/applications/export?${exportQuery.toString()}`} className="btn-secondary btn-sm" data-testid="export-csv">
              {ct("CSV")}
            </a>
            <a href={`/api/admin/applications/export?${new URLSearchParams({ ...Object.fromEntries(exportQuery), format: "xlsx" }).toString()}`} className="btn-secondary btn-sm" data-testid="export-xlsx">
              {ct("Excel")}
            </a>
          </div>
        </div>
      ) : null}

      {result.rows.length === 0 ? (
        <div className="border-y border-line">
          <EmptyState
            title={ct(hasActiveFilters ? "No applications match these filters." : "No applications yet")}
            body={ct(hasActiveFilters ? "Try adjusting the filters, or wait for agencies to submit applications." : "Applications submitted by partner agencies will appear here.")}
            action={hasActiveFilters ? <Link href="/admin/applications" className="btn-secondary btn-sm">{ct("Clear filters")}</Link> : undefined}
          />
        </div>
      ) : (
        <>
          {/* §safe bulk — assign / priority only. No bulk approve, reject, debit
              or delete exists anywhere in the product. */}
          {canBulk ? <BulkTools id="bulk-form" key={rowsWithDuration.map(r=>r.app.id).join(",")} locale={uiLocale}
            officers={canAssign ? officers.map(o=>({id:o.id,name:o.name})) : null}
            priorities={canPrioritize ? priorities.filter(p=>p.code!=="EXPRESS").map(p=>({id:p.id,name:localizedPriority(p.code,p.name,uiLocale)})) : null}
          /> : null}
          <TableWrap>
            <thead className="border-b border-slate-100 bg-ivory-50/60">
              <tr>
                {canBulk ? <th className="th w-12">{ct("Select")}</th> : null}
                <th className="th">{ct("Destination")}</th>
                <th className="th">{ct("Applicant")}</th>
                <th className="th">{ct("Agency")} · {ct("Owner")}</th>
                <th className="th">{ct("Status")}</th>
                <th className="th">{ct("Duration")} · {ct("Submitted")}</th>
                <th className="th">{ct("Priority")}</th>
                <th className="th">{ct("Fee")}</th>
                <th className="th">{ct("Next action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rowsWithDuration.map((r) => (
                <NavigableTableRow key={r.app.id} href={caseUrl(r.app.id)} className="tr-hover">
                  {canBulk ? (
                    <td className="td">
                      <label className="inline-flex h-11 w-11 items-center justify-center">
                        <input
                          type="checkbox"
                          name="ids"
                          value={r.app.id}
                          form="bulk-form"
                          disabled={r.isTerminal || ["APPROVED","REJECTED","COMPLETED","CANCELLED","REFUSED"].includes(r.statusCode)}
                          aria-label={`${ct("Select")} ${r.app.reference}`}
                          className="h-5 w-5 rounded border-slate-300"
                        />
                      </label>
                    </td>
                  ) : null}
                  <td className="td">
                    <Destination iso={r.countryIso2} name={r.app.countryName} locale={uiLocale}/>
                    <span className="block text-xs text-slate-500">{configName({ name: r.app.visaTypeName, nameFr: r.visaNameFr, nameAr: r.visaNameAr }, uiLocale)}</span>
                  </td>
                  <td className="td">
                    <Link href={caseUrl(r.app.id)} className="block max-w-[200px] truncate font-semibold text-navy-900 hover:underline" title={r.applicantSummary ?? r.app.reference}>
                      {r.applicantSummary ?? r.app.reference}
                    </Link>
                    {r.applicantSummary ? <span className="block text-xs text-slate-500"><bdi>{r.app.reference}</bdi></span> : null}
                  </td>
                  <td className="td"><bdi>{r.agencyName}</bdi><small className="ops-secondary"><bdi>{r.ownerName ?? ct("Unassigned")}</bdi></small></td>
                  <td className="td"><StatusBadge code={r.statusCode} name={r.statusName} /></td>
                  <td className="td whitespace-nowrap" data-testid="waiting-cell">
                    <span
                      className={r.isTerminal
                        ? "tabular-nums text-slate-600"
                        : waitingClass(waitingBand(Math.floor((r.durationMs ?? 0) / 86_400_000)))}
                      title={r.isTerminal ? ct("Processing time") : ct("Time in status")}
                    >
                      {r.durationMs == null ? "—" : formatElapsed(r.durationMs, uiLocale)}
                    </span>
                    <small className="ops-secondary">{r.app.submittedAt ? formatDate(r.app.submittedAt, uiLocale) : "—"}</small>
                  </td>
                  <td className="td"><PriorityBadge name={r.priorityName} weight={r.priorityWeight} /></td>
                  <td className="td whitespace-nowrap tabular-nums">{formatAmount(r.app.fee, "DZD", uiLocale)}</td>
                  <td className="td">
                    <OpenCase href={caseUrl(r.app.id)} status={r.statusCode} locale={uiLocale} canReadDocs={canReadDocs}/>
                  </td>
                </NavigableTableRow>
              ))}
            </tbody>
          </TableWrap>
          <Pagination
            locale={uiLocale}
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            basePath="/admin/applications"
            query={{ queue, q: sp.q, agency: sp.agency, visa: sp.visa, status: sp.status, priority: sp.priority, from: sp.from, to: sp.to, assigned: sp.assigned, documents: sp.documents, aging: sp.aging, view: sp.view, per: sp.per }}
          />
          <div className="flex justify-end">
            <PageSizeSelector
              locale={uiLocale}
              pageSize={resolvePageSize(sp.per)}
              basePath="/admin/applications"
              query={{ queue, q: sp.q, agency: sp.agency, visa: sp.visa, status: sp.status, priority: sp.priority, from: sp.from, to: sp.to, assigned: sp.assigned, documents: sp.documents, aging: sp.aging, view: sp.view }}
            />
          </div>
        </>
      )}
    </div>
  );
}
