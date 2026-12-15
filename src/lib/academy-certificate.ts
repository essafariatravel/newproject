import type { UiLocale } from "./ui-locale-values";

const labels = {
  fr: {
    title:"Attestation de réussite", sample:"Spécimen", prefix:"ESSAFARIA Academy atteste que",
    course:"Gestion des dossiers de visa", passed:"a réussi l’évaluation du parcours",
    score:"Résultat", date:"Date de réussite", version:"Version de l’évaluation", ref:"Référence interne",
    limit:"Évaluation interne à livre ouvert. Cette attestation ne confère aucun diplôme ni agrément réglementaire.",
    disclaimer:"Modèle fictif sans valeur d’attestation. Les résultats et les noms sont fournis à titre d’exemple.",
    back:"Retour à l’évaluation", open:"Ouvrir le PDF", download:"Télécharger le PDF", print:"Imprimer",
    hint:"Votre attestation reprend la réussite enregistrée dans votre compte. Gardez sa référence pour la retrouver.",
    demo:"Ce modèle illustre le document délivré après réussite. Il ne reprend aucune donnée de votre compte.",
    participant:"Participant", agency:"Agence", type:"Attestation interne", award:"Évaluation validée",
  },
  en: {
    title:"Certificate of achievement", sample:"Specimen", prefix:"ESSAFARIA Academy certifies that",
    course:"Visa application management", passed:"passed the assessment for",
    score:"Score", date:"Date passed", version:"Assessment version", ref:"Internal reference",
    limit:"Internal open-book assessment. This record does not confer a diploma or regulatory accreditation.",
    disclaimer:"Fictional sample only. The names and results are examples and do not certify an achievement.",
    back:"Back to assessment", open:"Open PDF", download:"Download PDF", print:"Print",
    hint:"This certificate reflects the result saved in your account. Keep its reference for your records.",
    demo:"This sample shows the certificate awarded after a successful assessment. It contains no personal account data.",
    participant:"Participant",agency:"Agency",type:"Internal certificate",award:"Assessment passed",
  },
  ar: {
    title:"شهادة نجاح", sample:"نموذج", prefix:"تشهد أكاديمية السفارية بأن",
    course:"إدارة ملفات التأشيرات", passed:"اجتاز بنجاح تقييم مسار",
    score:"النتيجة",date:"تاريخ النجاح",version:"إصدار التقييم",ref:"المرجع الداخلي",
    limit:"تقييم داخلي مفتوح المراجع. لا تمنح هذه الشهادة مؤهلاً دراسياً أو اعتماداً رسمياً.",
    disclaimer:"نموذج توضيحي بلا قيمة إثباتية. الأسماء والنتائج الواردة فيه افتراضية.",
    back:"العودة إلى التقييم", open:"فتح ملف PDF",download:"تنزيل ملف PDF", print:"طباعة",
    hint:"تعكس هذه الشهادة النتيجة المسجلة في حسابك. احتفظ بالمرجع للعودة إليها.",
    demo:"يوضح هذا النموذج الشهادة التي تحصل عليها بعد النجاح في التقييم. لا يتضمن أي بيانات من حسابك.",
    participant:"المشارك",agency:"الوكالة",type:"شهادة داخلية",award:"تم اجتياز التقييم",
  },
} as const;

type RecordData = {score:number;date:string;bankVersion:number;reference:string};
type Holder = {name:string; agencyName?:string|null};
export type Certificate = Omit<RecordData,"date"> & {
  locale:UiLocale; name:string; agency:string; sample:boolean; date:string; year:string;
  copy: typeof labels[UiLocale];
};

const clean = (v:string) => v.normalize("NFC").replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,"")
  .replace(/[\s\u0000-\u001f\u007f]+/g," ").trim();

// Only called with the authenticated account and its completed, passed assessment.
export function certificate(holder:Holder, record:RecordData, locale:UiLocale):Certificate|null {
  const name = clean(holder.name), date = new Date(record.date);
  if (!name || !Number.isFinite(date.valueOf()) ||
      !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(record.reference) ||
      !Number.isInteger(record.bankVersion) || record.bankVersion < 1 ||
      (record.score !== 7 && record.score !== 8)) return null;
  const fmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : locale === "en" ? "en-GB" : "fr-FR",
    {year:"numeric",month:"long",day:"numeric",timeZone:"Africa/Algiers",numberingSystem:"latn"});
  return {
    name, agency: clean(holder.agencyName ?? ""), reference:record.reference, score:record.score,
    bankVersion:record.bankVersion, year:fmt.formatToParts(date).find(x=>x.type==="year")!.value,
    sample:false, locale, copy:labels[locale], date:fmt.format(date),
  };
}

// Kept entirely independent of the active learner and the assessment tables.
export function specimen(locale:UiLocale): Certificate {
  const arabic=locale==="ar";
  return {locale, copy:labels[locale], sample:true, year:"2026", score:8, bankVersion:1, reference:"DEMO • 0000",
    name:arabic?"أمل بن سعيد":"Amel Ben Saïd", agency:arabic?"وكالة نموذجية":locale==="fr"?"Agence de démonstration":"Sample travel agency",
    date:arabic?"15 ديسمبر 2026":locale==="fr"?"15 décembre 2026":"15 December 2026"};
}
