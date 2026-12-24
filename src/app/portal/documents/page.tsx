import Link from "next/link";
import { portalPageUser } from "@/lib/page-auth";
import { agencyDocumentRegister } from "@/lib/queries";
import {countryName} from "@/lib/country-names";
import type {AuthUser} from "@/lib/types";
import { flashFrom } from "@/lib/action-helpers";
import {agencyFileSize} from "../applications/agency-file-size";
import {bytes,formatDate,formatDateTime} from "@/lib/format";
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
    title:"Documents",search:"Rechercher",hint:"Fichier, voyageur ou référence",
    cases:"Dossiers",decision:"Décisions",action:"À traiter",state:"État",format:"Format",date:"Date",
    all: "Tous", clear: "Effacer la recherche", status: "État de la pièce",
    uploaded: "Reçu", again: "À remplacer", opened: "Voir les pièces", case: "Dossier", replace: "Voir la demande",
    download: "Télécharger", preview: "Aperçu", received: "Reçu le", version: "Version",
    missing: "Aucun fichier dans cette vue", reset: "Voir tous les documents",
    start: "Les fichiers transmis avec vos demandes apparaîtront ici.", results: "Résultats",
  },
  en: {
    title:"Documents",search:"Search",hint:"File, traveller or reference",
    cases:"Applications",decision:"Decisions",action:"To review",state:"Status",format:"Format",date:"Date",
    all: "All", clear: "Clear search", status: "Document status",
    uploaded: "Received", again: "Replacement requested", opened: "View documents", case: "Application", replace: "View request",
    download: "Download", preview: "Preview", received: "Received on", version: "Version",
    missing: "No files in this view", reset: "View all documents",
    start: "Files sent with your applications will appear here.", results: "Results",
  },
  ar: {
    title:"الوثائق",search:"بحث",hint:"الملف أو المسافر أو المرجع",
    cases:"الطلبات",decision:"القرارات",action:"تتطلب إجراء",state:"الحالة",format:"الصيغة",date:"التاريخ",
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

const views=["ACTION","DECISIONS",...states];
async function directory(actor:AuthUser,filter:DirectoryFilter) {
  const locale = await getUiLocale();
  const c = copy[locale], ct = contentT(locale);
  const q = typeof filter.q==="string" ? filter.q.trim().slice(0,160) : "";
  const page = Number.isSafeInteger(filter.page) ? Math.max(1,Math.min(999999,filter.page)) : 1;
  const status=views.find(key=>key===filter.status);
  const result=await agencyDocumentRegister(actor,{status,q,page});
  const title=(file:(typeof result.rows)[number])=>agencyDocumentName(file.code,file.name,locale,locale==="fr"?file.nameFr:locale==="ar"?file.nameAr:null);
  const label = (value:string) => documentLabel(value,locale);
  const files = result.rows
    .filter(({ doc }) => supportsDocumentPreview(doc.mimeType) && !previewExceedsLimit(doc.sizeBytes))
    .map(row=>({doc:row.doc,name:title(row)}))
    .map(({doc,name})=>({
      id:doc.id,name:doc.originalFilename,mime:doc.mimeType,label:name,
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
            <div className="adr-head" aria-hidden="true">
              <span>{result.total} {c.title.toLocaleLowerCase(locale)}</span><span>{c.case}</span><span>{c.state}</span><span>{c.format}</span><span>{c.date}</span>
            </div>
            <ul className="adr-list" aria-label={c.results}>
              {result.rows.map(row=>{
                const {doc,code,applicationReference,traveller,action}=row;
                const filename=<><strong><bdi>{title(row)}</bdi></strong><small><bdi>{doc.originalFilename}</bdi>{doc.version>1&&<> · {c.version} {doc.version}</>}</small></>;
                const icon=code==="PASSPORT"?"passport":code==="PHOTO"?"photo":code==="FLIGHT_RESERVATION"?"ticket":code==="BANK_STATEMENT"?"bank":"file";
                const mime=doc.mimeType==="application/msword"?"DOC":doc.mimeType.endsWith(".document")?"DOCX":doc.mimeType.split("/").at(-1)?.toUpperCase();
                return <li className="adr-row" key={doc.id} data-needs-file={action}>
                  <div className="adr-file">
                    <Mark name={icon}/>
                    {previews.has(doc.id)?<DocumentPreviewButton id={doc.id} locale={locale}>
                      <span className="sr-only">{c.preview} · </span>{filename}
                    </DocumentPreviewButton>:<span>{filename}</span>}
                  </div>
                  <Link prefetch={false} className="adr-case" href={"/portal/applications/"+encodeURIComponent(doc.applicationId)+"?tab=documents"}>
                    <strong><bdi>{traveller||applicationReference}</bdi><Mark name="open"/></strong>
                    <small>{countryName({name:row.country,iso2:row.iso2},locale)} · <bdi dir="ltr">{applicationReference}</bdi></small>
                    <span className="sr-only">{action?c.replace:c.opened}</span>
                  </Link>
                  <div className="adr-review">
                    <span data-state={doc.status}>
                      <Mark name={doc.status==="ACCEPTED"?"approved":doc.status==="REJECTED"?"declined":doc.status==="RESUBMISSION_REQUIRED"?"required":doc.status==="UNDER_REVIEW"?"checking":"file"}/>
                      {label(doc.status)}
                    </span>
                  </div>
                  <span className="adr-format"><bdi>{mime}</bdi> · <bdi>{agencyFileSize(bytes(doc.sizeBytes),locale)}</bdi></span>
                  <time dateTime={doc.createdAt.toISOString()} title={formatDateTime(doc.createdAt,locale)}>
                    <span className="sr-only">{c.received} </span><bdi>{formatDate(doc.createdAt,locale)}</bdi>
                  </time>
                  <a className="adr-download" download href={"/api/documents/"+encodeURIComponent(doc.id)} title={c.download}>
                    <Mark name="download"/><span className="sr-only">{c.download} · <bdi>{doc.originalFilename}</bdi> · <bdi>{applicationReference}</bdi></span>
                  </a>
                </li>;
              })}
            </ul>
          </DocumentViewerProvider>
        </>
      );
  return {content,page:result.page,pageCount:result.pageCount,total:result.total,counts:result.counts};
}
async function searchDocuments(filter:DirectoryFilter) {
  "use server";
  const actor = await requireAgencyUser();
  requirePermission(actor,"documents.view.all");
  return directory(actor,filter);
}

export default async function PortalDocumentsPage({searchParams}:{
  searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const sp=await searchParams;
  const actor=await portalPageUser();
  requirePermission(actor,"documents.view.all");
  const locale=await getUiLocale(), c=copy[locale];
  const filter={q:typeof sp.q==="string"?sp.q.slice(0,160):"",status:views.find(key=>key===sp.status)??"",page:Number(sp.page)||1};
  const initial=await directory(actor,filter);
  const tabs=[{key:"",label:c.all},{key:"ACTION",label:c.action},{key:"DECISIONS",label:c.decision}];
  return <div className="agency-doc-register">
    <Flash {...flashFrom(sp)} />
    <PrivateDirectory initial={initial} filter={filter} locale={locale} title={c.title} hint={c.hint}
      tabs={tabs} statusFilter={{label:c.state,cases:c.cases,states:states.map(value=>({value,label:documentLabel(value,locale)}))}} searchAction={searchDocuments}/>
  </div>;
}
