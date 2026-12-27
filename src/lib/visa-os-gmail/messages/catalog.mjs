// Les notifications et les inscriptions utilisent des textes fixes.
// Le contenu du portail (voyageurs, justificatifs, montants, liens) reste privé.
const catalog = {
  APPLICATION_SUBMITTED: {
    fr: ['Demande transmise', 'La demande de visa a été transmise. Vous pouvez suivre son traitement dans le portail.'],
    ar: ['تم إرسال الطلب', 'تم إرسال طلب التأشيرة. يمكنك متابعة مراحل معالجته عبر البوابة.'],
    en: ['Application submitted', 'The visa application has been submitted. You can track its progress in the portal.'],
  },
  STATUS_CHANGED: {
    fr: ['Le statut a changé', 'Le statut de la demande de visa a changé. Consultez le suivi dans le portail pour connaître la prochaine étape.'],
    ar: ['تغيّرت حالة الطلب', 'تغيّرت حالة طلب التأشيرة. راجع تفاصيل الطلب في البوابة لمعرفة الخطوة التالية.'],
    en: ['Application status changed', 'The status of the visa application has changed. Check the portal for the next step.'],
  },
  DOCUMENTS_REQUIRED: {
    fr: ['Pièces à vérifier', 'Consultez la liste des pièces dans le portail pour vérifier les documents attendus et ceux déjà déposés.'],
    ar: ['مراجعة المستندات', 'راجع قائمة المستندات في البوابة لمعرفة ما تم إيداعه وما لا يزال مطلوبًا.'],
    en: ['Check the document list', 'Open the checklist in the portal to see which documents have been uploaded and which are still required.'],
  },
  DOCUMENT_REQUESTED: {
    fr: ['Une pièce est demandée', 'Consultez la demande dans votre espace agence et déposez la pièce directement dans le portail.'],
    ar: ['مطلوب مستند', 'اطّلع على الطلب في مساحة الوكالة وأرفق المستند المطلوب مباشرة عبر البوابة.'],
    en: ['A document is required', 'Sign in to your agency workspace to review the request and upload the document directly to the portal.'],
  },
  DOCUMENT_REJECTED: {
    fr: ['Pièce non acceptée', 'Une pièce n’a pas été acceptée. Consultez le motif et les consignes de remplacement dans le portail.'],
    ar: ['لم يُقبل أحد المستندات', 'لم يُقبل أحد المستندات المقدّمة. راجع السبب وتعليمات الاستبدال في البوابة.'],
    en: ['Document not accepted', 'A document was not accepted. Check the portal for the reason and instructions on how to replace it.'],
  },
  RESUBMISSION_REQUIRED: {
    fr: ['Nouvel envoi nécessaire', 'Consultez les corrections demandées dans le portail avant de soumettre à nouveau les éléments concernés.'],
    ar: ['إعادة الإرسال مطلوبة', 'راجع التصحيحات المطلوبة في البوابة قبل إعادة إرسال العناصر المعنية.'],
    en: ['Resubmission required', 'Review the requested changes in the portal before resubmitting the items concerned.'],
  },
  DOCUMENT_ACCEPTED: {
    fr: ['Pièce acceptée', 'Une pièce a été acceptée. Consultez la liste des documents dans le portail pour voir si d’autres pièces sont attendues.'],
    ar: ['تم قبول مستند', 'تم قبول أحد المستندات. راجع القائمة في البوابة للتأكد مما إذا كانت هناك مستندات أخرى مطلوبة.'],
    en: ['Document accepted', 'A document has been accepted. Check the list in the portal to see if any other documents are required.'],
  },
  APPLICATION_COMPLETED: {
    fr: ['Traitement terminé', 'Le traitement de la demande de visa est terminé. Consultez le récapitulatif dans le portail.'],
    ar: ['اكتملت معالجة الطلب', 'اكتملت معالجة طلب التأشيرة. يمكنك الاطّلاع على ملخّص الطلب في البوابة.'],
    en: ['Processing complete', 'Processing is complete for the visa application. Open the portal to review the summary.'],
  },
  APPLICATION_DECISION: {
    fr: ['Une décision est disponible', 'Connectez-vous à votre espace agence pour consulter la décision.'],
    ar: ['القرار متاح الآن', 'سجّل الدخول إلى مساحة الوكالة للاطلاع على القرار.'],
    en: ['A decision is available', 'Sign in to your agency workspace to view the decision.'],
  },
  PRICE_ADJUSTED: {
    fr: ['Ajustement financier', 'Un ajustement financier a été enregistré sur une demande de visa. Consultez le détail de l’opération dans le portail.'],
    ar: ['تسوية مالية', 'تم تسجيل تسوية مالية تخص طلب تأشيرة. يمكنك الاطّلاع على تفاصيل العملية في البوابة.'],
    en: ['Financial adjustment', 'A financial adjustment has been recorded for a visa application. Open the portal to review the transaction.'],
  },
  WALLET_ADJUSTED: {
    fr: ['Solde du portefeuille modifié', 'Le solde du portefeuille a été ajusté. Consultez le détail de l’opération dans l’historique du portail.'],
    ar: ['تعديل رصيد المحفظة', 'تم تعديل رصيد المحفظة. يمكنك الاطّلاع على التفاصيل في سجل العمليات داخل البوابة.'],
    en: ['Wallet balance adjusted', 'The wallet balance has been adjusted. Open the transaction history in the portal to review the details.'],
  },
  APPLICATION_CREATED: {
    fr: ['Demande créée', 'Une demande de visa a été créée. Ouvrez le portail pour consulter son état d’avancement.'],
    ar: ['تم إنشاء طلب', 'تم إنشاء طلب تأشيرة. يمكنك متابعة حالته عبر البوابة.'],
    en: ['Application created', 'A visa application has been created. Open the portal to check its status.'],
  },
  APPLICATION_ASSIGNED: {
    fr: ['Attribution d’une demande', 'Une demande de visa a été attribuée. Consultez les détails de sa prise en charge dans le portail.'],
    ar: ['إسناد طلب تأشيرة', 'تم إسناد طلب تأشيرة للمتابعة. يمكنك مراجعة تفاصيل الإسناد في البوابة.'],
    en: ['Application assigned', 'A visa application has been assigned. Open the portal to review the assignment details.'],
  },
  MESSAGE_POSTED: {
    fr: ['Nouveau message', 'Un nouveau message est disponible. Connectez-vous au portail pour le lire et y répondre.'],
    ar: ['رسالة جديدة', 'وصلت رسالة جديدة. سجّل الدخول إلى البوابة لقراءتها والرد عليها.'],
    en: ['New message', 'You have a new message. Sign in to the portal to read it and reply.'],
  },
  REGISTRATION_SUBMITTED: {
    fr: ['Inscription à examiner', 'Une agence a envoyé une demande d’inscription. Consultez-la dans l’espace de gestion des inscriptions.'],
    ar: ['طلب تسجيل للمراجعة', 'قدّمت وكالة طلب تسجيل. يمكنك مراجعته في قسم إدارة التسجيلات.'],
    en: ['Registration for review', 'An agency has submitted a registration request. Review it in the registrations section.'],
  },
  REGISTRATION_APPROVED: {
    fr: ['Inscription approuvée', 'L’inscription de votre agence a été approuvée. Une fois votre compte activé, vous pourrez accéder à votre espace agence.'],
    ar: ['تمت الموافقة على التسجيل', 'تمت الموافقة على تسجيل وكالتك. يمكنك الدخول إلى مساحة الوكالة بعد تفعيل حسابك.'],
    en: ['Registration approved', 'Your agency’s registration has been approved. You can open your agency workspace once your account is active.'],
  },
  REGISTRATION_REJECTED: {
    fr: ['Inscription non retenue', 'La demande d’inscription n’a pas été retenue. Vous pouvez consulter son statut dans le portail.'],
    ar: ['لم يُقبل طلب التسجيل', 'لم يُقبل طلب التسجيل. يمكنك مراجعة حالته في البوابة.'],
    en: ['Registration declined', 'The registration request was declined. You can review its status in the portal.'],
  },
  AGENCY_ONBOARDED: {
    fr: ['Espace agence créé', 'Un espace agence a été créé. Consultez les informations de l’agence dans le portail.'],
    ar: ['إنشاء مساحة الوكالة', 'تم إنشاء مساحة للوكالة. يمكنك مراجعة بيانات الوكالة في البوابة.'],
    en: ['Agency workspace created', 'An agency workspace has been created. Open the portal to review the agency details.'],
  },
  TOPUP_REQUESTED: {
    fr: ['Demande de recharge reçue', 'Une demande de recharge du portefeuille a été enregistrée. Consultez son statut dans le portail.'],
    ar: ['استلام طلب شحن المحفظة', 'تم تسجيل طلب لشحن المحفظة. يمكنك متابعة حالته في البوابة.'],
    en: ['Top-up request received', 'A wallet top-up request has been recorded. Open the portal to check its status.'],
  },
  WALLET_TOPUP_DECIDED: {
    fr: ['Décision sur la recharge', 'Une décision a été rendue sur la demande de recharge. Consultez le résultat dans la rubrique Portefeuille.'],
    ar: ['قرار بشأن شحن المحفظة', 'صدر قرار بشأن طلب شحن المحفظة. يمكنك الاطّلاع على النتيجة في قسم المحفظة.'],
    en: ['Top-up decision available', 'A decision has been made on the top-up request. Open the wallet section to view the result.'],
  },
  DOCUMENT_REQUEST_FULFILLED: {
    fr: ['Pièce demandée reçue', 'La pièce demandée a été déposée. Vous pouvez la vérifier dans le portail.'],
    ar: ['استلام المستند المطلوب', 'تم إيداع المستند المطلوب. يمكنك مراجعته في البوابة.'],
    en: ['Requested document received', 'The requested document has been uploaded. You can review it in the portal.'],
  },
  REGISTRATION_RECEIVED: {
    fr: ['Demande d’inscription reçue', 'Nous avons reçu la demande d’inscription de votre agence. Notre équipe va l’examiner. Vous n’avez rien à faire pour le moment.'],
    ar: ['استلمنا طلب تسجيل وكالتك', 'استلمنا طلب تسجيل وكالتك وسيُراجعه فريقنا. لا يلزمك اتخاذ أي إجراء حاليًا.'],
    en: ['Registration request received', 'We have received your agency’s registration request. Our team will review it. You do not need to take any action at this stage.'],
  },
  REGISTRATION_DECLINED: {
    fr: ['Réponse à votre inscription', 'Après examen, nous n’avons pas pu accepter la demande d’inscription de votre agence.'],
    ar: ['الرد على طلب التسجيل', 'بعد المراجعة، تعذّر علينا قبول طلب تسجيل وكالتك.'],
    en: ['Your registration request', 'After reviewing your agency’s registration request, we were unable to approve it.'],
  },
  REGISTRATION_INFORMATION: {
    fr: ['Inscription à compléter', 'Nous avons besoin de précisions pour poursuivre l’examen de votre inscription. Répondez à ce message pour connaître la marche à suivre.'],
    ar: ['استكمال طلب التسجيل', 'نحتاج إلى توضيحات لمتابعة دراسة طلب التسجيل. يُرجى الرد على هذه الرسالة لمعرفة الخطوات المطلوبة.'],
    en: ['More information needed', 'We need more information to continue reviewing your registration request. Please reply to this email for instructions.'],
  },
  PASSWORD_CHANGED: {
    fr: ['Mot de passe modifié', 'Le mot de passe de votre compte a été modifié. Si vous n’êtes pas à l’origine de ce changement, contactez immédiatement notre équipe.'],
    ar: ['تم تغيير كلمة المرور', 'تم تغيير كلمة مرور حسابك. إذا لم تقم بهذا التغيير، فتواصل مع فريقنا فورًا.'],
    en: ['Password changed', 'Your account password has been changed. If you did not make this change, contact our team immediately.'],
  },
  CANCELLATION_REQUESTED: {
    fr: ['Annulation à examiner', 'Une agence a demandé l’annulation d’une demande de visa. Consultez la demande d’annulation dans votre espace de gestion.'],
    ar: ['طلب إلغاء للمراجعة', 'طلبت وكالة إلغاء طلب تأشيرة. يمكنك مراجعة طلب الإلغاء في مساحة الإدارة.'],
    en: ['Cancellation for review', 'An agency has requested the cancellation of a visa application. Review the request in your staff workspace.'],
  },
  CANCELLATION_APPROVED: {
    fr: ['Annulation acceptée', 'La demande d’annulation a été acceptée. Consultez le détail de cette opération dans votre espace agence.'],
    ar: ['تم قبول طلب الإلغاء', 'تم قبول طلب الإلغاء. يمكنك مراجعة تفاصيل العملية في مساحة الوكالة.'],
    en: ['Cancellation approved', 'The cancellation request has been approved. Open your agency workspace to review the details.'],
  },
  CANCELLATION_REFUSED: {
    fr: ['Annulation refusée', 'La demande d’annulation a été refusée. Consultez la réponse dans votre espace agence.'],
    ar: ['تم رفض طلب الإلغاء', 'تم رفض طلب الإلغاء. يمكنك الاطّلاع على الرد في مساحة الوكالة.'],
    en: ['Cancellation declined', 'The cancellation request was declined. You can review the response in your agency workspace.'],
  },
  RECOVERY_REQUESTED: {
    fr: ['Récupération d’accès à valider', 'Une demande de récupération d’accès attend votre validation. Examinez-la dans l’espace d’administration avant de délivrer un lien de récupération.'],
    ar: ['طلب استعادة الوصول', 'ينتظر طلب استعادة الوصول موافقتك. راجع الطلب في مساحة الإدارة قبل إصدار رابط الاستعادة.'],
    en: ['Access recovery request', 'An account recovery request is awaiting your approval. Review it in the admin workspace before issuing a recovery link.'],
  },
  REGISTRATION_FILES_RECEIVED: {
    fr: ['Pièces complémentaires reçues', 'Une agence a déposé des pièces pour compléter son inscription. Vous pouvez les examiner dans la rubrique Inscriptions.'],
    ar: ['استلام مستندات إضافية', 'أودعت وكالة مستندات إضافية لاستكمال التسجيل. يمكنك مراجعتها في قسم التسجيلات.'],
    en: ['Additional documents received', 'An agency has submitted additional documents for its registration. You can review them in the registrations section.'],
  },
  ACCOUNT_READY: {
    fr: ['Accès au portail activé', 'Votre accès au portail est activé. Vous pouvez maintenant vous connecter à votre espace agence.'],
    ar: ['تم تفعيل حسابك', 'تم تفعيل حسابك على البوابة. يمكنك الآن تسجيل الدخول إلى مساحة الوكالة.'],
    en: ['Portal access activated', 'Your portal access is now active. You can sign in to your agency workspace.'],
  },
};

export const UPDATE_TYPES = Object.freeze(Object.keys(catalog));

export function updateCopy(type, language) {
  if (typeof type !== 'string' || !Object.hasOwn(catalog, type)) {
    throw new TypeError('UNSUPPORTED_PORTAL_MESSAGE');
  }
  const [subject, message] = catalog[type][language];
  // Les demandeurs sans compte n'ont pas encore accès à l'espace partenaire.
  const showPortal = !['REGISTRATION_RECEIVED', 'REGISTRATION_DECLINED', 'REGISTRATION_INFORMATION'].includes(type);
  return { subject, message, showPortal };
}
