"use client";
import {uploadLimitLabel} from "@/lib/prepare-agency-upload";
import {DatePicker} from "@/app/portal/agency-calendar";
import {formatCivilDate} from "@/app/portal/civil-calendar";
import {expiryAssessment} from "@/lib/document-intelligence";
type Locale="fr"|"en"|"ar";
export const attachmentCopy={
  fr:{paste:"Cliquez sur une pièce pour y coller une image (Ctrl ou ⌘ + V).",retry:"Réessayer la récupération",page:"Ajouter une page",replace:"Remplacer",added:"Ajouté",ready:"Voyageurs avec toutes les pièces requises",local:"Les fichiers seront envoyés à la confirmation.",limit:"3 fichiers maximum par pièce. "+uploadLimitLabel("fr"),format:"Choisissez un fichier PDF, JPEG, PNG, WEBP, DOC ou DOCX.",kept:"La sélection précédente est conservée."},
  en:{paste:"Click a document row to paste an image (Ctrl or ⌘ + V).",retry:"Retry retrieval",page:"Add a page",replace:"Replace",added:"Added",ready:"Travellers with all required documents",local:"Files will be sent when you confirm.",limit:"Up to 3 files per document. "+uploadLimitLabel("en"),format:"Choose a PDF, JPEG, PNG, WEBP, DOC or DOCX file.",kept:"Your previous selection is unchanged."},
  ar:{paste:"انقروا على سطر الوثيقة للصق صورة (Ctrl أو ⌘ + V).",retry:"إعادة الاسترجاع",page:"إضافة صفحة",replace:"استبدال",added:"تمت الإضافة",ready:"المسافرون الذين أُضيفت كل وثائقهم المطلوبة",local:"ستُرسَل الملفات عند تأكيد الطلب.",limit:"حتى 3 ملفات لكل وثيقة. "+uploadLimitLabel("ar"),format:"اختاروا ملف PDF أو JPEG أو PNG أو WEBP أو DOC أو DOCX.",kept:"تم الاحتفاظ بالاختيار السابق."}
};

// Never read the system clipboard. Handle only a deliberate file paste in a document row.
export function pasteIntoRow(event:import("react").ClipboardEvent<HTMLElement>,append:(files:FileList)=>void){
  if(event.defaultPrevented||!event.clipboardData.files.length)return;
  const target=event.target;
  if((target as HTMLElement).closest?.('textarea, [contenteditable="true"], input:not([type=file])'))return;
  event.preventDefault();
  append(event.clipboardData.files);
}

export const passportCopy={
  "fr": {
    "expiry": "Date d’expiration du passeport",
    "optional": "Minimum 7 mois · obligatoire",
    "valid": "Validité minimale respectée",
    "expired": "Passeport expiré à la date de référence.",
    "invalid": "Date d’expiration invalide.",
    "missing": "Renseignez la date d’expiration du passeport.",
    "rules": "7 mois calendaires à compter de la date de la demande.",
    "insufficient": "Validité insuffisante : 7 mois minimum requis.",
    "minimum": "Expiration minimale",
    "block": "Validité du passeport insuffisante : corrigez la date avant de continuer."
  },
  "en": {
    "expiry": "Passport expiry date",
    "optional": "Minimum 7 months · required",
    "valid": "Minimum validity met",
    "expired": "Passport expired on the reference date.",
    "invalid": "Invalid expiry date.",
    "missing": "Enter the passport expiry date.",
    "rules": "7 calendar months from the application date.",
    "insufficient": "Insufficient validity: at least 7 months required.",
    "minimum": "Earliest acceptable expiry",
    "block": "Insufficient passport validity: correct the date before continuing."
  },
  "ar": {
    "expiry": "تاريخ انتهاء صلاحية جواز السفر",
    "optional": "سبعة أشهر على الأقل · إلزامي",
    "valid": "الحد الأدنى للصلاحية مستوفى",
    "expired": "جواز السفر منتهي الصلاحية في التاريخ المرجعي.",
    "invalid": "تاريخ انتهاء غير صالح.",
    "missing": "أدخلوا تاريخ انتهاء صلاحية جواز السفر.",
    "rules": "سبعة أشهر تقويمية من تاريخ الطلب.",
    "insufficient": "الصلاحية غير كافية: سبعة أشهر على الأقل.",
    "minimum": "أقرب تاريخ انتهاء مقبول",
    "block": "صلاحية الجواز غير كافية: صححوا التاريخ قبل المتابعة."
  }
} as const;

export function PassportValidity({locale,today,departure,value,onChange,disabled}:{locale:Locale;today:string;departure:string;value:string;onChange:(v:string)=>void;disabled:boolean}){
 const t=passportCopy[locale],a=expiryAssessment(value,today,departure);
 return <div className="di-validity"><div className="ops-departure-heading"><label htmlFor="passport-expiry">{t.expiry} *</label></div>
 <DatePicker id="passport-expiry" name="passportExpiryEstimate" locale={locale} displayDayFirst defaultValue={value} todayValue={today} min={a.minimum??undefined} max="2100-12-31" placeholder={locale==="fr"?"JJ/MM/AAAA":"DD/MM/YYYY"} ariaLabel={t.expiry} disabled={disabled} required invalid={a.state==="invalid"||a.state==="expired"||a.state==="insufficient"} onValueChange={onChange}/>
 {a.state==="valid"?null:a.state==="missing"?<small>{t.optional}</small>:<PassportValiditySummary locale={locale} today={today} departure={departure} value={value}/>}
 </div>
}
export function PassportValiditySummary({locale,today,departure,value}:{locale:Locale;today:string;departure:string;value:string}){
 const t=passportCopy[locale],a=expiryAssessment(value,today,departure);
 const message=a.state==="missing"?t.missing:a.state==="invalid"?t.invalid:a.state==="expired"?t.expired:a.state==="insufficient"?t.insufficient:t.valid;
 const format=(v:string)=>formatCivilDate(v,locale);
 if(a.state==="valid")return <small>{t.expiry} · <bdi>{format(value)}</bdi></small>;
 return <div className="di-validity-result" data-risk="true" role="status"><strong>{message}</strong>{value&&a.days!==null?<small>{t.expiry}: <bdi>{format(value)}</bdi></small>:null}{a.minimum?<small>{t.minimum}: <bdi>{format(a.minimum)}</bdi> · {t.rules}</small>:null}</div>
}
