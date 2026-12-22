import { localizedDocTypeName, type UiLocale } from "@/lib/ui-i18n";

const agencyTypes = [
  {codes:["INSURANCE","TRAVEL_INSURANCE"], en:"Travel insurance", fr:"Assurance voyage", ar:"تأمين السفر"},
  {codes:["EMPLOYMENT_CERT","EMPLOYMENT_CERTIFICATE"], en:"Employment certificate", fr:"Attestation de travail", ar:"شهادة عمل"},
  {codes:["INVITATION_LETTER"], en:"Invitation letter", fr:"Lettre d’invitation", ar:"خطاب الدعوة"},
  {codes:["ACCOMMODATION_PROOF"], en:"Proof of accommodation", fr:"Justificatif d’hébergement", ar:"إثبات الإقامة"},
  {codes:["MARRIAGE_CERT","MARRIAGE_CERTIFICATE"], en:"Marriage certificate", fr:"Acte de mariage", ar:"عقد الزواج"},
];

// Some older programmes repeat the English seed name in every locale column.
// Use their agency translation without replacing an actual custom translation.
export function agencyDocumentName(code:string,name:string,locale:UiLocale,configured?:string|null) {
  const override=configured?.trim();
  const english=(override||name).trim().toLowerCase();
  const match=agencyTypes.find(type=>type.en.toLowerCase()===english);
  if(match)return match[locale];
  if(override)return override;
  const byCode=agencyTypes.find(type=>type.codes.includes(code));
  return byCode?.[locale]??localizedDocTypeName(code,name,locale);
}
