import Link from "next/link";
import { portalPageUser } from "@/lib/page-auth";
import { listAllDocuments, listDocumentTypes } from "@/lib/queries";
import { flashFrom } from "@/lib/action-helpers";
import {agencyFileSize} from "../applications/agency-file-size";
import { bytes, formatDateTime } from "@/lib/format";
import { requireAgencyUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { PrivateDirectory, type DirectoryFilter } from "../applicants/private-directory";
import { Flash } from "@/components/ui";
import { getUiLocale, localizedDocStatus } from "@/lib/ui-i18n";
import { agencyDocumentName } from "@/app/portal/agency-document-name";
import { contentT } from "@/lib/i18n-content";
import { previewExceedsLimit } from "@/lib/document-preview-limits";
import { supportsDocumentPreview } from "../applications/document-preview-blob";
import { DocumentPreviewButton, DocumentViewerProvider } from "../applications/document-viewer";
import { Mark } from "../applications/register-icon";
import "./document-register.css";

export const dynamic = "force-dynamic";

const states = ["RESUBMISSION_REQUIRED", "UPLOADED", "UNDER_REVIEW", "ACCEPTED", "REJECTED"] as const;
const copy = {
  fr: {
    title: "Documents", search: "Rechercher", hint: "Fichier ou référence",
    all: "Tous", clear: "Effacer la recherche", status: "État de la pièce",
    uploaded: "Reçu", again: "À remplacer", opened: "Voir les pièces", case: "Dossier", replace: "Voir la demande",
    download: "Télécharger", preview: "Aperçu", received: "Reçu le", version: "Version",
    missing: "Aucun fichier dans cette vue", reset: "Voir tous les documents",
    start: "Les fichiers transmis avec vos demandes apparaîtront ici.", results: "Résultats",
  },
  en: {
    title: "Documents", search: "Search", hint: "File or case reference",
    all: "All", clear: "Clear search", status: "Document status",
    uploaded: "Received", again: "Replacement requested", opened: "View documents", case: "Application", replace: "View request",
    download: "Download", preview: "Preview", received: "Received on", version: "Version",
    missing: "No files in this view", reset: "View all documents",
    start: "Files sent with your applications will appear here.", results: "Results",
  },
  ar: {
    title: "الوثائق", search: "بحث", hint: "اسم الملف أو مرجع الطلب",
    all: "الكل", clear: "مسح البحث", status: "حالة الوثيقة",
    uploaded: "تم الاستلام", again: "مطلوب استبدالها", opened: "عرض الوثائق", case: "الطلب", replace: "عرض الطلب",
    download: "تنزيل", preview: "معاينة", received: "تاريخ الاستلام", version: "النسخة",
    missing: "لا توجد ملفات في هذا العرض", reset: "عرض كل الوثائق",
    start: "ستظهر هنا الملفات المرسلة مع طلباتكم.", results: "النتائج",
  },
} as const;

function documentLabel(value:string,locale:keyof typeof copy) {
  const c = copy[locale];
  return value==="UPLOADED" ? c.uploaded : value==="RESUBMISSION_REQUIRED" ? c.again : localizedDocStatus(value,locale,value);
}

async function directory(agencyId:string,filter:DirectoryFilter) {
  const locale = await getUiLocale();
  const c = copy[locale], ct = contentT(locale);
  const q = typeof filter.q==="string" ? filter.q.trim().slice(0,160) : "";
  const page = Number.isSafeInteger(filter.page) ? Math.max(1,Math.min(999999,filter.page)) : 1;
  const status = states.find(key=>key===filter.status);
  const [result, types] = await Promise.all([listAllDocuments({status,q,page,agencyId}), listDocumentTypes()]);
  const names = new Map(types.map(type=>[type.id,agencyDocumentName(type.code,type.name,locale,locale==="fr"?type.nameFr:locale==="ar"?type.nameAr:null)]));
  const label = (value:string) => documentLabel(value,locale);
  const files = result.rows
    .filter(({ doc }) => supportsDocumentPreview(doc.mimeType) && !previewExceedsLimit(doc.sizeBytes))
    .map(({ doc, documentTypeName }) => ({
      id: doc.id, name: doc.originalFilename, mime: doc.mimeType, label: names.get(doc.documentTypeId) || documentTypeName,
      version: doc.version, scope: doc.applicationId, family: doc.checklistItemId ?? undefined,
      date: formatDateTime(doc.createdAt, locale), size: agencyFileSize(bytes(doc.sizeBytes),locale), status: label(doc.status),
    }));
  const previews = new Set(files.map(item => item.id));
  const content = result.rows.length === 0 ? (
        <div className="adr-empty">
          <h2>{c.missing}</h2>
          {q || status || page > 1 ? null :
            <><p>{c.start}</p><Link href="/portal/applications" className="booking-link">{ct("Applications")}</Link></>}
        </div>
      ) : (
        <>
          <DocumentViewerProvider files={files} locale={locale}>
            <ul className="adr-list" aria-label={c.results}>
              {result.rows.map(({ doc, applicationReference, documentTypeName }) => (
                <li className="adr-row" key={doc.id} data-needs-file={doc.status==="RESUBMISSION_REQUIRED"}>
                  <div className="adr-file">
                    <strong><bdi>{names.get(doc.documentTypeId) || documentTypeName}</bdi></strong>
                    <span><bdi>{doc.originalFilename}</bdi> · <bdi>{agencyFileSize(bytes(doc.sizeBytes),locale)}</bdi>
                      {doc.version > 1 && <> · {c.version} <bdi>{doc.version}</bdi></>}
                    </span>
                  </div>
                  <Link className="adr-case" href={"/portal/applications/" + encodeURIComponent(doc.applicationId) + "?tab=documents"}>
                    <span className="sr-only">{c.case} </span><bdi dir="ltr">{applicationReference}</bdi>
                    <span>{doc.status==="RESUBMISSION_REQUIRED" ? c.replace : c.opened} <span aria-hidden="true">{locale === "ar" ? "←" : "→"}</span></span>
                  </Link>
                  <div className="adr-review">
                    <span data-state={doc.status}>
                      <Mark name={doc.status==="ACCEPTED"?"approved":doc.status==="REJECTED"?"declined":doc.status==="RESUBMISSION_REQUIRED"?"required":doc.status==="UNDER_REVIEW"?"checking":"file"}/>
                      {label(doc.status)}
                    </span>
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
        </>
      );
  return { content, page:result.page, pageCount:result.pageCount, total:result.total };
}
async function searchDocuments(filter:DirectoryFilter) {
  "use server";
  const actor = await requireAgencyUser();
  requirePermission(actor,"documents.view.all");
  return directory(actor.agencyId,filter);
}

export default async function PortalDocumentsPage({searchParams}:{
  searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const sp=await searchParams;
  const actor=await portalPageUser();
  requirePermission(actor,"documents.view.all");
  const locale=await getUiLocale(), c=copy[locale];
  const filter={q:typeof sp.q==="string"?sp.q.slice(0,160):"", status:states.find(key=>key===sp.status)??"", page:Number(sp.page)||1};
  const initial=await directory(actor.agencyId,filter);
  const tabs=[{key:"",label:c.all},...states.map(key=>({key,label:documentLabel(key,locale)}))];
  return <div className="agency-doc-register">
    <Flash {...flashFrom(sp)} />
    <PrivateDirectory initial={initial} filter={filter} locale={locale} title={c.title} hint={c.hint}
      tabs={tabs} searchAction={searchDocuments} />
  </div>;
}
