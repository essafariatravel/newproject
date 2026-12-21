import { StaffDocumentViewer, StaffDocumentActions, StaffPreviewButton } from "@/components/staff-document-viewer";
import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { getUiLocale, localizedDocStatus } from "@/lib/ui-i18n";
import { hasPermission } from "@/lib/rbac";
import { listAllDocuments } from "@/lib/queries";
import { flashFrom } from "@/lib/action-helpers";
import { formatDateTime, bytes } from "@/lib/format";
import { FilterBar, Pagination } from "@/components/app-widgets";
import { EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";
import { DocStatusBadge } from "@/components/badges";

export const dynamic = "force-dynamic";

export default async function AdminDocumentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await pageUser();
  const uiLocale = await getUiLocale();
  const t = {
    fr: { title: "Documents", denied: "Accès restreint", search: "Rechercher", hint: "Nom du fichier ou référence du dossier", status: "État de la pièce", empty: "Aucune pièce trouvée", reset: "Voir toutes les pièces", file: "Document", case: "Dossier et agence", added: "Date et taille", actions: "Actions", info: "Ouvrez le dossier pour accepter une pièce ou demander son remplacement." },
    en: { title: "Documents", denied: "Access restricted", search: "Search", hint: "File name or case reference", status: "Document status", empty: "No matching documents", reset: "Show all documents", file: "Document", case: "Case and agency", added: "Date and size", actions: "Actions", info: "Open a case to accept a file or request a replacement." },
    ar: { title: "المستندات", denied: "الوصول مقيّد", search: "بحث", hint: "اسم الملف أو مرجع الطلب", status: "حالة المستند", empty: "لم يتم العثور على مستندات", reset: "عرض كل المستندات", file: "المستند", case: "الطلب والوكالة", added: "التاريخ والحجم", actions: "الإجراءات", info: "افتح الطلب لقبول المستند أو طلب استبداله." },
  }[uiLocale];
  if (!hasPermission(user, "documents.view.all")) {
    return <><PageHeader title={t.title} /><EmptyState title={t.denied} /></>;
  }
  const flash = flashFrom(sp);
  const statuses = ["UPLOADED", "UNDER_REVIEW", "ACCEPTED", "REJECTED", "RESUBMISSION_REQUIRED"];
  const focusId = typeof sp.focusId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sp.focusId) ? sp.focusId : undefined;
  const review = sp.review === "current" ? "current" : undefined;
  const available = review ? statuses.slice(0,2) : statuses;
  const status = typeof sp.status === "string" && available.includes(sp.status) ? sp.status : undefined;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const n = Number(sp.page);
  const page = Number.isSafeInteger(n) && n >= 1 && n <= 10000 ? n : 1;
  const queueLabel = {fr:"Pièces à examiner",en:"Documents to review",ar:"مستندات للمراجعة"}[uiLocale];
  const result = await listAllDocuments({ focusId, status, q, page, currentReview: !!review });

  return (
    <StaffDocumentViewer locale={uiLocale} files={result.rows.map(({doc, documentTypeName, applicationReference, agencyName}) => ({id:doc.id,name:doc.originalFilename,mime:doc.mimeType,label:documentTypeName,scope:doc.applicationId,reference:applicationReference??undefined,agency:agencyName??undefined,version:doc.version,family:doc.checklistItemId??undefined,date:formatDateTime(doc.createdAt,uiLocale),sizeBytes:doc.sizeBytes,status:doc.status,statusLabel:localizedDocStatus(doc.status,uiLocale,doc.status)}))}>
      <PageHeader title={t.title} subtitle={t.info} />
      <Flash {...flash} />
      <nav className="ops-index" aria-label={t.title}>
        <Link href="/admin/documents" aria-current={!review && !focusId ? "page" : undefined}>{t.title}</Link>
        <Link href="/admin/documents?review=current" aria-current={review ? "page" : undefined}>{queueLabel}</Link>
      </nav>
      {focusId ? <Link className="btn-secondary mb-4" href="/admin/documents">{t.reset}</Link> : null}
      <FilterBar
        key={`${review ?? ""}-${status ?? ""}-${q ?? ""}`}
        hidden={review ? {review} : undefined}
        locale={uiLocale}
        action="/admin/documents"
        fields={[
          {name:"q", label:t.search, type:"text", value:q, placeholder:t.hint},
          {name:"status", label:t.status, type:"select", value:status,
            options:available.map(value => ({value, label:localizedDocStatus(value, uiLocale, value)}))},
        ]}
      />
      {result.rows.length === 0 ? (
        <div className="ops-no-results">
          <EmptyState title={t.empty} />
          {(q || status || review || focusId || page > 1) ? <Link className="btn-secondary" href="/admin/documents">{t.reset}</Link> : null}
        </div>
      ) : (
        <div className="ops-directory">
          <TableWrap>
            <thead><tr>
              {[t.file, t.case, t.status, t.added, t.actions].map(label => <th key={label} className="th" scope="col">{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {result.rows.map(({doc, applicationReference, agencyName, documentTypeName}) => (
                <tr key={doc.id} id={`document-${doc.id}`} className="tr-hover ops-anchor">
                  <td className="td">
                    <strong><bdi>{documentTypeName}</bdi></strong>
                    <div><StaffPreviewButton id={doc.id} text><bdi>{doc.originalFilename}</bdi></StaffPreviewButton></div>
                  </td>
                  <td className="td">
                    <Link href={`/admin/applications/${doc.applicationId}?tab=documents`}><bdi>{applicationReference}</bdi></Link>
                    <small><bdi>{agencyName}</bdi></small>
                  </td>
                  <td className="td"><DocStatusBadge status={doc.status} /></td>
                  <td className="td tabular-nums">
                    <bdi>{formatDateTime(doc.createdAt, uiLocale)}</bdi>
                    <small><bdi>{bytes(doc.sizeBytes)} · v{doc.version}</bdi></small>
                  </td>
                  <td className="td"><StaffDocumentActions id={doc.id}/></td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <Pagination locale={uiLocale} page={result.page} pageCount={result.pageCount} total={result.total} basePath="/admin/documents" query={{ q, status, review }} />
        </div>
      )}
    </StaffDocumentViewer>
  );
}
