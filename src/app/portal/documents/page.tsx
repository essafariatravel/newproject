import Link from "next/link";
import { portalPageUser } from "@/lib/page-auth";
import { listAllDocuments } from "@/lib/queries";
import { flashFrom } from "@/lib/action-helpers";
import { bytes, formatDateTime } from "@/lib/format";
import { Pagination } from "@/components/app-widgets";
import { Flash, PageHeader } from "@/components/ui";
import { getUiLocale, localizedDocStatus } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { previewExceedsLimit } from "@/lib/document-preview-limits";
import { supportsDocumentPreview } from "../applications/document-preview-blob";
import { DocumentPreviewButton, DocumentViewerProvider } from "../applications/document-viewer";
import "./document-register.css";

export const dynamic = "force-dynamic";

const path = "/portal/documents";
const states = ["RESUBMISSION_REQUIRED", "UPLOADED", "UNDER_REVIEW", "ACCEPTED", "REJECTED"] as const;
const copy = {
  fr: {
    title: "Documents", search: "Rechercher", hint: "Nom du fichier ou référence du dossier",
    all: "Tous", clear: "Effacer la recherche", status: "État de la pièce",
    uploaded: "Reçu", again: "À remplacer", opened: "Voir les pièces", case: "Dossier",
    download: "Télécharger", preview: "Aperçu", received: "Reçu le", version: "Version",
    missing: "Aucun fichier dans cette vue", reset: "Voir tous les documents",
    start: "Les fichiers transmis avec vos demandes apparaîtront ici.", results: "Résultats",
  },
  en: {
    title: "Documents", search: "Search", hint: "File name or application reference",
    all: "All", clear: "Clear search", status: "Document status",
    uploaded: "Received", again: "Replacement requested", opened: "View documents", case: "Application",
    download: "Download", preview: "Preview", received: "Received on", version: "Version",
    missing: "No files in this view", reset: "View all documents",
    start: "Files sent with your applications will appear here.", results: "Results",
  },
  ar: {
    title: "الوثائق", search: "بحث", hint: "اسم الملف أو مرجع الطلب",
    all: "الكل", clear: "مسح البحث", status: "حالة الوثيقة",
    uploaded: "تم الاستلام", again: "مطلوب استبدالها", opened: "عرض الوثائق", case: "الطلب",
    download: "تنزيل", preview: "معاينة", received: "تاريخ الاستلام", version: "النسخة",
    missing: "لا توجد ملفات في هذا العرض", reset: "عرض كل الوثائق",
    start: "ستظهر هنا الملفات المرسلة مع طلباتكم.", results: "النتائج",
  },
} as const;

function href(status = "", q = "") {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  return params.size ? path + "?" + params.toString() : path;
}

export default async function PortalDocumentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const sp: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(raw)) sp[k] = typeof v === "string" ? v : undefined;
  const user = await portalPageUser();
  const locale = await getUiLocale();
  const c = copy[locale], ct = contentT(locale);
  const page = sp.page && /^\d{1,6}$/.test(sp.page) ? Math.max(1, Number(sp.page)) : 1;
  const status = states.find(key => sp.status === key);
  const q = sp.q?.trim() || "";
  const result = await listAllDocuments({ status, q, page, agencyId: user.agencyId });
  const label = (value: string) => value === "UPLOADED" ? c.uploaded :
    value === "RESUBMISSION_REQUIRED" ? c.again : localizedDocStatus(value, locale, value);
  const files = result.rows
    .filter(({ doc }) => supportsDocumentPreview(doc.mimeType) && !previewExceedsLimit(doc.sizeBytes))
    .map(({ doc, documentTypeName }) => ({
      id: doc.id, name: doc.originalFilename, mime: doc.mimeType, label: documentTypeName,
      version: doc.version, scope: doc.applicationId, family: doc.checklistItemId ?? undefined,
      date: formatDateTime(doc.createdAt, locale), size: bytes(doc.sizeBytes), status: label(doc.status),
    }));
  const previews = new Set(files.map(item => item.id));
  return (
    <section className="agency-doc-register" dir={locale === "ar" ? "rtl" : "ltr"}>
      <PageHeader title={c.title} />
      <Flash {...flashFrom(sp)} />
      <form action={path} method="get" role="search" className="adr-search">
        {status && <input type="hidden" name="status" value={status} />}
        <input key={q} type="search" className="input" name="q" defaultValue={q} aria-label={c.hint} placeholder={c.hint} />
        <button type="submit" className="btn-primary">{c.search}</button>
        {q && <Link className="booking-link" href={href(status)}>{c.clear}</Link>}
      </form>
      <nav aria-label={c.status} className="adr-tabs">
        <Link href={href("",q)} aria-current={!status ? "page" : undefined}>{c.all}</Link>
        {states.map(key => (
          <Link key={key} href={href(key,q)} aria-current={status === key ? "page" : undefined}>{label(key)}</Link>
        ))}
      </nav>
      {result.rows.length === 0 ? (
        <div className="adr-empty">
          <h2>{c.missing}</h2>
          {q || status || page > 1 ? <Link className="booking-link" href={path}>{c.reset}</Link> :
            <><p>{c.start}</p><Link href="/portal/applications" className="booking-link">{ct("Applications")}</Link></>}
        </div>
      ) : (
        <>
          <DocumentViewerProvider files={files} locale={locale}>
            <ul className="adr-list" aria-label={c.results}>
              {result.rows.map(({ doc, applicationReference, documentTypeName }) => (
                <li className="adr-row" key={doc.id}>
                  <div className="adr-file">
                    <strong><bdi>{documentTypeName}</bdi></strong>
                    <span><bdi>{doc.originalFilename}</bdi> · <bdi>{bytes(doc.sizeBytes)}</bdi>
                      {doc.version > 1 && <> · {c.version} <bdi>{doc.version}</bdi></>}
                    </span>
                  </div>
                  <Link className="adr-case" href={"/portal/applications/" + encodeURIComponent(doc.applicationId) + "?tab=documents"}>
                    <span className="sr-only">{c.case} </span><bdi>{applicationReference}</bdi>
                    <span>{c.opened} <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span></span>
                  </Link>
                  <div className="adr-review">
                    <span data-state={doc.status}>{label(doc.status)}</span>
                    <span><span className="sr-only">{c.received} </span><bdi>{formatDateTime(doc.createdAt, locale)}</bdi></span>
                  </div>
                  <div className="adr-actions">
                    {previews.has(doc.id) && <DocumentPreviewButton id={doc.id} locale={locale}>
                      {c.preview}<span className="sr-only"> <bdi>{doc.originalFilename}</bdi> · <bdi>{applicationReference}</bdi></span>
                    </DocumentPreviewButton>}
                    <a download href={"/api/documents/" + encodeURIComponent(doc.id)}>
                      {c.download}<span className="sr-only"> <bdi>{doc.originalFilename}</bdi> · <bdi>{applicationReference}</bdi></span>
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </DocumentViewerProvider>
          <Pagination locale={locale} page={result.page} pageCount={result.pageCount} total={result.total} basePath={path} query={{ q, status }} />
        </>
      )}
    </section>
  );
}
