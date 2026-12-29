// A preset is saved as plain public guidance in the existing request. Never
// infer multiple instructions from fragments of an unstructured note.
export const corrections = [
  { label:['Copie floue','Blurred copy','نسخة غير واضحة'],
    guidance:['Copie floue. Déposez une copie nette et lisible.','Blurred copy. Upload a clear, legible copy.','النسخة غير واضحة. ارفع نسخة واضحة ومقروءة.'],
    reason:['La copie manque de netteté.','The copy is not clear enough.','النسخة غير واضحة.'],
    expected:['Copie nette et lisible','Clear, legible copy','نسخة واضحة ومقروءة'] },
  { label:['Copie sombre','Too dark','نسخة داكنة'],
    guidance:['Copie trop sombre. Reprenez la photo avec un bon éclairage.','Copy too dark. Take a new picture in good light.','النسخة داكنة جدًا. أعد التصوير بإضاءة جيدة.'],
    reason:['La copie est trop sombre.','The copy is too dark.','النسخة داكنة جدًا.'],
    expected:['Bon éclairage','Good lighting','إضاءة جيدة'] },
  { label:['Copie incomplète','Incomplete copy','نسخة ناقصة'],
    guidance:['Copie incomplète. Montrez la pièce entière, sans découpe.','Incomplete copy. Show the entire document without cropping.','النسخة ناقصة. أظهر المستند كاملًا دون قص.'],
    reason:['La copie est incomplète.','The copy is incomplete.','النسخة غير مكتملة.'],
    expected:['Copie complète, sans découpe','Complete, uncropped copy','نسخة كاملة دون قص'] },
  { label:['Signature absente','Missing signature','توقيع ناقص'],
    guidance:['Signature absente. Déposez une version signée.','Missing signature. Upload a signed version.','التوقيع ناقص. ارفع نسخة موقّعة.'],
    reason:['Une signature est requise.','A signature is required.','التوقيع مطلوب.'],
    expected:['Version signée','Signed version','نسخة موقّعة'] },
  { label:['Pièce expirée','Expired document','مستند منتهي الصلاحية'],
    guidance:['La pièce est expirée. Déposez une version en cours de validité.','The document has expired. Upload a valid version.','انتهت صلاحية المستند. ارفع نسخة سارية.'],
    reason:['La pièce est expirée.','The document has expired.','انتهت صلاحية المستند.'],
    expected:['Version en cours de validité','Valid version','نسخة سارية الصلاحية'] },
  { label:['Autre document','Wrong document','مستند مختلف'],
    guidance:['Mauvais document. Déposez la pièce indiquée dans la demande.','Wrong document. Upload the document listed in the request.','المستند لا يطابق الطلب. ارفع المستند المطلوب.'],
    reason:['La pièce ne correspond pas à la demande.','This is not the requested document.','المستند لا يطابق الطلب.'],
    expected:['Pièce indiquée dans la demande','Document listed in the request','المستند المذكور في الطلب'] }
];

export function selectedCorrections(value) {
  const lines=String(value??'').trim().split(/\r?\n/u);
  if(lines.length>corrections.length)return [];
  const items=lines.map(line=>corrections.find(option=>option.guidance.includes(line.trim())));
  return items.every(Boolean)&&new Set(items).size===items.length?items:[];
}
