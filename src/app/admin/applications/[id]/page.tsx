import { criteria, desk } from "../desk";
import "../operations.css";
import { ReplacementReason } from "@/components/replacement-reason";
import { StaffDocumentViewer, StaffDocumentActions, StaffPreviewButton, type StaffPreviewFile } from "@/components/staff-document-viewer";
import { CancellationActions, CancellationPanel } from "@/components/cancellation-panel";
import { listApplicationCancellations } from "@/lib/application-cancellations";
import { configName } from "@/lib/config-localization";
import { ReconciliationWarning } from "@/components/reconciliation-warning";
import { businessLabel } from "@/lib/business-labels";
import Link from "next/link";
import {groupEnabled} from "@/lib/group-policy";
import {hubEnabled} from "@/lib/traveller-hub-policy";
import {pool} from "@/lib/db";
import {qualifiedTable as qt} from "@/lib/database-schema";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { confirmedFilingAtSql, filingHistoryIdSql, filingCopy } from "@/lib/filing-confirmation";
import { getApplicationDetail, getEmbassyApplicability } from "@/lib/queries";
import {
  allowedNextStatuses,
  decisionOutcomesForStatus,
  getChecklist,
  getDecisionDocuments,
  getStatusHistory,
} from "@/lib/applications";
import { groupDocumentsForDisplay, listApplicantsForApplication, listDocumentsForApplication } from "@/lib/documents";
import { listAgencyRequestableDocumentTypes, listDocumentRequests } from "@/lib/document-requests";
import { findTransactionByApplication, getBalance } from "@/lib/wallet";
import { listCommunications } from "@/lib/queries";
import { flashFrom } from "@/lib/action-helpers";
import { getUiLocale, localizedStatusName, localizedDocTypeName, localizedDocStatus } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { countryName } from "@/lib/country-names";
import { formatAmount, formatDateTime } from "@/lib/format";
import { nationalityLabel } from "@/lib/nationalities";
import { OVERRIDE_ROLES } from "@/lib/types";
import { staffDirectory } from "@/app/actions/communications";
import {
  assignOfficerAction,
  changeStatusAction,
  confirmFilingAction,
  recordDecisionAction,
  updateInternalNotesAction,
} from "@/app/actions/applications";
import { requestAdditionalDocumentAction, requestReplacementAction, reviewDocumentAction } from "@/app/actions/documents";
import { ConfirmButton, SubmitButton } from "@/components/forms";
import { StaffUploadForm } from "@/components/staff-upload-form";
import { Card, CardHeader, Flash, PageHeader, Tabs } from "@/components/ui";
import { PriorityBadge, StatusBadge } from "@/components/badges";
import {
  ActivityTimeline,
  CommunicationsPanel,
  PriceAdjustmentHistory,
} from "@/components/application-detail";
import { getApplicationPricing } from "@/lib/price-adjustments";
import { applyPriceAdjustmentAction } from "@/app/actions/pricing";

export const dynamic = "force-dynamic";

const TABS = [
  { id: "overview", label: "Dossier" },
  { id: "documents", label: "Documents" },
  { id: "billing", label: "Billing" },
  { id: "communications", label: "Communications" },
  { id: "activity", label: "Activity" },
];

export default async function AdminApplicationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" && TABS.some((t) => t.id === sp.tab) ? sp.tab : "overview";
  const user = await pageUser();
  const detail = await getApplicationDetail(id, user);
  if (!detail) notFound();
  const app = detail.app;
  const groupRef=groupEnabled()&&hasPermission(user,"applications.view.all")&&hasPermission(user,"applicants.view.all")?(await pool.query<{group_id:string}>(`select group_id from ${qt("visa_request_group_members")} where application_id=$1 and agency_id=$2 limit 1`,[app.id,app.agencyId])).rows[0]?.group_id:null;
  const cancellations = await listApplicationCancellations(id,user);

  const canAdjustPrice = hasPermission(user, "applications.pricing.adjust");
  const idempotencyKey = `adj-${id}-${Math.random().toString(36).slice(2, 14)}`;

  const back = `/admin/applications/${id}`;
  const [applicants, docs, checklist, history, messages, charge, nextStatuses, officers, decisionDocs, pricing, docRequests] =
    await Promise.all([
      listApplicantsForApplication(id),
      listDocumentsForApplication(id),
      getChecklist(id),
      getStatusHistory(id),
      listCommunications(id, user,sp.messagesBefore),
      findTransactionByApplication(id),
      allowedNextStatuses(app.statusId, user.role),
      hasPermission(user, "applications.assign") ? staffDirectory() : Promise.resolve([]),
      getDecisionDocuments(id),
      getApplicationPricing(id),
      listDocumentRequests(id),
    ]);

  // §"ADDITIONAL from configured types": staff may request any active, configured
  // document an agency is able to provide — not only the items already on this
  // checklist. Staff-issued artifacts (decision documents) are excluded by the
  // catalogue itself (document_types.agency_uploadable).
  const requestableTypes = await listAgencyRequestableDocumentTypes();
  // Types already on this checklist are handled by "Request replacement" on the
  // requirement row — offering them again would create a duplicate requirement.
  // When nothing is left, the panel explains that instead of showing an empty
  // dropdown (no dead ends, §"helpful empty states").
  const availableRequestableTypes = requestableTypes.filter(
    (t) => !checklist.some((c) => c.documentTypeId === t.id),
  );

  // Every uploaded document must be reachable from this page: rows that are not
  // linked to a checklist requirement of this application are listed separately
  // instead of disappearing (regression: the agency fulfilled a request and staff
  // could not see or preview the new version).
  const documentGroups = groupDocumentsForDisplay(checklist, docs);

  // §18 — the embassy stage is only offered when the programme uses it.
  const embassyApplicability = await getEmbassyApplicability(app.visaTypeId,app.visaRuleSnapshot);
  const selectableStatuses = nextStatuses.filter(
    (s) =>
      !["APPROVED", "REJECTED"].includes(s.status.code) &&
      !(
        embassyApplicability === "NOT_APPLICABLE" &&
        ["EMBASSY_SENT", "EMBASSY_SUBMISSION"].includes(s.status.code)
      ),
  );
  const allowedDecisionOutcomes = embassyApplicability === "APPLICABLE" && detail.statusCode !== "EMBASSY_SENT" ? [] : decisionOutcomesForStatus(detail.statusCode);
  const isClosed = ["APPROVED", "REJECTED", "CANCELLED", "COMPLETED", "REFUSED"].includes(detail.statusCode);
  const canStatusChange = hasPermission(user, "applications.status.change");
  const cancellationWallet = app.submittedAt && !isClosed && canStatusChange && canAdjustPrice ? await getBalance(app.agencyId) : null;
  const canReview = hasPermission(user, "applications.review");
  const _canOverride = hasPermission(user, "applications.submit.override") && OVERRIDE_ROLES.includes(user.role);
  const flash = flashFrom(sp);
  const uiLocale = await getUiLocale();
  const ct = contentT(uiLocale);
  const visaDisplayName = configName({ name: app.visaTypeName, nameFr: detail.visaNameFr, nameAr: detail.visaNameAr }, uiLocale);
  const applicant = applicants[0];
  const openRequests = docRequests.filter((r) => r.req.status === "OPEN");

  const filingText = filingCopy[uiLocale];
  const embassyOption = selectableStatuses.some(s => ["EMBASSY_SENT", "EMBASSY_SUBMISSION"].includes(s.status.code));
  const filing = canStatusChange && !user.agencyId && hasPermission(user, "applications.view.all") && app.submittedAt &&
    detail.statusCode === "IN_PROCESS" && embassyApplicability !== "APPLICABLE"
    ? (await pool.query<{ confirmed_at: Date | null; history_id: string | null }>(
        `select ${confirmedFilingAtSql()} as confirmed_at, ${filingHistoryIdSql()} as history_id
         from ${qt("applications")} a where a.id=$1 and a.agency_id=$2 and a.status_id=$3`,
        [app.id, app.agencyId, app.statusId])).rows[0] : null;
  const offerFiling = filing && !filing.confirmed_at && !openRequests.length && !cancellations.some(r => r.status === "PENDING");
  const canWorkspaceReview=canReview&&hasPermission(user,"documents.review")&&!isClosed&&!user.agencyId;
  const canRequest = !isClosed && !user.agencyId && hasPermission(user,"documents.review");
  const t = desk[uiLocale];
  const carry = criteria(sp);
  const sticky = carry ? "&"+carry : "";
  const returnTo = "/admin/applications"+(carry ? "?"+carry : "");
  // Only current versions requiring a decision. Previous uploads are available for comparison.
  const pending = checklist.flatMap(item=>{
    const row = documentGroups.byItem.get(item.id)?.[0];
    return row && !row.documentTypeCode.startsWith("DECISION_") &&
      ["UPLOADED","UNDER_REVIEW"].includes(row.doc.status) &&
      !openRequests.some(r=>r.req.documentTypeId===item.documentTypeId) ? [row.doc] : [];
  });
  const orderedDocs=[...checklist.flatMap(item=>documentGroups.byItem.get(item.id)??[]),...documentGroups.unassigned];
  const duplicates=new Map<string,number>();
  for(const {doc} of docs)if(doc.sha256)duplicates.set(doc.sha256,(duplicates.get(doc.sha256)??0)+1);
  const previewFiles:StaffPreviewFile[] = [...new Map<string,StaffPreviewFile>([
    ...(tab==="documents"?orderedDocs:[]).map(({doc,documentTypeName,documentTypeCode,applicantName})=>{
      const item=checklist.find(c=>c.id===doc.checklistItemId);
      const current=item?documentGroups.byItem.get(item.id)?.[0]?.doc.id===doc.id:undefined;
      const traveller=doc.applicantId?applicants.find(a=>a.id===doc.applicantId):applicants.length===1?applicants[0]:undefined;
      const passport=/^PASSPORT(?:_|$)/i.test(documentTypeCode)&&traveller?{number:traveller.passportNumber,expiry:traveller.passportExpiryDate}:undefined;
      const review=canWorkspaceReview&&item&&current&&!documentTypeCode.startsWith("DECISION_")?{
        applicationId:app.id,checklistItemId:item.id,version:doc.version,updatedAt:doc.updatedAt.toISOString(),
        canAccept:doc.status!=="ACCEPTED",
        canReplace:requestableTypes.some(t=>t.id===item.documentTypeId)&&!openRequests.some(r=>r.req.documentTypeId===item.documentTypeId),
      }:undefined;
      return [doc.id,{id:doc.id,name:doc.originalFilename,mime:doc.mimeType,label:localizedDocTypeName(documentTypeCode,documentTypeName,uiLocale),
        scope:app.id,reference:app.reference,subject:traveller?.fullName??applicantName??(traveller?[traveller.firstName,traveller.lastName].join(" "):undefined),
        agency:detail.agencyName??undefined,version:doc.version,date:formatDateTime(doc.createdAt,uiLocale),status:doc.status,statusLabel:localizedDocStatus(doc.status,uiLocale,doc.status),
        sizeBytes:doc.sizeBytes,typeCode:documentTypeCode,family:item?.id,current,duplicateCount:doc.sha256?duplicates.get(doc.sha256):undefined,review,passport}] as const;
    }),
    ...(tab==="overview"&&canReview?decisionDocs:[]).map(d=>[d.id,{id:d.id,name:d.originalFilename,mime:d.mimeType,label:localizedDocTypeName(d.typeCode,d.typeName,uiLocale),scope:app.id,reference:app.reference,agency:detail.agencyName??undefined}] as const),
  ]).values()];
  return (
    <StaffDocumentViewer locale={uiLocale} files={previewFiles}>
      <div className="ops-detail" dir={uiLocale==="ar"?"rtl":"ltr"}>
      <PageHeader
        title={countryName({ name: app.countryName, iso2: detail.countryIso2 }, uiLocale)}
        subtitle={`${applicant?.fullName || `${applicant?.firstName ?? ""} ${applicant?.lastName ?? ""}`.trim() || app.reference} · ${detail.agencyName ?? ""} · ${visaDisplayName} · ${app.reference}`}
        actions={
          <>
            <StatusBadge code={detail.statusCode} name={detail.statusName} />
            <PriorityBadge name={detail.priorityName} weight={detail.priorityWeight} />
            <CancellationActions id={id} rows={cancellations} eligible={Boolean(app.submittedAt) && !["APPROVED","REJECTED","CANCELLED","COMPLETED","REFUSED"].includes(detail.statusCode) && canStatusChange && canAdjustPrice} staff netPaid={pricing?.effectivePrice??null} locale={uiLocale} reference={app.reference} summary={`${applicant?.fullName || app.reference} · ${visaDisplayName}`} walletBalance={cancellationWallet?.balance??null}/>
            <Link href={returnTo} className="btn-secondary btn-sm">{uiLocale === "ar" ? "→" : "←"} {carry?t.caseBack:ct("All applications")}</Link>
          </>
        }
      />
      {groupRef?<Link href={"/admin/applications/groups?group="+encodeURIComponent(groupRef)} className="btn-secondary btn-sm">{({fr:"Voir le groupe",en:"View group",ar:"عرض المجموعة"}[uiLocale])} {uiLocale==="ar"?"←":"→"}</Link>:null}
      <ReconciliationWarning applicationId={id} user={user} locale={uiLocale}/>
      <Flash {...flash} />
      <CancellationPanel rows={cancellations} staff={true} locale={uiLocale}/>
      <Tabs tabs={TABS.map((t) => ({ ...t, label: ct(t.label), href: `${back}?tab=${t.id}${sticky}` }))} current={tab} />

      <section className="ops-next" aria-labelledby="staff-next-action">
        <h2 id="staff-next-action">{ct("Next action")}</h2>
        {isClosed ? <p>{ct("File closed.")}</p> :
          canWorkspaceReview && pending[0] ? <>
            <p>{t.openDocs} <strong>{pending.length}</strong>
              {openRequests.length>0 && <span> · {t.awaiting} {openRequests.length}</span>}
            </p>
            {tab==="documents" ?
              <StaffPreviewButton id={pending[0].id} className="btn-primary btn-sm">{t.reviewFirst}</StaffPreviewButton> :
              <Link href={`${back}?tab=documents${sticky}`} className="btn-primary btn-sm">{t.reviewFiles}</Link>}
          </> :
          openRequests.length ? <>
            <p>{ct("Waiting for agency documents")} · {openRequests.length}</p>
            <Link href={`${back}?tab=documents${sticky}#ops-requests`} className="btn-secondary btn-sm">{t.seeRequests}</Link>
          </> :
          offerFiling ? <>
            <p>{filingText.pending}</p>
            <Link href={`${back}?tab=overview${sticky}#ops-filing`} className="btn-primary btn-sm">{filingText.action}</Link>
          </> :
          canStatusChange && selectableStatuses.length ? <>
            <p>{ct("Choose the next processing step. Use Final decision to approve or refuse the application.")}</p>
            <Link href={`${back}?tab=overview${sticky}#ops-workflow`} className="btn-primary btn-sm">{ct("Workflow")}</Link>
          </> :
          canReview && allowedDecisionOutcomes.length ? <>
            <p>{ct("Record the final decision with its official approval or refusal document.")}</p>
            <Link href={`${back}?tab=overview${sticky}#ops-final`} className="btn-primary btn-sm">{ct("Final decision")}</Link>
          </> :
          <p>{ct("No further staff action is available at this stage.")}</p>
        }
      </section>

      {tab === "overview" ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <Card>
              <CardHeader title={ct("Dossier")} />
              <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 text-base">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{ct("Applicant")}</p>
                  <p className="mt-1 font-semibold text-navy-900">{applicant?.fullName || `${applicant?.firstName ?? ""} ${applicant?.lastName ?? ""}`.trim() || "—"}</p>
                  <p className="text-xs text-slate-500">{ct("Nationality")}: {applicant ? nationalityLabel(applicant.nationality, uiLocale) : "—"}</p>{hubEnabled()&&applicant?.passportExpiryDate?<p className="text-xs text-slate-500">{({fr:"Expiration du passeport (déclarée)",en:"Passport expiry (declared)",ar:"انتهاء جواز السفر (مصرح به)"}[uiLocale])}: <bdi>{new Intl.DateTimeFormat(uiLocale,{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"UTC",calendar:"gregory"}).format(new Date(String(applicant.passportExpiryDate).slice(0,10)+"T00:00:00Z"))}</bdi></p>:null}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{ct("Agency")}</p>
                  <p className="mt-1 font-semibold text-navy-900">{detail.agencyName}</p>
                  <p className="text-xs text-slate-500">{app.reference} · {formatDateTime(app.submittedAt, uiLocale)}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{ct("Destination")}</p>
                  <p className="mt-1 font-semibold text-navy-900">{countryName({ name: app.countryName, iso2: detail.countryIso2 }, uiLocale)}</p>
                  <p className="text-xs text-slate-500">{visaDisplayName} · {app.categoryName}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{ct("Fee")}</p>
                  <p className="mt-1 font-semibold tabular-nums">{formatAmount(app.fee, "DZD", uiLocale)}</p>
                  <p className="text-xs text-slate-500">{ct("Processing time")}: {app.processingMinDays}–{app.processingMaxDays} {ct("days")}</p>
                </div>
              </div>
            </Card>

            {canStatusChange ? (
              <Card>
                <CardHeader
                  title={ct("Workflow")}
                  subtitle={
                    embassyApplicability === "NOT_APPLICABLE"
                      ? ct("This programme does not use an embassy stage: process the file and record the decision.")
                      : ct("Choose the next processing step. Use Final decision to approve or refuse the application.")
                  }
                />
                {filing?.confirmed_at ? (
                  <p id="ops-filing" className="px-4 py-3 text-sm font-semibold" role="status">
                    {filingText.confirmed} · <bdi>{new Date(filing.confirmed_at).toLocaleString(uiLocale, {
                      timeZone: "Africa/Algiers", dateStyle: "medium", timeStyle: "short",
                    })}</bdi>
                  </p>
                ) : offerFiling && filing ? (
                  <form id="ops-filing" action={confirmFilingAction} className="flex flex-wrap items-center gap-4 px-4 py-3">
                    <input type="hidden" name="applicationId" value={app.id} />
                    <input type="hidden" name="historyId" value={filing.history_id ?? ""} />
                    <span className="text-sm text-slate-600">{filingText.pending}</span>
                    <ConfirmButton name="confirmFiling" value="yes" message={filingText.question} className="btn-primary btn-sm">
                      {filingText.action}
                    </ConfirmButton>
                  </form>
                ) : null}
                <form id="ops-workflow" action={changeStatusAction} className="flex flex-wrap items-end gap-4 px-4 py-4">
                  <input type="hidden" name="applicationId" value={id} />
                  <input type="hidden" name="back" value={back} />
                  <div>
                    <label className="label">{ct("Change status to")}</label>
                    <select aria-label={ct("Change status to")} name="toStatusCode" className="input w-56" required>
                      {embassyOption ? <option value="">{ct("Change status to")}</option> : null}
                      {selectableStatuses.length === 0 ? <option value="">{ct("No routine transitions available")}</option> : null}
                      {selectableStatuses.map((s) => (
                        <option key={s.status.id} value={s.status.code}>
                          {["EMBASSY_SENT", "EMBASSY_SUBMISSION"].includes(s.status.code)
                            ? filingText.embassy : localizedStatusName(s.status.code, s.status.name, uiLocale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-[220px] flex-1">
                    <label className="label">{ct("Reason (recommended)")}</label>
                    <input aria-label={ct("Reason (recommended)")} name="reason" className="input" placeholder={ct("Why is the status changing?")} />
                  </div>
                  <SubmitButton className="btn-primary" pendingLabel={ct("Updating…")}>{ct("Update status")}</SubmitButton>
                </form>
              </Card>
            ) : null}

            {canReview ? (
              <Card className="border-navy-200">
                <CardHeader title={ct("Final decision")} subtitle={ct("Record the final decision with its official approval or refusal document.")} />
                {decisionDocs.length > 0 ? (
                  <ul className="space-y-2 px-4 py-4 text-base">
                    {decisionDocs.map((d) => (
                      <li key={d.id} className="flex items-center justify-between gap-4 rounded-lg border border-slate-100 bg-ivory-50/60 px-4 py-2">
                        <div>
                          <p className="font-semibold text-navy-900">{localizedDocTypeName(d.typeCode, d.typeName, uiLocale)}</p>
                          <p className="text-xs text-slate-500">{formatDateTime(d.createdAt, uiLocale)} · {localizedDocStatus(d.status, uiLocale, d.status)}</p>
                        </div>
                        <StaffDocumentActions id={d.id}/>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-4 pt-1 text-xs text-slate-500">{ct("No decision document recorded yet.")}</p>
                )}
                {allowedDecisionOutcomes.length > 0 ? (
                  <StaffUploadForm id="ops-final" action={recordDecisionAction} purpose="decision" targetId={id} locale={uiLocale} className="flex flex-wrap items-end gap-4 px-4 py-4">
                    <input type="hidden" name="applicationId" value={id} />
                    <input type="hidden" name="back" value={back} />
                    <div>
                      <label className="label">{ct("Outcome")}</label>
                      <select aria-label={ct("Outcome")} name="outcome" className="input w-44" required>
                        {allowedDecisionOutcomes.map((o) => (
                          <option key={o} value={o}>{localizedStatusName(o, o, uiLocale)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-[260px] flex-1">
                      <label className="label" htmlFor="decision-file">{ct("Official decision document (PDF/JPG/PNG, required)")}</label>
                      <input id="decision-file" name="file" type="file" required accept="application/pdf,image/jpeg,image/png" className="input" />
                    </div>
                    <div className="w-full"><label className="label" htmlFor="decision-note">{ct("Message to agency (optional)")}</label><textarea id="decision-note" name="note" maxLength={4000} className="input" rows={2} /></div>
                    <ConfirmButton className="btn-primary" message={ct("Confirm this final decision? The application will be closed.")}>{ct("Record decision")}</ConfirmButton>
                  </StaffUploadForm>
                ) : (
                  <p className="px-4 pb-4 text-xs text-slate-500">{["APPROVED","REJECTED","COMPLETED","CANCELLED"].includes(detail.statusCode) ? ct("File closed.") : ct("Decisions unlock in Processing / Awaiting Decision.")}</p>
                )}
              </Card>
            ) : null}

            {canReview ? (
              <Card>
                <CardHeader title={ct("Internal notes")} subtitle={ct("Never visible to the agency.")} />
                <form action={updateInternalNotesAction} className="px-4 py-4">
                  <input type="hidden" name="applicationId" value={id} />
                  <input type="hidden" name="back" value={back} />
                  <textarea aria-label={ct("Internal notes")} name="internalNotes" rows={3} defaultValue={app.internalNotes ?? ""} className="input" placeholder={ct("Case-officer notes…")} />
                  <div className="mt-2"><SubmitButton className="btn-secondary btn-sm" pendingLabel={ct("Saving…")}>{ct("Save notes")}</SubmitButton></div>
                </form>
              </Card>
            ) : null}
          </div>

          <div className="space-y-4">
            {hasPermission(user, "applications.assign") ? (
              <Card>
                <CardHeader title={ct("Case officer")} />
                <form action={assignOfficerAction} className="flex items-end gap-2 px-4 py-4">
                  <input type="hidden" name="applicationId" value={id} />
                  <input type="hidden" name="back" value={back} />
                  <div className="flex-1">
                    <label className="label">{ct("Assigned to")}</label>
                    <select aria-label={ct("Assigned to")} name="assignedTo" defaultValue={app.assignedTo ?? ""} className="input">
                      <option value="">{ct("Unassigned")}</option>
                      {officers.map((o) => (
                        <option key={o.id} value={o.id}>{o.name} ({businessLabel(o.role, uiLocale)})</option>
                      ))}
                    </select>
                  </div>
                  <SubmitButton className="btn-secondary btn-sm" pendingLabel="…">{ct("Save")}</SubmitButton>
                </form>
              </Card>
            ) : null}

            <Card>
              <CardHeader title={ct("Billing")} />
              <div className="p-4 text-base space-y-2">
                <div className="flex justify-between"><span className="text-slate-500">{ct("Fee")}</span><span className="font-semibold tabular-nums">{formatAmount(app.fee, "DZD", uiLocale)}</span></div>
                {charge ? (
                  <>
                    <div className="flex justify-between"><span className="text-slate-500">{ct("Charged")}</span><span className="tabular-nums">{formatAmount(charge.amount, "DZD", uiLocale)}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">{ct("Balance after")}</span><span className="tabular-nums">{formatAmount(charge.balanceAfter, "DZD", uiLocale)}</span></div>
                  </>
                ) : null}
                {app.overrideReason ? <p className="text-xs text-amber-700">Override: {app.overrideReason}</p> : null}
              </div>
            </Card>

            {pricing ? <PriceAdjustmentHistory pricing={pricing} locale={uiLocale} /> : null}

            {canAdjustPrice && pricing?.submittedPrice && detail.statusCode !== "CANCELLED" ? (
              <Card>
                <CardHeader title={ct("Adjust price")} subtitle={ct("Immutable adjustment + compensating wallet entry")} />
                <form action={applyPriceAdjustmentAction} className="grid grid-cols-1 gap-4 p-4">
                  <input type="hidden" name="applicationId" value={id} />
                  <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
                  <div>
                    <label className="label">{ct("Type")} *</label>
                    <select aria-label={ct("Type")} name="type" required className="input" defaultValue="DISCOUNT">
                      <option value="DISCOUNT">{ct("Discount")}</option>
                      <option value="REFUND">{ct("Refund")}</option>
                      <option value="SURCHARGE">{ct("Surcharge")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">{ct("Amount (DZD)")} *</label>
                    <input aria-label={ct("Amount (DZD)")} name="amount" required inputMode="decimal" className="input" placeholder="2000.00" />
                  </div>
                  <div>
                    <label className="label">{ct("Reason")} *</label>
                    <input aria-label={ct("Reason")} name="reason" required minLength={8} className="input" />
                  </div>
                  <label className="flex min-h-11 items-center gap-2 text-base text-slate-700">
                    <input name="confirm" type="checkbox" required className="h-5 w-5 rounded border-slate-300" />
                    <span>{ct("I confirm this commercial adjustment")}</span>
                  </label>
                  <SubmitButton className="btn-primary btn-sm" pendingLabel="Applying…">{ct("Apply adjustment")}</SubmitButton>
                </form>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "documents" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader title={ct("Documents")} subtitle={`${docs.length} ${ct("uploaded")} · ${checklist.length} ${ct("requirements")}`} />
            <div className="divide-y divide-slate-100">
              {checklist.map((item) => {
                const itemDocs = documentGroups.byItem.get(item.id) ?? [];
                const latest = itemDocs[0];
                const open = openRequests.find(r=>r.req.documentTypeId===item.documentTypeId);
                const requestable = canRequest && requestableTypes.some(type=>type.id===item.documentTypeId);
                return (
                  <div key={item.id} className="ops-item">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold text-navy-900">{localizedDocTypeName(item.documentTypeCode, item.documentTypeName, uiLocale)} <small className="ops-secondary">{item.required ? ct("Required") : t.optional}</small></p>
                        {item.notes ? <p className="mt-1 text-xs text-slate-500">{item.notes}</p> : null}
                      </div>
                      <span className="ops-doc-state" data-done={!open && latest?.doc.status==="ACCEPTED"}>
                        {open ? ct("Waiting for agency documents") : latest ? localizedDocStatus(latest.doc.status, uiLocale, latest.doc.status) : item.required ? ct("Missing") : t.missing}
                      </span>
                    </div>
                    {itemDocs.length > 0 ? (
                      <ul className="mt-4 space-y-2">
                        {itemDocs.map(({ doc, applicantName }) => (
                          <li key={doc.id} className="ops-version" data-current={latest?.doc.id===doc.id}>
                            <span className="flex min-w-0 flex-wrap items-center gap-2">
                              <StaffPreviewButton id={doc.id} text>{doc.originalFilename}</StaffPreviewButton>
                              <span className="ops-caption"><bdi>v{doc.version}</bdi> · {latest?.doc.id===doc.id && !open ? t.latest : localizedDocStatus(doc.status, uiLocale, doc.status)} · {formatDateTime(doc.createdAt, uiLocale)}</span>
                              {applicantName ? <span className="text-slate-500">· {applicantName}</span> : null}
                            </span>
                            <span className="flex items-center gap-2">
                              <StaffDocumentActions id={doc.id}/>
                              {canWorkspaceReview && latest?.doc.id === doc.id && doc.status !== "ACCEPTED" && !open && !item.documentTypeCode.startsWith("DECISION_") ? (
                                <form action={reviewDocumentAction}>
                                  <input type="hidden" name="documentId" value={doc.id} />
                                  <input type="hidden" name="applicationId" value={id} />
                                  <input type="hidden" name="back" value={`${back}?tab=documents`} />
                                  <SubmitButton name="status" value="ACCEPTED" className="btn-secondary btn-sm" pendingLabel="…">{ct("Accept")}</SubmitButton>
                                </form>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {open ? <p className="ops-caption"><bdi>{open.req.reason}</bdi></p> : requestable ? (
                      <details className="ops-replace">
                      <summary>{ct("Request replacement")}</summary>
                      <form action={requestReplacementAction} className="mt-2 grid min-w-0 justify-items-start gap-3">
                        <input type="hidden" name="applicationId" value={id} />
                        <input type="hidden" name="checklistItemId" value={item.id} />
                        <input type="hidden" name="back" value={`${back}?tab=documents`} />
                        <div className="w-full min-w-0">
                          <ReplacementReason locale={uiLocale} />
                        </div>
                        <SubmitButton className="btn-secondary btn-sm w-full sm:w-auto" pendingLabel="…">{ct("Request replacement")}</SubmitButton>
                      </form>
                      </details>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>

          {canRequest ? (
            <Card>
              <CardHeader title={ct("Request additional document")} subtitle={ct("Creates an extra requirement and notifies agency")} />
              <form action={requestAdditionalDocumentAction} className="flex flex-wrap items-end gap-4 p-4">
                <input type="hidden" name="applicationId" value={id} />
                <input type="hidden" name="back" value={`${back}?tab=documents`} />
                {availableRequestableTypes.length === 0 ? (
                  <p className="w-full text-xs text-slate-600">
                    {ct("Every configured agency document is already a requirement of this dossier. Use “Request replacement” on the requirement to ask for a new version — no duplicate requirement is created.")}
                  </p>
                ) : (
                  <>
                    <div className="min-w-[200px] flex-1">
                      <label className="label">{ct("Document type")} *</label>
                      <select aria-label={ct("Document type")} name="documentTypeId" required className="input">
                        <option value="">{ct("Select type")}</option>
                        {availableRequestableTypes.map((t) => (
                          <option key={t.id} value={t.id}>{localizedDocTypeName(t.code, t.name, uiLocale)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-[240px] flex-1">
                      <label className="label">{ct("Reason")} *</label>
                      <input aria-label={ct("Reason")} name="reason" required minLength={5} maxLength={1000} className="input" placeholder={ct("Embassy requested additional…")} />
                    </div>
                    <SubmitButton className="btn-primary btn-sm" pendingLabel={ct("Requesting…")}>{ct("Request additional")}</SubmitButton>
                  </>
                )}
              </form>
            </Card>
          ) : null}

          {documentGroups.unassigned.length > 0 ? (
            <Card>
              <CardHeader
                title={ct("Other documents")}
                subtitle={ct("Documents received outside the checklist — still reviewable and downloadable.")}
              />
              <div className="divide-y divide-slate-100">
                {documentGroups.unassigned.map(({ doc, documentTypeName, documentTypeCode }) => (
                  <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-4">
                    <span className="flex min-w-0 items-center gap-2 text-xs">
                      <StaffPreviewButton id={doc.id} text>{doc.originalFilename}</StaffPreviewButton>
                      <span className="text-slate-400">v{doc.version} · {documentTypeName} · {formatDateTime(doc.createdAt, uiLocale)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <StaffDocumentActions id={doc.id}/>
                      {canWorkspaceReview && !documentTypeCode.startsWith("DECISION_") && doc.status!=="ACCEPTED" ? <form action={reviewDocumentAction} className="flex items-center gap-1">
                        <input type="hidden" name="documentId" value={doc.id} />
                        <input type="hidden" name="applicationId" value={id} />
                        <input type="hidden" name="back" value={`${back}?tab=documents`} />
                        <SubmitButton name="status" value="ACCEPTED" className="btn-secondary btn-sm" pendingLabel="…">{ct("Accept")}</SubmitButton>
                      </form> : null}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {docRequests.length > 0 ? (
            <Card>
              <CardHeader title={ct("Document requests history")} />
              <div id="ops-requests" className="divide-y divide-slate-100 text-xs">
                {docRequests.map((r) => (
                  <div key={r.req.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                    <span>
                      <span className={`badge ${r.req.status === "OPEN" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
                        {r.req.status === "OPEN" ? ct("Waiting for agency documents") : r.req.status === "FULFILLED" ? ct("Received") : ct("Cancelled")}
                      </span>{" "}
                      {r.req.type === "REPLACEMENT" ? ct("Replacement requested") : ct("Additional document requested")} · {localizedDocTypeName(r.docTypeCode, r.docTypeName, uiLocale)}
                    </span>
                    <span className="text-slate-500">
                      {r.req.reason} · {formatDateTime(r.req.createdAt, uiLocale)}
                      {r.req.fulfilledAt ? ` → ${ct("Received")} ${formatDateTime(r.req.fulfilledAt, uiLocale)}` : ""}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === "billing" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title={ct("Billing")} />
            <div className="p-4 text-base space-y-2">
              <div className="flex justify-between"><span className="text-slate-500">{ct("Fee")}</span><span className="font-semibold tabular-nums">{formatAmount(app.fee, "DZD", uiLocale)}</span></div>
              {charge ? (
                <>
                  <div className="flex justify-between"><span className="text-slate-500">{ct("Amount")}</span><span className="tabular-nums">{formatAmount(charge.amount, "DZD", uiLocale)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">{ct("Balance before")}</span><span className="tabular-nums">{formatAmount(charge.balanceBefore, "DZD", uiLocale)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">{ct("Balance after")}</span><span className="tabular-nums">{formatAmount(charge.balanceAfter, "DZD", uiLocale)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">{ct("Reference")}</span><span className="font-mono text-xs">{(charge as { reference?: string | null }).reference ?? charge.id.slice(0,8)}</span></div>
                </>
              ) : <p className="text-xs text-slate-500">{ct("No charge recorded")}</p>}
            </div>
          </Card>
          {pricing ? <PriceAdjustmentHistory pricing={pricing} locale={uiLocale} /> : null}
        </div>
      ) : null}

      {tab === "communications" ? (
        <CommunicationsPanel applicationId={id} messages={messages} user={user} back={`${back}?tab=communications`} locale={uiLocale} />
      ) : null}

      {tab === "activity" ? (
        <div className="space-y-4">
          <ActivityTimeline history={history} locale={uiLocale} />
        </div>
      ) : null}
      </div>
    </StaffDocumentViewer>
  );
}
