import "./operations.css";
import { agencyPrimaryLabel } from "@/lib/agency-display";
import { StaffDocumentViewer, StaffDocumentActions } from "@/components/staff-document-viewer";
import { businessLabel, businessReason } from "@/lib/business-labels";
import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { listBillingAgencies, listWalletTransactions, totalWalletBalance } from "@/lib/queries";
import { flashFrom } from "@/lib/action-helpers";
import { WalletAdjustmentForm } from "@/components/wallet-adjustment-form";
import { formatAmount, formatDateTime } from "@/lib/format";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { FilterBar, Pagination } from "@/components/app-widgets";
import { TopupProcessForm } from "@/components/topup";
import { processTopupAction } from "@/app/actions/topup";
import { listTopupRequests } from "@/lib/topup";
import { listBankAccounts } from "@/lib/bank-accounts";
import { BankAccountsAdmin } from "@/components/bank-accounts";
import { agencyClosureCopy } from "@/lib/agency-closure-copy";

import { EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AdminBillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const staff = await pageUser();
  const uiLocale = await getUiLocale();
  const ct = contentT(uiLocale);
  const closureCopy = agencyClosureCopy(uiLocale);
  if (!hasPermission(staff, "wallet.view.all")) {
    return (
      <>
        <PageHeader title={ct("Wallets & Billing")} />
        <div className="card"><EmptyState title={ct("Not authorized")} /></div>
      </>
    );
  }
  const flash = flashFrom(sp);
  const agencyFilter = typeof sp.agency === "string" ? sp.agency : undefined;
  const page = Number(sp.page ?? "1") || 1;
  // A pending request from a financial alert may have fallen beyond the first
  // 50 rows. Preserve the access policy and pending filter when prioritizing it.
  const focusId = typeof sp.topup === "string" && hasPermission(staff, "wallet.adjust") &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(sp.topup) ? sp.topup : undefined;
  const [txs, agencies, topups, totalBalance, bankAccounts] = await Promise.all([
    listWalletTransactions({ agencyId: agencyFilter, page }),
    listBillingAgencies(),
    listTopupRequests({ status: "PENDING", limit: 50, focusId }),
    totalWalletBalance(),
    staff.role === "SUPER_ADMIN" ? listBankAccounts(staff) : Promise.resolve([]),
  ]);
  const canAdjust = hasPermission(staff,"wallet.adjust");

  const receiptFiles = [...new Map<string,import("@/components/staff-document-viewer").StaffPreviewFile>([
    ...topups.filter(t=>t.proofFilename).map(t=>[t.id,{id:t.id,name:t.proofFilename!,mime:null,scope:t.id,agency:t.agencyName??undefined,href:`/api/topups/${t.id}/proof`}] as const),
    ...txs.rows.flatMap(({topupRequestId,topupReference,agencyName})=>topupRequestId?[[topupRequestId,{id:topupRequestId,name:topupReference??topupRequestId,mime:null,scope:topupRequestId,reference:topupReference??undefined,agency:agencyName??undefined,href:`/api/topups/${topupRequestId}/proof`}] as const]:[]),
  ]).values()];
  const labels = {
    fr: { banks:"Comptes bancaires", proof:"Justificatif joint", missing:"Justificatif manquant", all:"Toutes les agences", limit:"Les 50 premières demandes sont affichées.", scope:"Ce filtre concerne uniquement les opérations du registre.", queue:"Ouvrez la demande pour vérifier le justificatif, le montant et la référence." },
    en: { banks:"Bank accounts", proof:"Proof attached", missing:"Proof missing", all:"All agencies", limit:"The first 50 requests are shown.", scope:"This filter only applies to ledger entries.", queue:"Open a request to review the proof, amount and reference." },
    ar: { banks:"الحسابات البنكية", proof:"الإثبات مرفق", missing:"الإثبات مفقود", all:"جميع الوكالات", limit:"تظهر أول 50 طلبًا.", scope:"ينطبق هذا الفلتر على سجل العمليات فقط.", queue:"افتح الطلب لمراجعة إثبات التحويل والمبلغ والمرجع." },
  }[uiLocale];
  return (
    <StaffDocumentViewer locale={uiLocale} files={receiptFiles}>
      <div className="ops-records" dir={uiLocale === "ar" ? "rtl" : "ltr"}>
      <PageHeader title={ct("Wallets & Billing")} />
      <Flash {...flash} />
      <nav className="ops-index" aria-label={ct("Wallets & Billing")}>
        <a href="#requests">{ct("Pending top-up requests")} <bdi>{topups.length}{topups.length===50?"+":""}</bdi></a>
        <a href="#ledger">{ct("Transaction ledger")}</a>
        {canAdjust && <a href="#adjust">{ct("Manual wallet adjustment")}</a>}
        {staff.role==="SUPER_ADMIN" && <a href="#accounts">{labels.banks}</a>}
      </nav>
      <div className="ops-scope">
        {hasPermission(staff, "agencies.view") ? <Link href="/admin/agencies">{ct("Agencies")} · <bdi>{agencies.length}</bdi></Link> : <span>{ct("Agencies")} · <bdi>{agencies.length}</bdi></span>}
        <span>{ct("Combined balances")} · <strong><bdi dir="ltr">{formatAmount(totalBalance, "DZD", uiLocale)}</bdi></strong></span>
      </div>
      <section id="requests" className="ops-section">
        <h2>{ct("Pending top-up requests")} <span> · {labels.all}</span></h2>
        {topups.length>0 && <p className="ops-note">{labels.queue} {topups.length===50?labels.limit:""}</p>}
        {topups.length === 0 ? (
          <div className="card">
            <EmptyState title={ct("No pending top-up requests.")} />
          </div>
        ) : (
          <div className="ops-queue">
            {topups.map((t) => (
              <details key={t.id} className="ops-disclosure" open={focusId === t.id || undefined}>
                <summary>
                  <span className="ops-subject">
                    <strong><bdi>{t.agencyName?.trim() || t.agencyId}</bdi></strong>
                    <bdi dir="ltr">{t.reference}</bdi>
                  </span>
                  <span className="ops-state" data-open={!t.proofFilename || t.agencyStatus==="CLOSED"}>
                    {t.agencyStatus==="CLOSED"?closureCopy("closedLabel"):t.proofFilename?labels.proof:labels.missing}
                  </span>
                  <span className="ops-date">{formatDateTime(t.createdAt, uiLocale)}</span>
                  <strong className="ops-number"><bdi dir="ltr">{formatAmount(t.amount, "DZD", uiLocale)}</bdi></strong>
                </summary>
                <div id={`topup-${t.id}`} className="ops-expanded" tabIndex={-1}>
                  <div className="ops-ref">
                    {hasPermission(staff,"agencies.view")?<Link href={`/admin/agencies/${t.agencyId}`} className="underline"><bdi>{t.agencyName?.trim() || t.agencyId}</bdi></Link>:<bdi>{t.agencyName?.trim() || t.agencyId}</bdi>}
                    <span>{ct("Reference")} · <bdi dir="ltr">{t.reference}</bdi></span>
                    {t.note ? <p dir="auto">{t.note}</p> : null}
                    {t.proofFilename ? <StaffDocumentActions id={t.id} previewLabel={ct("View receipt")}/> : <p className="text-base text-red-700">{ct("A receipt is required before approval. Reject this request with instructions to send a new request and receipt.")}</p>}
                  </div>
                {t.agencyStatus === 'CLOSED' ? (
                  <div className="mt-4 space-y-2 text-base text-slate-600">
                    <p>{closureCopy('closed')}</p>
                    <p>{closureCopy('PENDING_TOPUPS')}</p>
                    <p>{ct('Current balance')} : <bdi dir="ltr">{formatAmount(t.agencyBalance, 'DZD', uiLocale)}</bdi></p>
                  </div>
                ) : canAdjust ? (
                  <div className="mt-4 max-w-2xl">
                    <TopupProcessForm
                      action={processTopupAction}
                      back="/admin/billing"
                      requestId={t.id}
                      proofAvailable={Boolean(t.proofFilename)}
                      requestedAmount={t.amount}
                      agencyBalance={t.agencyBalance}
                      locale={uiLocale}
                      copy={{
                        amountLabel: ct("Amount to fund (DZD)"),
                        amountPlaceholder: "50000",
                        noteLabel: ct("Optional note (payment reference, transfer date…)"),
                        notePlaceholder: ct("e.g. bank transfer received 23 Sep"),
                        submit: ct("Credit and close"),
                        sending: ct("Sending…"),
                        resultingBalance: ct("Resulting balance"),
                        currentBalance: ct("Current balance"),
                        creditLabel: ct("Credit wallet"),
                        rejectLabel: ct("Reject request"),
                        reasonLabel: ct("Reason (sent to the agency)"),
                        reasonPlaceholder: ct("e.g. bank transfer received 23 Sep"),
                        confirmCredit: ct("Credit and close"),
                        confirmReject: ct("Confirm rejection"),
                        processing: ct("Processing…"),
                        requestedAmount: ct("Requested amount (DZD)"),
                        creditedAmount: ct("Amount to fund (DZD)"),
                        maxNote: ct("Credit amounts above the requested value are not allowed — use a manual adjustment instead."),
                      }}
                    />
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">{ct("Only SUPER_ADMIN, ADMIN or ACCOUNTING may process top-ups.")}</p>
                )}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
      <section id="ledger" className="ops-section">
        <h2>{ct("Transaction ledger")} <span> · <bdi>{txs.total}</bdi></span></h2>
        <p className="ops-note">{labels.scope}</p>
        <FilterBar key={agencyFilter ?? ""}
          locale={uiLocale}
          action="/admin/billing"
          fields={[
            {
              name: "agency",
              label: ct("Agency"),
              type: "select",
              value: agencyFilter,
              options: agencies.map((a) => ({ value: a.agency.id, label: agencyPrimaryLabel(a.agency) })),
            },
          ]}
        />

        {txs.rows.length === 0 ? (
          <div className="card"><EmptyState title={ct("No transactions found")} /></div>
        ) : (
          <>
            <TableWrap>
              <thead className="border-b border-slate-100 bg-ivory-50/60">
                <tr>
                  <th className="th">{ct("Reference")}</th>
                  <th className="th">{ct("Date")}</th>
                  <th className="th">{ct("Agency")}</th>
                  <th className="th">{ct("Type")}</th>
                  <th className="th">{ct("Amount")}</th>
                  <th className="th">{ct("Balance before → after")}</th>
                  <th className="th">{ct("Application")}</th>
                  <th className="th">{ct("Reason")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {txs.rows.map(({ tx, agencyName, applicationReference, topupRequestId, topupReference }) => (
                  <tr key={tx.id} className="tr-hover">
                    <td className="td whitespace-nowrap text-sm"><bdi dir="ltr">{tx.reference ?? tx.id.slice(0, 8)}</bdi>{topupRequestId?<div className="mt-1"><bdi>{topupReference}</bdi><StaffDocumentActions id={topupRequestId}/></div>:null}</td>
                    <td className="td whitespace-nowrap text-xs">{formatDateTime(tx.createdAt, uiLocale)}</td>
                    <td className="td max-w-[220px] break-words">
                      <Link href={`/admin/agencies/${tx.agencyId}`} className="text-navy-800 hover:underline">
                        {agencyName}
                      </Link>
                    </td>
                    <td className="td">
                      <span className={`badge ${tx.type === "CREDIT" || tx.type === "COMMERCIAL_DISCOUNT" ? "bg-emerald-100 text-emerald-800" : tx.type === "DEBIT" || tx.type === "COMMERCIAL_SURCHARGE" ? "bg-red-100 text-red-700" : "bg-navy-900/5 text-navy-800"}`}>
                        {businessLabel(tx.type, uiLocale)}
                      </span>
                    </td>
                    <td className={`td whitespace-nowrap font-semibold tabular-nums ${tx.type === "CREDIT" || tx.type === "COMMERCIAL_DISCOUNT" ? "text-emerald-700" : "text-red-700"}`}>
                      <bdi dir="ltr">{tx.type === "CREDIT" || tx.type === "COMMERCIAL_DISCOUNT" ? "+" : "−"}{formatAmount(tx.amount, "DZD", uiLocale)}</bdi>
                    </td>
                    <td className="td whitespace-nowrap tabular-nums text-sm"><bdi dir="ltr">
                      {formatAmount(tx.balanceBefore, "DZD", uiLocale)} → {formatAmount(tx.balanceAfter, "DZD", uiLocale)}</bdi>
                    </td>
                    <td className="td text-xs">
                      {tx.applicationId && applicationReference ? (
                        <Link href={`/admin/applications/${tx.applicationId}`} className="text-navy-800 hover:underline">
                          {applicationReference}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="td min-w-[160px] max-w-[260px] whitespace-normal break-words text-sm text-slate-600" title={businessReason(tx.reason, tx.type, applicationReference, uiLocale)}>{businessReason(tx.reason, tx.type, applicationReference, uiLocale)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pagination locale={uiLocale} page={txs.page} pageCount={txs.pageCount} total={txs.total} basePath="/admin/billing" query={{ agency: agencyFilter }} />
          </>
        )}
      </section>
      {canAdjust ? (
        <div id="adjust" className="ops-section">
          <h2 className="mb-4 font-serif text-lg text-navy-900">{ct("Manual wallet adjustment")}</h2>
          <WalletAdjustmentForm agencies={agencies.map(({agency})=>({id:agency.id,name:agencyPrimaryLabel(agency),balance:agency.balance}))} back="/admin/billing" locale={uiLocale}/>
        </div>
      ) : null}
      {staff.role === "SUPER_ADMIN" ? <section id="accounts" className="ops-section"><BankAccountsAdmin accounts={bankAccounts} locale={uiLocale} /></section> : null}
      </div>
    </StaffDocumentViewer>
  );
}
