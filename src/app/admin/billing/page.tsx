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

import { EmptyState, Flash, PageHeader, StatCard, TableWrap } from "@/components/ui";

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
  const [txs, agencies, topups, totalBalance, bankAccounts] = await Promise.all([
    listWalletTransactions({ agencyId: agencyFilter, page }),
    listBillingAgencies(),
    listTopupRequests({ status: "PENDING", limit: 50 }),
    totalWalletBalance(),
    staff.role === "SUPER_ADMIN" ? listBankAccounts(staff) : Promise.resolve([]),
  ]);
  const canAdjust = hasPermission(staff,"wallet.adjust");

  const receiptFiles = [...new Map<string,import("@/components/staff-document-viewer").StaffPreviewFile>([
    ...topups.filter(t=>t.proofFilename).map(t=>[t.id,{id:t.id,name:t.proofFilename!,mime:null,scope:t.id,agency:t.agencyName??undefined,href:`/api/topups/${t.id}/proof`}] as const),
    ...txs.rows.flatMap(({topupRequestId,topupReference,agencyName})=>topupRequestId?[[topupRequestId,{id:topupRequestId,name:topupReference??topupRequestId,mime:null,scope:topupRequestId,reference:topupReference??undefined,agency:agencyName??undefined,href:`/api/topups/${topupRequestId}/proof`}] as const]:[]),
  ]).values()];
  return (
    <StaffDocumentViewer locale={uiLocale} files={receiptFiles}>
      <PageHeader title={ct("Wallets & Billing")} subtitle={ct("Prepaid agency wallets. No online gateway — balances are funded manually and every movement is a ledger entry. DZD only.")} />
      <Flash {...flash} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={ct("Agencies")} value={agencies.length} href="/admin/agencies" />
        <StatCard label={ct("Combined balances")} value={formatAmount(totalBalance, "DZD", uiLocale)} tone="gold" />
        <StatCard label={ct("Ledger entries")} value={txs.total} />
        <StatCard label={ct("Pending top-up requests")} value={topups.length} tone="gold" />
      </div>

      {staff.role === "SUPER_ADMIN" ? <BankAccountsAdmin accounts={bankAccounts} locale={uiLocale} /> : null}

      <div className="mt-8">
        <h2 className="mb-1 font-serif text-lg text-navy-900">{ct("Pending top-up requests")}</h2>
        <p className="mb-4 max-w-3xl text-base text-slate-500">
          {ct("The ledger entry is created by the normal wallet credit: no money is invented here.")}
        </p>
        {topups.length === 0 ? (
          <div className="card">
            <EmptyState title={ct("No pending top-up requests.")} />
          </div>
        ) : (
          <div className="space-y-4">
            {topups.map((t) => (
              <div key={t.id} id={`topup-${t.id}`} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-slate-500">{t.reference}</p>
                    <p className="text-base font-semibold text-navy-900">
                      <Link href={`/admin/agencies/${t.agencyId}`} className="hover:underline">
                        {t.agencyName}
                      </Link>{" "}
                      · <bdi dir="ltr">{formatAmount(t.amount, "DZD", uiLocale)}</bdi>
                    </p>
                    {t.note ? <p className="mt-1 text-xs text-slate-500">{t.note}</p> : null}
                    {t.proofFilename ? <StaffDocumentActions id={t.id} previewLabel={ct("View receipt")}/> : <p className="text-base text-red-700">{ct("A receipt is required before approval. Reject this request with instructions to send a new request and receipt.")}</p>}
                  </div>
                  <p className="text-xs text-slate-400">{formatDateTime(t.createdAt, uiLocale)}</p>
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
            ))}
          </div>
        )}
      </div>

      <div className="mt-6">
        <FilterBar
          locale={uiLocale}
          action="/admin/billing"
          fields={[
            {
              name: "agency",
              label: ct("Agency"),
              type: "select",
              value: agencyFilter,
              options: agencies.map((a) => ({ value: a.agency.id, label: a.agency.tradingName ?? a.agency.legalName })),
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
                    <td className="td whitespace-nowrap text-xs font-mono">{tx.reference ?? tx.id.slice(0, 8)}{topupRequestId?<div className="mt-1"><bdi>{topupReference}</bdi><StaffDocumentActions id={topupRequestId}/></div>:null}</td>
                    <td className="td whitespace-nowrap text-xs">{formatDateTime(tx.createdAt, uiLocale)}</td>
                    <td className="td max-w-[160px] truncate">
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
                      {tx.type === "CREDIT" || tx.type === "COMMERCIAL_DISCOUNT" ? "+" : "−"}{formatAmount(tx.amount, "DZD", uiLocale)}
                    </td>
                    <td className="td whitespace-nowrap tabular-nums text-xs">
                      {formatAmount(tx.balanceBefore, "DZD", uiLocale)} → {formatAmount(tx.balanceAfter, "DZD", uiLocale)}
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
                    <td className="td max-w-[260px] truncate text-xs text-slate-500" title={businessReason(tx.reason, tx.type, applicationReference, uiLocale)}>{businessReason(tx.reason, tx.type, applicationReference, uiLocale)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pagination locale={uiLocale} page={txs.page} pageCount={txs.pageCount} total={txs.total} basePath="/admin/billing" query={{ agency: agencyFilter }} />
          </>
        )}
      </div>

      {canAdjust ? (
        <div className="mt-8">
          <h2 className="mb-4 font-serif text-lg text-navy-900">{ct("Manual wallet adjustment")}</h2>
          <WalletAdjustmentForm agencies={agencies.map(({agency})=>({id:agency.id,name:agency.tradingName??agency.legalName,balance:agency.balance}))} back="/admin/billing" locale={uiLocale}/>
        </div>
      ) : null}
    </StaffDocumentViewer>
  );
}
