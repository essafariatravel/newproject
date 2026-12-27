import type { Locale, RequestRow } from "./register-data";

const labels={
  select:["Sélectionner","Select","تحديد"],finish:["Terminer","Done","تم"],home:["Accueil","Home","الرئيسية"],
  singular:["dossier","application","طلب"],plural:["dossiers","applications","طلبات"],
  pageName:["Page","Page","الصفحة"],of:["sur","of","من"],priorityShort:["Priorité","Priority","الأولوية"],
  replacement:["À remplacer","Replace","للاستبدال"],attached:["Pièces jointes","Attachments","المرفقات"],
  journey:["Étapes du dossier","Application stages","مراحل الطلب"],
  stageSubmit:["Réception","Received","الاستلام"],
  stageCheck:["Vérification","Review","المراجعة"],
  stageProcess:["Traitement","Processing","المعالجة"],
  stageEmbassy:["Ambassade","Embassy","السفارة"],
  stageDecision:["Décision","Decision","القرار"],
  readyVisa:["Visa disponible","Visa available","التأشيرة متاحة"],
  saveView:["Mémoriser cette vue","Save this view","حفظ هذا العرض"],
  replaceView:["Remplacer la vue enregistrée","Replace saved view","استبدال العرض المحفوظ"],
  savedView:["Vue enregistrée pour cette session","View saved for this session","تم حفظ العرض لهذه الجلسة"],
  removeView:["Retirer la vue","Remove saved view","حذف العرض المحفوظ"],
  removedView:["Vue retirée","View removed","تم حذف العرض"],
  undo:["Annuler","Undo","تراجع"],
  myView:["Ma vue","My view","عرضي"],
  exitView:["Quitter ma vue","Exit my view","مغادرة عرضي"],
  selectBatch:["Joindre en lot","Attach multiple files","إرفاق عدة ملفات"],
  mismatch:["Sélectionnez un fichier par pièce libre au maximum.","Select at most one file per available slot.","اختاروا ملفًا واحدًا لكل وثيقة شاغرة كحد أقصى."],
  checkOrder:["Vérifiez que chaque fichier correspond à la pièce demandée.","Check each file against its request.","تأكدوا من مطابقة كل ملف للوثيقة المطلوبة."],
  swap:["Intervertir les fichiers","Swap files","تبديل الملفين"],
  sentBatch:["Pièces reçues","Files received","تم استلام الوثائق"],
  nextPending:["Passer au dossier suivant à compléter","Go to the next incomplete case","الانتقال إلى الطلب التالي المطلوب استكماله"],
  timelineEmpty:["Aucune étape enregistrée.","No steps recorded.","لا توجد مراحل مسجّلة."],
  docsEmpty:["Aucune pièce transmise.","No files submitted.","لم يتم إرسال أي وثيقة."],
  messagesEmpty:["Aucun message sur ce dossier.","No messages on this case.","لا توجد رسائل لهذا الطلب."],
  finance:["Détail financier","Transaction details","التفاصيل المالية"],
  noCharge:["Aucune opération enregistrée.","No transactions recorded.","لا توجد عمليات مسجلة."],
  before:["Solde avant","Balance before","الرصيد قبل"],
  after:["Solde après","Balance after","الرصيد بعد"],
  net:["Montant net payé","Net amount paid","صافي المبلغ المدفوع"],
  download:["Télécharger","Download","تنزيل"],
  fullThread:["Conversation complète","Full conversation","المحادثة الكاملة"],
  agency:["Votre agence","Your agency","وكالتكم"],
  unavailablePanel:["Chargement impossible.","Could not load details.","تعذّر تحميل التفاصيل."],
  openSection:["Voir le détail","View details","عرض التفاصيل"],
  caseFile:["Pièces transmises","Submitted files","الوثائق المرسلة"],

  prevCase:["Dossier précédent","Previous application","الطلب السابق"],
  nextCase:["Dossier suivant","Next application","الطلب التالي"],
  onPage:["Sur cette page","On this page","في هذه الصفحة"],
  pendingCancel:["Annulation en attente","Cancellation pending","طلب الإلغاء قيد المراجعة"],
  receivedByTeam:["ESSAFARIA a reçu le dossier et va vérifier les pièces.","ESSAFARIA received the application and will check the documents.","استلمت ESSAFARIA الطلب وستراجع الوثائق."],
  reviewing:["ESSAFARIA vérifie les pièces. Aucune action requise pour le moment.","ESSAFARIA is checking the documents. No action is needed right now.","تراجع ESSAFARIA الوثائق. لا يلزمكم اتخاذ أي إجراء حاليًا."],
  processing:["ESSAFARIA suit la demande. Votre agence n’a aucune pièce à fournir pour le moment.","ESSAFARIA is following up. No further documents are requested at this time.","تتابع ESSAFARIA الطلب. لا توجد وثائق أخرى مطلوبة حاليًا."],
  embassy:["En attente de la réponse de l’ambassade.","Waiting for a response from the embassy.","بانتظار رد السفارة."],
  cancelReview:["ESSAFARIA examine votre demande d’annulation.","ESSAFARIA is reviewing your cancellation request.","تراجع ESSAFARIA طلب الإلغاء."],
  checkDecision:["Consulter la décision","View decision","عرض القرار"],
  viewAll:["Voir tous les dossiers","View all applications","عرض جميع الطلبات"],
  title:["Dossiers","Applications","الطلبات"],search:["Nom, passeport ou référence","Name, passport or reference","الاسم أو جواز السفر أو المرجع"],
  all:["Tous","All","الكل"],attention:["À compléter","To complete","للاستكمال"],active:["En cours","Active","النشطة"],completed:["Terminés","Completed","المنتهية"],
  traveller:["Voyageur","Traveller","المسافر"],country:["Destination","Destination","الوجهة"],status:["État du dossier","Case status","حالة الطلب"],activity:["Activité","Activity","النشاط"],
  normal:["Vue normale","Standard view","عرض عادي"],compact:["Vue compacte","Compact view","عرض مضغوط"],
  sort:["Trier par","Sort by","ترتيب حسب"],recent:["Dernière activité","Latest activity","أحدث نشاط"],submitted:["Dernier dépôt","Latest submission","آخر إيداع"],oldest:["Création la plus ancienne","Oldest created","الأقدم إنشاءً"],priority:["Action requise en premier","Action first","المطلوب أولاً"],name:["Voyageur, A à Z","Traveller A to Z","اسم المسافر تصاعديًا"],reverseName:["Voyageur, Z à A","Traveller Z to A","اسم المسافر تنازليًا"],earliest:["Activité la plus ancienne","Earliest activity","أقدم نشاط"],
  allCountries:["Toutes les destinations","All destinations","كل الوجهات"],allStatuses:["Tous les statuts","All statuses","كل الحالات"],allViews:["Tous les dossiers","All applications","كل الطلبات"],
  removeFilter:["Retirer le filtre","Remove filter","إزالة عامل التصفية"],resetFilters:["Réinitialiser","Reset filters","إعادة الضبط"],
  filters:["Filtres","Filters","التصفية"],reset:["Tout effacer","Clear all","مسح الكل"],clear:["Effacer","Clear","مسح"],apply:["Appliquer","Apply","تطبيق"],views:["Suivi","Follow-up","المتابعة"],unread:["Messages non lus","Unread messages","رسائل غير مقروءة"],cancellation:["Annulations en attente","Pending cancellations","إلغاءات معلقة"],stale:["Sans activité depuis 7 jours","Inactive for 7 days","بلا نشاط منذ 7 أيام"],decision:["Décisions","Decisions","القرارات"],missing:["Pièces manquantes","Missing files","وثائق ناقصة"],
  close:["Fermer","Close","إغلاق"],more:["Actions pour","Actions for","إجراءات"],copy:["Copier la référence","Copy reference","نسخ المرجع"],copied:["Référence copiée","Reference copied","تم نسخ المرجع"],copyError:["Copie impossible","Could not copy","تعذر النسخ"],
  docs:["Documents","Documents","الوثائق"],messages:["Messages","Messages","الرسائل"],history:["Historique","History","السجل"],open:["Ouvrir le dossier","Open application","فتح الطلب"],byCountry:["Filtrer par destination","Filter by destination","تصفية حسب الوجهة"],
  received:["Fichier reçu","File received","تم استلام الملف"],review:["L’équipe ESSAFARIA vérifiera cette pièce.","The ESSAFARIA team will review this file.","سيراجع فريق ESSAFARIA هذه الوثيقة."],next:["Poursuivre","Continue","متابعة"],upload:["Confirmer l’envoi","Confirm upload","تأكيد الإرسال"],failed:["Envoi interrompu","Upload interrupted","توقف الإرسال"],retry:["Réessayer","Try again","إعادة المحاولة"],sending:["Envoi en cours…","Uploading…","جارٍ الإرسال…"],added:["Ajouté","Added","تمت الإضافة"],replace:["Remplacer","Replace","استبدال"],add:["Ajouter","Add","إضافة"],remove:["Retirer","Remove","إزالة"],preview:["Aperçu","Preview","معاينة"],
  hint:["Déposez ou collez un fichier ici","Drop or paste a file here","اسحب ملفًا أو الصقه هنا"],size:["2 Mo max.","Up to 2 MB","حتى ٢ م.ب"],invalid:["Sélectionnez un seul fichier valide de 2 Mo maximum.","Choose a valid file up to 2 MB.","اختر ملفًا صالحًا لا يتجاوز ٢ م.ب."],closed:["Cette demande n’est plus accessible. Consultez le dossier.","This request is no longer available. Open the case.","هذا الطلب لم يعد متاحًا. راجع الملف."],
  done:["Tout est à jour","You’re all caught up","كل شيء محدّث"],none:["Aucun dossier à compléter.","There are no outstanding files.","لا توجد طلبات لاستكمالها."],empty:["Aucun dossier trouvé","No matching applications","لا توجد طلبات مطابقة"],newCase:["Nouvelle demande","New application","طلب جديد"],prev:["Précédent","Previous","السابق"],forward:["Suivant","Next","التالي"],page:["Par page","Per page","في الصفحة"],loading:["Mise à jour…","Updating…","جارٍ التحديث…"],unavailable:["Actualisation impossible. Les résultats précédents restent affichés.","Could not update. Previous results are still shown.","تعذر التحديث. ما زالت النتائج السابقة معروضة."],
  estimate:["Délai indicatif","Estimated time","المدة التقديرية"],elapsed:["Durée","Duration","المدة"],fee:["Frais","Fees","الرسوم"],waiting:["À ajouter","To add","للإضافة"],stats:["Détails du dossier","Case details","تفاصيل الطلب"],cancel:["Suivre l’annulation","Track cancellation","متابعة الإلغاء"],request:["À fournir","Requested","مطلوب"],ackHint:["Le fichier reste ajouté. Vérifiez sa réception en réessayant.","Your file is still here. Retry to check its receipt.","الملف محفوظ هنا. أعد المحاولة للتحقق من الاستلام."],
} as const;
export function registerCopy(locale:Locale){
  const i={fr:0,en:1,ar:2}[locale] as 0|1|2;
  return Object.fromEntries(Object.entries(labels).map(([k,v])=>[k,v[i]])) as Record<keyof typeof labels,string>;
}
export function requestText(r:RequestRow,locale:Locale,verb=false){
  if(locale==="ar")return (r.replace?"استبدال ":"إضافة ")+r.label;
  if(locale==="en")return (r.replace?"Replace ":"Add ")+r.label;
  const name=r.label.toLocaleLowerCase("fr");
  const article=/^(passeport|billet|justificatif|relevé|certificat|formulaire|visa)\b/u.test(name)?"le ":/^(photo|réservation|lettre|copie)\b/u.test(name)?"la ":/^(acte|attestation|assurance|invitation)\b/u.test(name)?"l’":"";
  if(verb)return (r.replace?"Remplacer ":"Ajouter ")+(article?article+name:r.label);
  return r.label+(r.replace?" à remplacer":" à fournir");
}
