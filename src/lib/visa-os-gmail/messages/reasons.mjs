// Never copy a free-text field into an email. A recognized instruction maps
// to local copy. An ambiguous replacement stays inside the authenticated portal.
const instruction=value=>String(value??'').normalize('NFKC').toLowerCase()
  .replace(/\s+/gu,' ').trim().replace(/^[^.!?؛؟]*[?؟].*$/u,'').split(/[.!?؛؟]/u,1)[0];
export function replacement(note,doc,t) {
  const line=instruction(note);
  if(!line||/(?:pas de problème|aucun défaut|no problem|لا مشكلة|pas (?:flou|expir|signer|coup|incompl|besoin)|not (?:blurr|expired|incompl|missing|required|to sign|cropped)|non (?:expir|flou)|n.est pas expir|aucune signature|sans flou|غير منتهي|لا يلزم)/u.test(line))return null;
  const choices=[];
  if(/flou|illisibl|non lisibl|pas lisibl|manque de (?:netteté|lisibilité)|blur|unreadable|illegib|not (?:clear|legible)|غير واضح|غير مقروء|مشوش|ضبابي/u.test(line))
    choices.push({reason:t("La copie manque de netteté.","The copy is not clear enough.","النسخة غير واضحة."),
      expected:doc+t(" · copie nette et lisible"," · clear, legible copy"," · نسخة واضحة ومقروءة")});
  if(/expir(?:é|ed)|périm|validité (?:insuffisante|trop courte)|insufficient validity|منتهي|منتهية|انتهاء الصلاحية/u.test(line))
    choices.push({reason:t("La validité de la pièce est insuffisante.","The document does not meet the validity requirement.","مدة صلاحية المستند غير كافية."),
      expected:doc+t(" · version en cours de validité"," · valid version"," · نسخة سارية الصلاحية")});
  if(/signature (?:est )?(?:requise|absente|manquante|obligatoire)|sans signature|non signé|pas signé|manque (?:la |une )?signature|signer|unsigned|not signed|missing signature|signature (?:required|missing)|توقيع مطلوب|بدون توقيع|غير موقّ?ع/u.test(line))
    choices.push({reason:t("Une signature est requise.","A signature is required.","التوقيع مطلوب."),
      expected:doc+t(" · version signée"," · signed version"," · نسخة موقّعة")});
  if(/coup[ée]|incompl|(?:page|partie|verso|recto|bord) (?:[0-9]+ )?manqu|tronqu|rogn|crop|missing (?:page|part|back)|(?:page|back) missing|ناقص|مقطوع|غير كامل/u.test(line))
    choices.push({reason:t("La copie est incomplète.","The copy is incomplete.","النسخة غير مكتملة."),
      expected:doc+t(" · copie complète, sans découpe"," · complete, uncropped copy"," · نسخة كاملة غير مقصوصة")});
  if(/mauvais document|mauvaise pièce|wrong document|incorrect document|autre voyageur|wrong person|مستند خاطئ/u.test(line))
    choices.push({reason:t("La pièce ne correspond pas à la demande.","This is not the requested document.","المستند لا يطابق الطلب."),expected:doc});
  return choices.length===1?choices[0]:null;
}
export function cancellationReason(note,t) {
  const line=instruction(note);
  const consult=t("Consultez le motif dans votre dossier.","See the reason in your application.","اطّلع على السبب في ملف الطلب.");
  if(/(?:\b(?:pas|non|jamais|plus|avant|aucun|si|not|never|before|no|if|pending)\b|لم |غير |ليس |لا يزال)/u.test(line))return consult;
  if(/(?:déjà (?:été )?|a été |est )(?:transmis|envoyé|déposé)|already (?:been )?(?:forwarded|submitted|sent)|has been forwarded|تم إرسال|أُرسل الطلب/u.test(line))
    return t("Le dossier a déjà été transmis.","The application has already been forwarded.","أُرسل الطلب بالفعل.");
  if(/(?:en cours de traitement|traitement (?:du dossier )?(?:déjà |a )?(?:commencé|démarré|lancé)|processing has started|in progress|قيد المعالجة|بدأت معالجة)/u.test(line))
    return t("Le traitement du dossier a commencé.","Processing has started.","بدأت معالجة الطلب.");
  if(/délai.*(?:dépassé|expiré)|hors délai|deadline (?:has )?passed|too late|انقضت مهلة/u.test(line))
    return t("Le délai d’annulation est dépassé.","The cancellation deadline has passed.","انقضت مهلة الإلغاء.");
  return consult;
}
