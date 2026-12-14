import { configName } from "@/lib/config-localization";
import { businessLabel } from "@/lib/business-labels";
import { NavigableTableRow } from "@/components/navigable-table-row";
import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { adminDashboard } from "@/lib/queries";
import { formatAmount, formatDateTime } from "@/lib/format";
import { Card, CardHeader, EmptyState, PageHeader, TableWrap } from "@/components/ui";
import { PriorityBadge, StatusBadge } from "@/components/badges";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { applicationElapsedMs } from "@/lib/time-in-status";
import { operationsCopy } from "./operations-copy";
import { Duration, NextStep, Officer } from "./queue-cells";
import styles from "./operations.module.css";
import { countryName } from "@/lib/country-names";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const uiLocale = await getUiLocale();
  const ct = contentT(uiLocale);
  const user = await pageUser();
  const data = await adminDashboard();
  const { totals } = data;

  const recent = data.recentApplications;
  const canSeeBilling = hasPermission(user, "wallet.view.all");

  const t = operationsCopy(uiLocale);
  const canReport = hasPermission(user, "reports.view");
  const superAdmin = user.role === "SUPER_ADMIN" && !user.agencyId;
  const now = new Date();

  return (
    <>
      <PageHeader title={ct("Work queue")} actions={
        <>
          {canReport && <Link className="btn-secondary btn-sm" href="/admin/reports#workload">{t("workload")}</Link>}
          <Link className="btn-primary btn-sm" href="/admin/applications?assigned=me">{ct("My applications")}</Link>
        </>
      } />

      {superAdmin && (
        <section className={styles.overview} aria-labelledby="operations-overview" data-testid="operations-overview">
          <div className={styles.toolbar}>
            <h2 id="operations-overview">{t("overview")}</h2>
            {canReport && <Link className={styles.action} href="/admin/reports">{ct("Reports")}</Link>}
          </div>
          <dl className={styles.overviewItems}>
            <div><dt>{t("lastMonth")}</dt><dd>{totals.last30}</dd></div>
            {hasPermission(user, "agencies.view") && (
              <div><dt><Link href="/admin/agencies">{ct("Active agencies")}</Link></dt><dd>{data.agencyAgg.active} / {data.agencyAgg.total}</dd></div>
            )}
            {hasPermission(user, "registrations.view") && (
              <>
                <div><dt><Link href="/admin/registrations?status=PENDING">{t("pending")}</Link></dt><dd>{data.pendingRegistrations}</dd></div>
                <div><dt><Link href="/admin/registrations">{t("inReview")}</Link></dt><dd>{data.registrationsInReview}</dd></div>
              </>
            )}
            {hasPermission(user, "documents.view.all") && (
              <div><dt>{t("documents")}</dt><dd>{data.documentsInReview}</dd></div>
            )}
          </dl>
        </section>
      )}

      <section aria-label={ct("Work queue")} className={styles.counters}>
        {[
          [ct("New applications"), totals.newApps, "status=SUBMITTED"],
          [t("reviewFiles"), totals.docsChecking, "status=DOCUMENTS_CHECKING"],
          [ct("Action required"), totals.docsRequested, "documents=requested"],
          [ct("In process"), totals.inProcess, "status=IN_PROCESS"],
          [t("noOwner"), totals.unassigned, "assigned=unassigned"],
          [ct("Urgent"), totals.urgent, "priority=URGENT"],
        ].map(([label, value, query]) => (
          <Link key={query} href={`/admin/applications?${query}`}>
            <span>{label}</span><strong>{value}</strong>
          </Link>
        ))}
      </section>
      <p className={styles.note}>{t("allStates")}</p>

      <section aria-labelledby="staff-work-queue" data-testid="priority-queue">
        <div className={styles.toolbar}>
          <h2 id="staff-work-queue">{t("worklist")}</h2>
          <div className="flex flex-wrap items-center gap-x-5">
            <Link className={styles.action} href="/admin/applications?aging=7">{t("age")}</Link>
            <Link href="/admin/applications" className={styles.action}>{ct("View all")}</Link>
          </div>
        </div>
        <p className={styles.note}>{t("ranking")}</p>
        {data.workQueue.length === 0 ? (
          <EmptyState title={t("noPriority")} />
        ) : (
          <div className={styles.records}>
            <TableWrap>
              <thead>
                <tr>
                  <th className="th">{ct("Destination")}</th>
                  <th className="th">{ct("Applicant")} / {ct("Agency")}</th>
                  <th className="th">{ct("Status")}</th>
                  <th className="th">{ct("Time in status")}</th>
                  <th className="th">{ct("Priority")} / {ct("Owner")}</th>
                  <th className="th">{ct("Next action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.workQueue.map((r) => (
                  <NavigableTableRow key={r.app.id} href={`/admin/applications/${r.app.id}`} className="tr-hover">
                    <td className="td">
                      <strong>{countryName({ name: r.app.countryName, iso2: r.countryIso2 }, uiLocale)}</strong>
                      <span className={styles.note}>{configName({ name: r.app.visaTypeName, nameFr: r.visaNameFr, nameAr: r.visaNameAr }, uiLocale)}</span>
                    </td>
                    <td className="td">
                      <Link href={`/admin/applications/${r.app.id}`} className="font-semibold text-navy-900 hover:underline"><bdi>{r.applicantSummary || r.app.reference}</bdi></Link>
                      {r.applicantSummary && <bdi className={styles.note}>{r.app.reference}</bdi>}
                      <bdi className={styles.note}>{r.agencyName}</bdi>
                    </td>
                    <td className="td"><StatusBadge code={r.statusCode} name={r.statusName} /></td>
                    <td className="td" data-label={ct("Time in status")}>
                      <Duration locale={uiLocale} terminal={r.isTerminal} ms={applicationElapsedMs({ isTerminal: r.isTerminal, statusSince: r.statusSince, submittedAt: r.app.submittedAt, decisionAt: r.app.decisionAt, completedAt: r.app.completedAt }, now)} />
                    </td>
                    <td className="td">
                      <PriorityBadge name={r.priorityName} weight={r.priorityWeight} />
                      <span className={styles.note}><Officer row={r} locale={uiLocale} /></span>
                    </td>
                    <td className="td"><NextStep row={r} locale={uiLocale} /></td>
                  </NavigableTableRow>
                ))}
              </tbody>
            </TableWrap>
          </div>
        )}
        {data.workQueue.length > 0 && <p className={styles.note}>{t("ageRule")}</p>}
      </section>

      <div className="staff-secondary-workspace mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card>
            <CardHeader
              title={ct("Recent applications")}
              actions={
                <Link href="/admin/applications" className="btn-secondary btn-sm">
                  {ct("View all")}
                </Link>
              }
            />
            {recent.length === 0 ? (
              <EmptyState title={ct("No applications yet")} body={ct("Applications submitted by partner agencies will appear here.")} />
            ) : (
              <TableWrap>
                <thead className="border-b border-slate-100 bg-ivory-50/60">
                  <tr>
                    <th className="th">{ct("Reference")}</th>
                    <th className="th">{ct("Agency")}</th>
                    <th className="th">{ct("Applicant")}</th>
                    <th className="th">{ct("Visa")}</th>
                    <th className="th">{ct("Status")}</th>
                    <th className="th">{ct("Created")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.map((r) => (
                    <NavigableTableRow key={r.app.id} href={`/admin/applications/${r.app.id}`} className="tr-hover">
                      <td className="td">
                        <Link href={`/admin/applications/${r.app.id}`} className="font-semibold text-navy-900 hover:underline">
                          {r.app.reference}
                        </Link>
                      </td>
                      <td className="td max-w-[140px] truncate">{r.agencyName}</td>
                      <td className="td max-w-[140px] truncate font-semibold text-navy-900">{(r as { applicantSummary?: string }).applicantSummary ?? "—"}</td>
                      <td className="td">
                        <span className="block">{countryName({ name: r.app.countryName, iso2: r.countryIso2 }, uiLocale)}</span>
                        <span className="block text-xs text-slate-400">{configName({ name: r.app.visaTypeName, nameFr: r.visaNameFr, nameAr: r.visaNameAr }, uiLocale)}</span>
                      </td>
                      <td className="td"><StatusBadge code={r.statusCode} name={r.statusName} /></td>
                      <td className="td whitespace-nowrap text-xs text-slate-500">{formatDateTime(r.app.createdAt, uiLocale)}</td>
                    </NavigableTableRow>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          {canSeeBilling ? (
            <Card>
              <CardHeader title={ct("Wallet activity")} actions={<Link href="/admin/billing" className="btn-secondary btn-sm">{ct("Ledger")}</Link>} />
              <div className="staff-wallet-summary">
                <div>
                  <p className="staff-wallet-label">{ct("Credited")}</p>
                  <p className="mt-1 text-base font-semibold tabular-nums text-emerald-700">
                    {formatAmount(data.walletAgg.credits, "DZD", uiLocale)}
                  </p>
                </div>
                <div>
                  <p className="staff-wallet-label">{ct("Charged")}</p>
                  <p className="mt-1 text-base font-semibold tabular-nums text-navy-900">
                    {formatAmount(data.walletAgg.charges, "DZD", uiLocale)}
                  </p>
                </div>
                <div>
                  <p className="staff-wallet-label">{ct("Balances")}</p>
                  <p className="mt-1 text-base font-semibold tabular-nums text-teal-700">
                    {formatAmount(data.agencyAgg.walletTotal, "DZD", uiLocale)}
                  </p>
                </div>
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader title={ct("Pipeline by status")} />
            <div className="space-y-2 px-4 py-4">
              {data.statusCounts.length === 0 ? (
                <p className="text-base text-slate-500">{ct("No applications yet.")}</p>
              ) : (
                data.statusCounts.map((s) => (
                  <Link
                    key={s.code}
                    href={`/admin/applications?status=${s.code}`}
                    className="flex items-center justify-between gap-2 text-base"
                  >
                    <StatusBadge code={s.code} name={s.name} />
                    <span className="font-semibold tabular-nums text-slate-700">{Number(s.total)}</span>
                  </Link>
                ))
              )}
            </div>
          </Card>

          {hasPermission(user, "audit.view") ? (
            <Card>
              <CardHeader title={ct("Recent activity")} actions={<Link href="/admin/audit" className="btn-secondary btn-sm">{ct("Audit log")}</Link>} />
              <ul className="divide-y divide-slate-100 px-4">
                {data.recentAudit.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-4 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-900">{businessLabel(a.action, uiLocale)}</p>
                      <p className="truncate text-xs text-slate-400">
                        {a.actorEmail ?? ct("System")}
                      </p>
                    </div>
                    <span className="whitespace-nowrap text-xs text-slate-400">{formatDateTime(a.createdAt, uiLocale)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
