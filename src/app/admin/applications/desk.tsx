import Link from "next/link";
import { CountryFlag } from "@/components/country-flag";
import { countryName } from "@/lib/country-names";

type Locale = "fr" | "en" | "ar";
export const desk = {
  fr: {
    queue:"Dossiers à traiter", priority:"Par priorité, puis par ancienneté", incoming:"À réceptionner", review:"À vérifier",
    requested:"En attente de l’agence", reviewFiles:"Vérifier les pièces", follow:"Suivre les pièces", open:"Ouvrir",
    unassigned:"Sans responsable", urgent:"Urgents", processing:"En cours", groups:"Groupes", all:"Tous",
    search:"Référence, voyageur ou passeport", filters:"Filtres", summary:"Vues des dossiers", pending:"Inscriptions à examiner",
    openDocs:"Pièces à examiner", caseBack:"Retour à la liste", advanced:"Autres vues", reviewFirst:"Prochaine pièce", reviewLabel:"À examiner",
    uploads:"Fichiers reçus", previous:"Versions précédentes", optional:"Facultatif", missing:"Non fournie",
    statusSince:"Depuis", seeRequests:"Suivre les demandes", awaiting:"Demandes en attente", latest:"Dernière version",
  },
  en: {
    queue:"Work queue", priority:"Priority first, then oldest", incoming:"New applications", review:"To review",
    requested:"Waiting for agency", reviewFiles:"Review files", follow:"Track files", open:"Open",
    unassigned:"Unassigned", urgent:"Urgent", processing:"In progress", groups:"Groups", all:"All",
    search:"Reference, traveller or passport", filters:"Filters", summary:"Case views", pending:"Registrations to review",
    openDocs:"Files to review", caseBack:"Back to results", advanced:"Other views", reviewFirst:"Next document", reviewLabel:"To review",
    uploads:"Files received", previous:"Previous versions", optional:"Optional", missing:"Not supplied",
    statusSince:"Time in status", seeRequests:"Track requests", awaiting:"Open requests", latest:"Latest version",
  },
  ar: {
    queue:"الطلبات المطلوب معالجتها", priority:"حسب الأولوية ثم الأقدم", incoming:"طلبات جديدة", review:"للمراجعة",
    requested:"بانتظار الوكالة", reviewFiles:"مراجعة الوثائق", follow:"متابعة الوثائق", open:"فتح",
    unassigned:"غير مسندة", urgent:"عاجلة", processing:"قيد المعالجة", groups:"المجموعات", all:"الكل",
    search:"المرجع أو المسافر أو جواز السفر", filters:"عوامل التصفية", summary:"طرق عرض الطلبات", pending:"تسجيلات للمراجعة",
    openDocs:"ملفات للمراجعة", caseBack:"العودة إلى النتائج", advanced:"طرق عرض أخرى", reviewFirst:"الوثيقة التالية", reviewLabel:"للمراجعة",
    uploads:"الملفات المستلمة", previous:"الإصدارات السابقة", optional:"اختيارية", missing:"غير مرفقة",
    statusSince:"منذ", seeRequests:"متابعة الطلبات", awaiting:"طلبات معلقة", latest:"أحدث إصدار",
  },
} as const;

// Only carry known non-text criteria into the detail view. No raw return URLs or passport searches.
export function criteria(values: Record<string,string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const key of ["agency","visa","status","priority","from","to","assigned","queue","documents","aging","view","per","page"]) {
    const value = values[key];
    if (typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value)) params.set(key,value);
  }
  return params.toString();
}

export function Destination({iso,name,locale}:{iso:string|null;name:string;locale:Locale}) {
  return <span className="ops-destination">
    <CountryFlag iso={iso} className="ops-flag" />
    <bdi>{countryName({name,iso2:iso},locale)}</bdi>
  </span>;
}

export function OpenCase({locale,href,status,canReadDocs}:{locale:Locale;href:string;status:string;canReadDocs:boolean}) {
  const t=desk[locale];
  const files=canReadDocs && (status==="DOCUMENTS_CHECKING" || status==="DOCUMENTS_REQUESTED");
  return <Link href={files ? href+(href.includes("?")?"&":"?")+"tab=documents" : href} className="ops-open">
    {files ? (status==="DOCUMENTS_CHECKING"?t.reviewFiles:t.follow) : t.open}
    <span aria-hidden="true">{locale==="ar"?"←":"→"}</span>
  </Link>;
}
