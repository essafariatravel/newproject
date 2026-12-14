import { configName } from "@/lib/config-localization";
import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { searchApplications, resolvePageSize } from "@/lib/queries";
import { staffDirectory } from "@/app/actions/communications";
import { listAgencies, activeVisaOptions, listStatuses, listPriorities } from "@/lib/applications-exports";
import { flashFrom } from "@/lib/action-helpers";
import { formatAmount, formatDate } from "@/lib/format";
import { applicationElapsedMs } from "@/lib/time-in-status";
import { groupEnabled } from "@/lib/group-policy";
import { canSelectDossier, queueFilters, queueLink, shortcuts, type Shortcut } from "../operations";
import { operationsCopy } from "../operations-copy";
import { Duration, NextStep, Officer } from "../queue-cells";
import { Selection } from "./selection";
import styles from "../operations.module.css";
import { FilterBar, Pagination, PageSizeSelector } from "@/components/app-widgets";
import { EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";
import { PriorityBadge, StatusBadge } from "@/components/badges";
import { bulkAssignAction, bulkPriorityAction } from "@/app/actions/applications";
import { getUiLocale, localizedPriority, localizedStatusName } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { countryName } from "@/lib/country-names";
import { NavigableTableRow } from "@/components/navigable-table-row";

export const dynamic = "force-dynamic";

export default async function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const uiLocale = await getUiLocale();
  const ct = contentT(uiLocale);
  const t = operationsCopy(uiLocale);
  const params: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(raw)) params[k] = typeof v === "string" ? v : undefined;
  const user = await pageUser();
  const flash = flashFrom(params);
  const sp = queueFilters(params);
  const hasActiveFilters = Object.keys(sp).some(key => key !== "per");
  const savedViews: Record<Shortcut, string> = {
    mine: ct("My applications"),
    unassigned: ct("Unassigned"),
    urgent: ct("Urgent"),
    aging: t("age"),
    "docs-requested": ct("Documents requested"),
    "docs-missing": ct("Documents missing"),
    "in-process": ct("In process"),
    embassy: ct("Sent to embassy"),
  };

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
      assigned: sp.assigned,
      documents: sp.documents,
      aging: sp.aging,
      lang: uiLocale,
    }).filter(([, v]) => v !== undefined && v !== "") as [string, string][],
  );
  const canReview = hasPermission(user, "applications.review");
  const canAssign = hasPermission(user, "applications.assign");

  const [result, agencies, visaOptions, statuses, priorities, officers] = await Promise.all([
    searchApplications(user, {
      q: sp.q,
      agencyId: sp.agency,
      visaTypeId: sp.visa,
      statusCode: sp.status,
      priorityCode: sp.priority,
      dateFrom: sp.from,
      dateTo: sp.to,
      assignedTo: sp.assigned,
      documents: sp.documents === "requested" || sp.documents === "missing" ? sp.documents : undefined,
      agingDays: Number(sp.aging ?? "") > 0 ? Number(sp.aging) : undefined,
      page: Number(params.page ?? "1") || 1,
      pageSize: resolvePageSize(sp.per),
    }),
    hasPermission(user, "agencies.view") ? listAgencies() : Promise.resolve([]),
    activeVisaOptions(),
    listStatuses(true),
    listPriorities(true),
    canAssign ? staffDirectory() : Promise.resolve([]),
  ]);

  const canBulk = (canReview || canAssign) && result.rows.some(canSelectDossier);
  const commands = [
    ...(canAssign ? [
      {
        action: bulkAssignAction, label: t("assign"), submit: t("assign"),
        fields: (
          <label>{ct("Assign selected to")}
            <select id="bulk-assignedTo" name="assignedTo" className="input" defaultValue="" required>
              <option value="" disabled>{t("chooseOfficer")}</option>
              {officers.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
        ),
      },
      { action: bulkAssignAction, label: ct("Unassign"), submit: ct("Unassign"), fields: <input type="hidden" name="assignedTo" value="" /> },
    ] : []),
    ...(canReview ? [{
      action: bulkPriorityAction, label: ct("Set priority to"), submit: ct("Apply priority"),
      fields: (
        <>
          <label>{ct("Priority")}
            <select id="bulk-priority" name="priorityId" className="input" defaultValue="" required>
              <option value="" disabled>{t("choosePriority")}</option>
              {priorities.filter(p => p.code !== "EXPRESS").map(p => (
                <option key={p.id} value={p.id}>{localizedPriority(p.code, p.name, uiLocale)}</option>
              ))}
            </select>
          </label>
          <label>{t("reason")}
            <input name="reason" className="input" type="text" minLength={10} maxLength={1000} required />
          </label>
        </>
      ),
    }] : []),
  ];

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

  return (
    <>
      <PageHeader title={ct("Applications")} actions={
        <>
          {hasPermission(user, "reports.view") && <Link className="btn-secondary btn-sm" href="/admin/reports#workload">{t("workload")}</Link>}
          {groupEnabled() && hasPermission(user, "applications.view.all") && hasPermission(user, "applicants.view.all") &&
            <Link className="btn-secondary btn-sm" href="/admin/applications/groups">{t("groups")}</Link>}
        </>
      } />
      <Flash {...flash} />

      <nav className={styles.views} aria-label={t("refine")} data-testid="saved-views">
        {(Object.keys(savedViews) as Shortcut[]).map(id => {
          const [key, value] = shortcuts[id];
          const active = sp[key] === value;
          return (
            <Link key={id} data-filter={id} data-active={active} href={queueLink(sp, id)} prefetch={false}>
              {active && <span className="sr-only">{t("remove")} </span>}
              {savedViews[id]}
            </Link>
          );
        })}
        {hasActiveFilters && <Link className={styles.action} href="/admin/applications">{ct("Clear filters")}</Link>}
      </nav>

      <details className={styles.filters} open={Boolean(sp.q || sp.from || sp.to || sp.agency || sp.visa ||
        (sp.status && !["IN_PROCESS", "EMBASSY_SENT"].includes(sp.status)) || (sp.priority && sp.priority !== "URGENT") ||
        (sp.assigned && !["me", "unassigned"].includes(sp.assigned)) || (sp.aging && sp.aging !== "7"))}>
        <summary>{t("advanced")}</summary>
      <FilterBar locale={uiLocale}
        action="/admin/applications"
        hidden={sp.per ? { per: sp.per } : undefined}
        fields={[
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
          { name: "status", label: ct("Status"), type: "select", value: sp.status, options: statuses.map((s) => ({ value: s.code, label: localizedStatusName(s.code, s.name, uiLocale) })) },
          { name: "priority", label: ct("Priority"), type: "select", value: sp.priority, options: priorities.map((p) => ({ value: p.code, label: localizedPriority(p.code, p.name, uiLocale) })) },
          { name: "assigned", label: ct("Owner"), type: "select", value: sp.assigned, options: [
            { value: "me", label: ct("My applications") },
            { value: "unassigned", label: ct("Unassigned") },
            ...officers.map(o => ({ value: o.id, label: o.name })),
          ] },
          { name: "documents", label: ct("Documents"), type: "select", value: sp.documents, options: [
            { value: "requested", label: ct("Documents requested") }, { value: "missing", label: ct("Documents missing") },
          ] },
          { name: "aging", label: ct("Time in status"), type: "select", value: sp.aging, options: [
            { value: "3", label: t("age3") }, { value: "7", label: t("age7") },
            ...(sp.aging && Number(sp.aging) > 0 && !["3", "7"].includes(sp.aging) ? [{ value: sp.aging, label: sp.aging + " " + ct("days") }] : []),
          ] },
          { name: "from", label: ct("From"), type: "date", value: sp.from },
          { name: "to", label: ct("To"), type: "date", value: sp.to },
        ]}
      />

      </details>

      {/* §exports — same filters, same rows: the export links carry the ACTIVE
          filter so what leaves the platform is what the user is looking at. */}
      {result.rows.length > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2" data-testid="export-bar">
          <p className={styles.note}>
            {ct("Showing")} {result.rows.length} / {result.total} {ct("applications")}
            {result.pageCount > 1 ? ` · ${ct("page")} ${result.page}/${result.pageCount}` : ""}
          </p>
          <div className="flex items-center gap-2">
            <span className={styles.note}>{ct("Export this view")}:</span>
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
          <Selection key={JSON.stringify([sp, result.page])} commands={canBulk ? commands : []} locale={uiLocale} pending={ct("Working…")}>
          <div className={styles.records}>
          <TableWrap>
            <thead className="border-b border-slate-100 bg-ivory-50/60">
              <tr>
                {canBulk ? <th className="th w-12">{ct("Select")}</th> : null}
                <th className="th">{ct("Destination")}</th>
                <th className="th">{ct("Applicant")} / {ct("Agency")}</th>
                <th className="th">{ct("Status")}</th>
                <th className="th">{ct("Duration")}</th>
                <th className="th">{ct("Priority")} / {ct("Owner")}</th>
                <th className="th">{ct("Fee")} / {ct("Submitted")}</th>
                <th className="th">{ct("Next action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rowsWithDuration.map((r) => (
                <NavigableTableRow key={r.app.id} href={`/admin/applications/${r.app.id}`} className="tr-hover">
                  {canBulk ? (
                    <td className={`td ${styles.checkbox}`}>
                      {canSelectDossier(r) && <>
                      <label className="inline-flex h-11 w-11 items-center justify-center">
                        <input
                          type="checkbox"
                          name="ids"
                          value={r.app.id}
                          form="bulk-form"
                          aria-label={`${ct("Select")} ${r.app.reference}`}
                          className="h-5 w-5 rounded border-slate-300"
                        />
                      </label>
                      <a className={styles.jump} href="#bulk-operation">{t("controls")}</a>
                      </>}
                    </td>
                  ) : null}
                  <td className="td">
                    <span className="block font-semibold text-navy-900">{countryName({ name: r.app.countryName, iso2: r.countryIso2 }, uiLocale)}</span>
                    <span className="block text-xs text-slate-500">{configName({ name: r.app.visaTypeName, nameFr: r.visaNameFr, nameAr: r.visaNameAr }, uiLocale)}</span>
                  </td>
                  <td className="td">
                    <Link href={`/admin/applications/${r.app.id}`} className="font-semibold text-navy-900 hover:underline">
                      <bdi>{r.applicantSummary || r.app.reference}</bdi>
                    </Link>
                    {r.applicantSummary && <bdi className={styles.note}>{r.app.reference}</bdi>}
                    <bdi className={styles.note}>{r.agencyName}</bdi>
                  </td>
                  <td className="td"><StatusBadge code={r.statusCode} name={r.statusName} /></td>
                  <td className="td" data-label={r.isTerminal ? ct("Processing time") : ct("Time in status")} data-testid="waiting-cell">
                    <Duration ms={r.durationMs} terminal={r.isTerminal} locale={uiLocale} />
                  </td>
                  <td className="td">
                    <PriorityBadge name={r.priorityName} weight={r.priorityWeight} />
                    <span className={styles.note}><Officer row={r} locale={uiLocale} /></span>
                  </td>
                  <td className="td tabular-nums" data-submitted>
                    <bdi>{formatAmount(r.app.fee, "DZD", uiLocale)}</bdi>
                    <span className={styles.note} data-title={ct("Submitted")}>{r.app.submittedAt ? formatDate(r.app.submittedAt, uiLocale) : "—"}</span>
                  </td>
                  <td className="td">
                    <NextStep row={r} locale={uiLocale} />
                  </td>
                </NavigableTableRow>
              ))}
            </tbody>
          </TableWrap>
          </div>
          </Selection>
          <p className={styles.note}>{t("ageRule")}</p>
          <Pagination
            locale={uiLocale}
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            basePath="/admin/applications"
            query={{ q: sp.q, agency: sp.agency, visa: sp.visa, status: sp.status, priority: sp.priority, from: sp.from, to: sp.to, assigned: sp.assigned, documents: sp.documents, aging: sp.aging, per: sp.per }}
          />
          <div className="flex justify-end">
            <PageSizeSelector
              locale={uiLocale}
              pageSize={resolvePageSize(sp.per)}
              basePath="/admin/applications"
              query={{ q: sp.q, agency: sp.agency, visa: sp.visa, status: sp.status, priority: sp.priority, from: sp.from, to: sp.to, assigned: sp.assigned, documents: sp.documents, aging: sp.aging }}
            />
          </div>
        </>
      )}
    </>
  );
}
