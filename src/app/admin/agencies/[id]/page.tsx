import { journeyOwner, journeyRoute } from "@/lib/agency-journey-profile";
import { journeyCopy } from "@/lib/agency-journey-copy";
import { directorySuffix } from "../directory";
import "../../billing/operations.css";
import { WalletAdjustmentForm } from "@/components/wallet-adjustment-form";
import { businessLabel } from "@/lib/business-labels";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { getTransactions, getBalance } from "@/lib/wallet";
import { db } from "@/lib/db";
import { agencies, users, agencyRegistrations, agencyRegistrationDocuments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { flashFrom } from "@/lib/action-helpers";
import { formatAmount, formatDateTime } from "@/lib/format";
import { toggleAgencyStatusAction, updateAgencyAction, createUserAction } from "@/app/actions/admin";
import { searchApplications, listAuditLogs } from "@/lib/queries";
import { AuditTime } from "@/components/audit-time";
import { PasswordField, SubmitButton } from "@/components/forms";
import { StaffUploadForm } from "@/components/staff-upload-form";
import BrandMark from "@/components/brand-mark";
import { agencyLogoUrl } from "@/lib/branding";
import { uploadAgencyLogoAction, removeAgencyLogoAction } from "@/app/actions/branding";
import { ActiveBadge, Card, CardHeader, Flash, KeyValue, PageHeader, StatCard, TableWrap } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { WALLET_MANAGE_ROLES } from "@/lib/types";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { agencyPrimaryLabel } from "@/lib/agency-display";
import { AgencyClosureForm } from '@/components/agency-closure-form';
import { agencyClosurePreview, requireAgencyClosureTarget } from '@/lib/agency-closure';
import { agencyClosureCopy } from '@/lib/agency-closure-copy';

export const dynamic = "force-dynamic";

export default async function AdminAgencyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const staff = await pageUser();
  const uiLocale = await getUiLocale(sp);
  const ct = contentT(uiLocale);
  if (!hasPermission(staff, "agencies.view")) notFound();

  const rows = await db.select().from(agencies).where(eq(agencies.id, id)).limit(1);
  const agency = rows[0];
  if (!agency) notFound();

  const flash = flashFrom(sp);
  const agencyLabel = agencyPrimaryLabel(agency);
  const canManage = agency.status!=='CLOSED'&&hasPermission(staff, "agencies.manage");
  const canAdjust = agency.status!=='CLOSED'&&WALLET_MANAGE_ROLES.includes(staff.role);
  const canUsers = agency.status!=='CLOSED'&&hasPermission(staff, "users.manage");
  const closure=staff.role==='SUPER_ADMIN'?await agencyClosurePreview(staff,id):null;
  let closureExecutionAllowed=false;
  try{requireAgencyClosureTarget();closureExecutionAllowed=true;}catch{/* Fail closed; retain the read-only owner summary. */}

  const [agencyUsers, txs, apps, activity, verificationDocuments] = await Promise.all([
    db.select().from(users).where(eq(users.agencyId, id)),
    getTransactions(id, 25),
    searchApplications(staff, { agencyId: id, page: 1 }),
    hasPermission(staff,"audit.view") ? listAuditLogs({agencyId:id,pageSize:25}) : Promise.resolve(null),
    hasPermission(staff,"registrations.view") ? db.select({document:agencyRegistrationDocuments,registrationId:agencyRegistrations.id}).from(agencyRegistrationDocuments)
      .innerJoin(agencyRegistrations,eq(agencyRegistrationDocuments.registrationId,agencyRegistrations.id)).where(eq(agencyRegistrations.agencyId,id)) : Promise.resolve([]),
  ]);
  const balance = await getBalance(id);

  return (
    <div className="ops-records" dir={uiLocale === "ar" ? "rtl" : "ltr"}>
      <PageHeader
        title={agencyLabel}
        subtitle={[agency.legalName.trim() !== agencyLabel ? agency.legalName.trim() : "", agency.city, agency.country].filter(Boolean).join(" · ")}
        actions={
          <>
            {agency.status==='CLOSED'?<span>{agencyClosureCopy(uiLocale)('closedLabel')}</span>:<ActiveBadge locale={uiLocale} active={agency.status === "ACTIVE"} />}
            {journeyOwner(staff) && agency.status === "ACTIVE" && <Link prefetch={false} className="btn-secondary btn-sm" href={journeyRoute + "?lang=" + uiLocale + "&agency=" + agency.id}>{journeyCopy[uiLocale].profile}</Link>}
            <Link href={"/admin/agencies" + directorySuffix("agencies", sp)} className="btn-secondary btn-sm"><span className="directional-arrow" aria-hidden>←</span>{ct("Agencies")}</Link>
          </>
        }
      />
      <Flash {...flash} />
      <div className="ops-totals">
        <StatCard label={ct("Wallet balance")} value={formatAmount(balance.balance, "DZD", uiLocale)} />
        <StatCard label={ct("Users")} value={agencyUsers.length} />
        <StatCard label={ct("Applications")} value={apps.total} href={`/admin/applications?agency=${id}`} />
        <StatCard label={ct("Member since")} value={formatDateTime(agency.createdAt, uiLocale).split(",")[0]} />
      </div>

      <nav className="ops-index" aria-label={agencyLabel}>
        <a href="#agency-files">{ct("Verification documents")}</a>
        <a href="#agency-profile">{ct("Agency details")}</a>
        <a href="#agency-members">{ct("Agency users")}</a>
        <a href="#agency-cases">{ct("Recent applications")}</a>
        <a href="#agency-ledger">{ct("Transaction ledger")}</a>
      </nav>
      <div id="agency-files" className="my-4 grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title={ct("Verification documents")}/><div className="space-y-4 p-6">
          {verificationDocuments.length?verificationDocuments.map(({document,registrationId})=><div key={document.id}><Link href={`/api/registrations/${registrationId}/documents/${document.id}`} className="block underline">{document.originalFilename}</Link><Link href={`/admin/registrations/${registrationId}`} className="inline-flex min-h-11 items-center text-base underline">{ct("View registration")}</Link></div>):<p className="text-base text-slate-500">{ct("No verification documents are linked to this agency.")}</p>}
        </div></Card>
        {activity?<Card><CardHeader title={ct("Agency activity")} actions={<Link href={`/admin/audit?agency=${id}`} className="btn-secondary btn-sm">{ct("View all")}</Link>}/><ul className="divide-y px-6">
          {activity.rows.length?activity.rows.slice(0,6).map(({log,actorName,actorUsername})=><li key={log.id} className="py-4 text-xs"><p className="font-semibold">{businessLabel(log.action,uiLocale)}</p><p>{String(log.metadata?.actorName??actorName??log.actorEmail??ct("System"))} · <bdi dir="ltr">{String(log.metadata?.actorUsername??actorUsername??log.actorId??"")}</bdi></p><AuditTime iso={log.createdAt.toISOString()} locale={uiLocale}/></li>):<li className="py-6 text-base text-slate-500">{ct("No agency activity yet.")}</li>}
        </ul></Card>:null}
      </div>

      <div id="agency-profile" className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title={ct("Agency logo")} subtitle={ct("Shown across the agency portal and partner surfaces.")} />
            <div className="flex flex-wrap items-center gap-4 px-6 py-6">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-ivory-200 bg-ivory-50">
                <BrandMark className="h-11 w-11" src={agencyLogoUrl(agency)} alt={agencyLabel} />
              </div>
              {canManage ? (
                <>
                  {agency.logoKey ? (
                    <form action={removeAgencyLogoAction}>
                      <input type="hidden" name="agencyId" value={id} />
                      <SubmitButton className="btn-danger btn-sm" pendingLabel={ct("Removing…")}>{ct("Remove logo")}</SubmitButton>
                    </form>
                  ) : null}
                  <StaffUploadForm action={uploadAgencyLogoAction} purpose="agency-logo" targetId={id} locale={uiLocale} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="agencyId" value={id} />
                    <input
                      type="file"
                      name="logo"
                      aria-label={ct("Agency logo")}
                      accept="image/png,image/jpeg,image/webp"
                      required
                      className="min-h-11 max-w-full text-base file:me-2 file:min-h-11 file:cursor-pointer file:rounded-md file:border-0 file:bg-iris-600 file:px-4 file:py-2 file:text-base file:font-semibold file:text-white"
                    />
                    <SubmitButton className="btn-secondary btn-sm" pendingLabel={ct("Uploading…")}>
                      {agency.logoKey ? ct("Replace logo") : ct("Upload logo")}
                    </SubmitButton>
                  </StaffUploadForm>
                </>
              ) : (
                <p className="text-xs text-slate-400">{agency.logoKey ? ct("Uploaded.") : ct("No logo uploaded yet.")}</p>
              )}
            </div>
          </Card>

          {canManage ? (
            <Card>
              <CardHeader
                title={ct("Agency details")}
                actions={
                  <form action={toggleAgencyStatusAction}>
                    <input type="hidden" name="id" value={id} />
                    <SubmitButton className={agency.status === "ACTIVE" ? "btn-danger btn-sm" : "btn-secondary btn-sm"} pendingLabel="…">
                      {agency.status === "ACTIVE" ? ct("Suspend agency") : ct("Activate agency")}
                    </SubmitButton>
                  </form>
                }
              />
              <form action={updateAgencyAction} className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2">
                <input type="hidden" name="id" value={id} />
                <div>
                  <label className="label" htmlFor="legalName">{ct("Legal name")} *</label>
                  <input id="legalName" name="legalName" required defaultValue={agency.legalName} className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="tradingName">{ct("Trading name")}</label>
                  <input id="tradingName" name="tradingName" defaultValue={agency.tradingName ?? ""} className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="email">{ct("Email")} *</label>
                  <input id="email" name="email" type="email" required defaultValue={agency.email} className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="phone">{ct("Phone")}</label>
                  <input id="phone" name="phone" defaultValue={agency.phone ?? ""} className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="addressLine">{ct("Address")}</label>
                  <input id="addressLine" name="addressLine" defaultValue={agency.addressLine ?? ""} className="input" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label" htmlFor="city">{ct("City")}</label>
                    <input id="city" name="city" defaultValue={agency.city ?? ""} className="input" />
                  </div>
                  <div>
                    <label className="label" htmlFor="country">{ct("Country")}</label>
                    <input id="country" name="country" defaultValue={agency.country ?? ""} className="input" />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="billingName">{ct("Billing name")}</label>
                  <input id="billingName" name="billingName" defaultValue={agency.billingName ?? ""} className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="billingEmail">{ct("Billing email")}</label>
                  <input id="billingEmail" name="billingEmail" type="email" defaultValue={agency.billingEmail ?? ""} className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="billingTaxId">{ct("Billing tax ID")}</label>
                  <input id="billingTaxId" name="billingTaxId" defaultValue={agency.billingTaxId ?? ""} className="input" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="notes">{ct("Internal notes")}</label>
                  <textarea id="notes" name="notes" rows={2} defaultValue={agency.notes ?? ""} className="input" />
                </div>
                <div className="sm:col-span-2">
                  <SubmitButton className="btn-primary" pendingLabel={ct("Saving…")}>{ct("Save agency")}</SubmitButton>
                </div>
              </form>
            </Card>
          ) : (
            <Card>
              <CardHeader title={ct("Agency details")} />
              <KeyValue
                items={[
                  { label: ct("Email"), value: agency.email },
                  { label: ct("Phone"), value: agency.phone ?? "—" },
                  { label: ct("Address"), value: [agency.addressLine, agency.city, agency.country].filter(Boolean).join(", ") || "—" },
                  { label: ct("Billing"), value: [agency.billingName, agency.billingEmail, agency.billingTaxId].filter(Boolean).join(" · ") || "—" },
                  { label: ct("Notes"), value: agency.notes ?? "—" },
                ]}
              />
            </Card>
          )}

          <section id="agency-cases"><Card>
            <CardHeader title={ct("Recent applications")} actions={<Link href={`/admin/applications?agency=${id}`} className="btn-secondary btn-sm">{ct("View all")} <span className="directional-arrow" aria-hidden>→</span></Link>} />
            {apps.rows.length === 0 ? (
              <p className="px-4 py-8 text-center text-base text-slate-500">{ct("No applications yet.")}</p>
            ) : (
              <TableWrap>
                <thead className="border-b border-slate-100 bg-ivory-50/60">
                  <tr>
                    <th className="th">{ct("Reference")}</th>
                    <th className="th">{ct("Visa")}</th>
                    <th className="th">{ct("Fee")}</th>
                    <th className="th">{ct("Status")}</th>
                    <th className="th">{ct("Created")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {apps.rows.slice(0, 8).map((r) => (
                    <tr key={r.app.id} className="tr-hover">
                      <td className="td">
                        <Link href={`/admin/applications/${r.app.id}`} className="font-semibold text-navy-900 hover:underline">
                          {r.app.reference}
                        </Link>
                      </td>
                      <td className="td">{r.app.countryName} · {r.app.visaTypeName}</td>
                      <td className="td tabular-nums">{formatAmount(r.app.fee, "DZD", uiLocale)}</td>
                      <td className="td"><StatusBadge code={r.statusCode} name={r.statusName} /></td>
                      <td className="td whitespace-nowrap text-xs text-slate-500">{formatDateTime(r.app.createdAt, uiLocale)}</td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card></section>
        </div>

        <div className="space-y-4">
          {canAdjust ? (
            <Card>
              <CardHeader title={ct("Wallet adjustment")} subtitle={<>{ct("Current balance")} <bdi dir="ltr">{formatAmount(balance.balance, "DZD", uiLocale)}</bdi>. DZD only. {ct("Every adjustment is logged.")}</>} />
              <WalletAdjustmentForm agencies={[{id:agency.id,name:agency.tradingName??agency.legalName,balance:balance.balance}]} back={`/admin/agencies/${id}`} locale={uiLocale}/>
            </Card>
          ) : null}

          {canUsers && agencyUsers.length === 0 ? (
            <Card>
              <CardHeader title={ct("Add agency user")} subtitle={ct("Agency Admin chooses password directly.")} />
              <form action={createUserAction} className="space-y-4 px-4 py-4">
                <input type="hidden" name="back" value={`/admin/agencies/${id}`} />
                <input type="hidden" name="agencyId" value={id} />
                <div>
                  <label className="label" htmlFor="u-name">{ct("Full name")} *</label>
                  <input id="u-name" name="name" required className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="u-email">{ct("Email")} *</label>
                  <input id="u-email" name="email" type="email" required maxLength={254} className="input" dir="ltr" />
                </div>
                <div>
                  <label className="label" htmlFor="u-role">{ct("Role")} *</label>
                  <select id="u-role" name="role" required className="input" defaultValue="AGENCY_USER">
                    {staff.role === "SUPER_ADMIN" ? <option value="AGENCY_ADMIN">{ct("Agency Admin")}</option> : null}
                    <option value="AGENCY_USER">{ct("Agency User")}</option>
                  </select>
                </div>
                <PasswordField
                  id="u-password"
                  name="password"
                  label={`${ct("Temporary password")} (min 10 chars)`}
                  required
                  hint={ct("At least 10 characters. The user must change it at first sign-in.")}
                  showLabel={ct("Show")}
                  hideLabel={ct("Hide")}
                />
                <SubmitButton className="btn-secondary w-full" pendingLabel={ct("Creating…")}>{ct("Create user")}</SubmitButton>
              </form>
            </Card>
          ) : null}

          <section id="agency-members"><Card>
            <CardHeader title={ct("Agency users")} />
            <ul className="divide-y divide-slate-100 px-4">
              {agencyUsers.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-navy-900">{u.name}</p>
                    <p className="truncate text-xs text-slate-400" dir="ltr">{u.email}</p>
                  </div>
                  <div className="text-right">
                    <span className="badge bg-navy-900/5 text-navy-800">{businessLabel(u.role, uiLocale)}</span>
                    <span className={`mt-1 block text-xs ${u.status === "ACTIVE" ? "text-emerald-600" : "text-red-500"}`}>{u.status}</span>
                  </div>
                </li>
              ))}
              {agencyUsers.length === 0 ? <li className="py-6 text-center text-base text-slate-500">{ct("No users yet.")}</li> : null}
            </ul>
          </Card></section>
        </div>
      </div>

      <div className="mt-6">
        <section id="agency-ledger"><Card>
          <CardHeader title={ct("Transaction ledger")} subtitle={ct("Immutable wallet history for this agency. DZD only.")} />
          <TableWrap>
            <thead className="border-b border-slate-100 bg-ivory-50/60">
              <tr>
                <th className="th">{ct("Reference")}</th>
                <th className="th">{ct("Date")}</th>
                <th className="th">{ct("Type")}</th>
                <th className="th">{ct("Amount")}</th>
                <th className="th">{ct("Balance before → after")}</th>
                <th className="th">{ct("Application")}</th>
                <th className="th">{ct("Reason")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {txs.length === 0 ? (
                <tr><td colSpan={7} className="td py-8 text-center text-slate-500">{ct("No transactions yet.")}</td></tr>
              ) : (
                txs.map(({ tx, applicationReference, topupRequestId, topupReference }) => (
                  <tr key={tx.id} className="tr-hover">
                    <td className="td whitespace-nowrap text-xs font-mono">{tx.reference ?? tx.id.slice(0, 8)}{topupRequestId?<Link href={`/api/topups/${topupRequestId}/proof`} className="mt-1 block underline">{topupReference} · {ct("View receipt")}</Link>:null}</td>
                    <td className="td whitespace-nowrap text-xs">{formatDateTime(tx.createdAt, uiLocale)}</td>
                    <td className="td">
                      <span className={`badge ${tx.type === "CREDIT" ? "bg-emerald-100 text-emerald-800" : tx.type === "DEBIT" ? "bg-red-100 text-red-700" : "bg-navy-900/5 text-navy-800"}`}>
                        {businessLabel(tx.type, uiLocale)}
                      </span>
                    </td>
                    <td className={`td whitespace-nowrap tabular-nums font-semibold ${Number(tx.balanceAfter) >= Number(tx.balanceBefore) ? "text-emerald-700" : "text-red-700"}`}>
                      {Number(tx.balanceAfter) >= Number(tx.balanceBefore) ? "+" : "-"}{formatAmount(tx.amount, "DZD", uiLocale)}
                    </td>
                    <td className="td whitespace-nowrap tabular-nums text-xs">
                      {formatAmount(tx.balanceBefore, "DZD", uiLocale)} → {formatAmount(tx.balanceAfter, "DZD", uiLocale)}
                    </td>
                    <td className="td text-xs">
                      {applicationReference ? (
                        tx.applicationId ? (
                          <Link href={`/admin/applications/${tx.applicationId}`} className="text-navy-800 hover:underline">{applicationReference}</Link>
                        ) : applicationReference
                      ) : "—"}
                    </td>
                    <td className="td max-w-[240px] truncate text-xs" title={tx.reason}>{tx.reason}</td>
                  </tr>
                ))
              )}
            </tbody>
          </TableWrap>
        </Card></section>
      </div>
      {closure?<AgencyClosureForm summary={closure} locale={uiLocale} executionAllowed={closureExecutionAllowed}/>:null}
    </div>
  );
}
