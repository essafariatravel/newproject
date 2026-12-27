// Fixed copy below the HTML heading, in French, Arabic and English.
// The layout supplies the action, expiry, security notice and support line.
const copy = {
  REGISTRATION_RECEIVED: [
    'Notre équipe va étudier le dossier de votre agence. Pour le moment, vous n’avez aucune autre démarche à faire.',
    'شكرًا لتعريفنا بوكالتك. سيراجع فريقنا ملفك، ولا يلزمك اتخاذ أي إجراء في الوقت الحالي.',
    'Our team will review your agency’s application. There’s nothing else you need to do right now.',
  ],
  REGISTRATION_SUBMITTED: [
    'Dans la rubrique Inscriptions, vérifiez les informations et les pièces transmises par l’agence avant de vous prononcer.',
    'راجع بيانات الوكالة والمستندات التي أرفقتها في قسم التسجيلات قبل اتخاذ القرار.',
    'Open Registrations to check the agency’s details and supporting documents before you make a decision.',
  ],
  REGISTRATION_INFORMATION: [
    'Répondez à cet e-mail pour savoir quels renseignements nous aideront à poursuivre l’examen de votre dossier.',
    'ردّ على هذه الرسالة لمعرفة المعلومات التي نحتاج إليها لمواصلة دراسة ملفك.',
    'Reply to this email to find out what information we need to continue reviewing your application.',
  ],
  REGISTRATION_FOLLOWUP: [
    'Ouvrez le lien pour voir les documents attendus et les déposer en ligne. Nous pourrons alors reprendre l’examen de votre dossier.',
    'افتح الرابط للاطّلاع على المستندات المطلوبة وإيداعها عبر البوابة حتى نتمكن من متابعة دراسة ملفك.',
    'Use the link to see which documents we need and upload them online. We can then continue reviewing your application.',
  ],
  REGISTRATION_FILES_RECEIVED: [
    'L’agence a complété son dossier. Retrouvez les documents déposés dans la rubrique Inscriptions pour reprendre votre examen.',
    'أودعت الوكالة المستندات المطلوبة. يمكنك مواصلة دراسة الملف في قسم التسجيلات.',
    'The agency has uploaded the documents you requested. Open Registrations to continue your review.',
  ],
  REGISTRATION_APPROVED: [
    'Une fois votre compte activé, vous pourrez vous connecter à votre espace agence pour déposer et suivre vos demandes de visa.',
    'بعد تفعيل حسابك، يمكنك الدخول إلى مساحة وكالتك لتقديم طلبات التأشيرة ومتابعتها.',
    'Once your account is active, sign in to your agency workspace to submit and track visa applications.',
  ],
  REGISTRATION_DECLINED: [
    'Notre équipe a pris cette décision après examen du dossier de votre agence. Merci de l’intérêt que vous portez à ESSAFARIA.',
    'اتخذ فريقنا هذا القرار بعد دراسة ملف وكالتك. نشكرك على اهتمامك بالسفارية.',
    'Our team reached this decision after reviewing your agency’s application. Thank you for your interest in ESSAFARIA.',
  ],
  REGISTRATION_ACTIVATION: [
    'Nous avons approuvé l’inscription de votre agence. Créez votre mot de passe pour déposer votre premier dossier de visa.',
    'وافقنا على تسجيل وكالتك. أنشئ كلمة مرور للدخول إلى مساحتك وتقديم أول طلب تأشيرة.',
    'We’ve approved your agency’s registration. Set your password to open your workspace and submit your first visa application.',
  ],
  AGENCY_ONBOARDED: [
    'Pour commencer, connectez-vous au portail et vérifiez les informations de votre agence dans son profil.',
    'للبدء، سجّل الدخول إلى البوابة وراجع بيانات وكالتك في ملفها التعريفي.',
    'Start by signing in to the portal and checking the details in your agency profile.',
  ],
  ACTIVATION: [
    'Nous avons approuvé votre accès au portail. Utilisez le lien ci-dessous pour terminer l’activation de votre compte.',
    'وافقنا على طلبك للدخول إلى البوابة. استخدم الرابط أدناه لاختيار كلمة المرور وإتمام التفعيل.',
    'We’ve approved your portal access. Use the link below to set your password and finish setting up your account.',
  ],
  ACCOUNT_READY: [
    'Vous pouvez maintenant vous connecter à votre espace agence pour préparer et suivre les dossiers de vos voyageurs.',
    'يمكنك الآن الدخول إلى مساحة وكالتك لإعداد ملفات التأشيرة الخاصة بالمسافرين ومتابعتها.',
    'Sign in to your agency workspace to prepare and track visa applications for your travellers.',
  ],
  RECOVERY_REQUESTED: [
    'Vérifiez la demande dans votre espace d’administration avant de délivrer un lien de récupération.',
    'تحقّق من الطلب في مساحة الإدارة قبل إصدار رابط استعادة الحساب.',
    'Check the request in your admin workspace before issuing an account recovery link.',
  ],
  PASSWORD_RESET: [
    'Utilisez le lien ci-dessous pour réinitialiser votre mot de passe et retrouver l’accès à votre espace.',
    'استخدم الرابط أدناه لإعادة تعيين كلمة المرور واستعادة الوصول إلى حسابك.',
    'Use the link below to reset your password and regain access to your workspace.',
  ],
  PASSWORD_CHANGED: [
    'Si vous n’êtes pas à l’origine de cette modification, contactez immédiatement notre équipe.',
    'إذا لم تُجرِ هذا التغيير بنفسك، فتواصل مع فريقنا فورًا.',
    'If you didn’t make this change, contact our team immediately.',
  ],
  APPLICATION_SUBMITTED: [
    'Suivez chaque étape de la demande de visa depuis votre espace agence pour tenir votre voyageur informé.',
    'تابع مراحل معالجة طلب التأشيرة في مساحة وكالتك لإبقاء المسافر على اطّلاع.',
    'Track the application in your agency workspace to keep your traveller informed at each stage.',
  ],
  APPLICATION_ASSIGNED: [
    'Retrouvez la demande de visa dans votre espace de gestion. Vérifiez son statut et les pièces disponibles pour assurer le suivi.',
    'افتح طلب التأشيرة في مساحة الإدارة وراجع حالته والمستندات المتاحة لمتابعة الملف.',
    'Open the visa application in your staff workspace and check its current status and documents before you proceed.',
  ],
  STATUS_CHANGED: [
    'Ouvrez le suivi de la demande pour connaître la prochaine étape et vérifier si votre agence doit intervenir.',
    'راجع تفاصيل الطلب لمعرفة الخطوة التالية وما إذا كان على وكالتك اتخاذ أي إجراء.',
    'Check the application to see what comes next and whether your agency needs to take action.',
  ],
  MESSAGE_POSTED: [
    'Connectez-vous à votre espace agence pour lire le message de notre équipe et y répondre dans le dossier.',
    'ادخل إلى مساحة وكالتك لقراءة رسالة فريقنا ومتابعة المحادثة ضمن الملف.',
    'Sign in to your agency workspace to read our team’s message and reply in the application thread.',
  ],
  APPLICATION_DECISION: [
    'Pour connaître le résultat de la demande de visa, connectez-vous à votre espace agence et ouvrez le dossier du voyageur.',
    'لمعرفة نتيجة طلب التأشيرة، سجّل الدخول إلى مساحة وكالتك وافتح ملف المسافر.',
    'Sign in to your agency workspace and open the traveller’s application to see the outcome.',
  ],
  APPLICATION_COMPLETED: [
    'Vous pouvez consulter le récapitulatif de la demande de visa dans votre espace agence.',
    'يمكنك الاطّلاع على ملخص طلب التأشيرة في مساحة وكالتك.',
    'Open your agency workspace to review the summary of the visa application.',
  ],
  DOCUMENTS_REQUIRED: [
    'La liste du dossier distingue les documents que vous avez déjà déposés de ceux que nous attendons encore.',
    'تبيّن لك القائمة المستندات التي أودعتها بالفعل وتلك التي لا تزال مطلوبة.',
    'The checklist shows which documents you’ve already uploaded and which ones we still need.',
  ],
  DOCUMENT_REQUESTED: [
    'Consultez les consignes dans votre espace agence, puis ajoutez le document demandé directement au dossier du voyageur.',
    'راجع التعليمات في مساحة وكالتك، ثم أرفق المستند المطلوب مباشرة بملف المسافر.',
    'Read the instructions in your agency workspace, then upload the requested document directly to the traveller’s application.',
  ],
  DOCUMENT_REQUEST_FULFILLED: [
    'L’agence a déposé le document dans le dossier du voyageur. Ouvrez-le pour vérifier qu’il répond à la demande.',
    'أرفقت الوكالة المستند بملف المسافر. افتحه للتحقق من مطابقته للطلب.',
    'The agency has uploaded the document to the traveller’s application. Open it to check that it meets the request.',
  ],
  DOCUMENT_ACCEPTED: [
    'Consultez la liste du dossier pour vérifier si d’autres documents sont attendus.',
    'افتح قائمة المستندات للتحقّق مما إذا كان ملف المسافر يحتاج إلى مستندات أخرى.',
    'Check the document list to see whether we need anything else for this application.',
  ],
  DOCUMENT_REJECTED: [
    'Ouvrez le dossier du voyageur pour connaître le motif et savoir comment remplacer le document.',
    'ستجد سبب الرفض وتعليمات استبدال المستند في ملف المسافر ضمن مساحة وكالتك.',
    'Open the traveller’s application to see why and how to replace the document.',
  ],
  RESUBMISSION_REQUIRED: [
    'Consultez les corrections demandées dans votre espace agence avant de déposer à nouveau le document.',
    'راجع التعديلات المطلوبة في مساحة وكالتك قبل إعادة إيداع المستند.',
    'Review the requested changes in your agency workspace before uploading the document again.',
  ],
  CANCELLATION_REQUESTED: [
    'Ouvrez le dossier de visa dans votre espace de gestion pour examiner la demande de l’agence avant de vous prononcer.',
    'افتح ملف التأشيرة في مساحة الإدارة لمراجعة طلب الوكالة قبل اتخاذ القرار.',
    'Open the visa application in your staff workspace and review the agency’s request before making a decision.',
  ],
  CANCELLATION_APPROVED: [
    'Ouvrez le dossier de visa concerné pour consulter le détail de l’opération dans votre espace agence.',
    'يمكنك مراجعة تفاصيل العملية في ملف التأشيرة المعني ضمن مساحة وكالتك.',
    'Open the visa application in your agency workspace to review the details of the cancellation.',
  ],
  CANCELLATION_REFUSED: [
    'Connectez-vous à votre espace agence pour lire la réponse de notre équipe dans le dossier de visa concerné.',
    'سجّل الدخول إلى مساحة وكالتك لقراءة ردّ فريقنا في ملف التأشيرة المعني.',
    'Sign in to your agency workspace and open the visa application to read our team’s response.',
  ],
  TOPUP_REQUESTED: [
    'Une agence souhaite créditer son portefeuille. Consultez sa demande et vérifiez son statut dans votre espace de gestion.',
    'ترغب وكالة في إضافة رصيد إلى محفظتها. راجع طلبها وتحقّق من حالته في مساحة الإدارة.',
    'An agency has asked to add funds to its wallet. Open the request in your staff workspace to check its status.',
  ],
  WALLET_TOPUP_DECIDED: [
    'Ouvrez la rubrique Portefeuille de votre espace agence pour connaître la décision prise sur votre demande.',
    'افتح قسم المحفظة في مساحة وكالتك للاطّلاع على نتيجة طلبك.',
    'Open the Wallet section of your agency workspace to see the decision on your request.',
  ],
  WALLET_ADJUSTED: [
    'Retrouvez le détail de cet ajustement dans l’historique des opérations de votre portefeuille.',
    'راجع سجل العمليات في محفظتك للاطّلاع على تفاصيل هذا التعديل.',
    'Check your wallet’s transaction history for details of this adjustment.',
  ],
  PRICE_ADJUSTED: [
    'Consultez le détail de l’ajustement appliqué à la demande de visa dans votre espace agence.',
    'راجع تفاصيل التعديل المالي الخاص بطلب التأشيرة في مساحة وكالتك.',
    'Open your agency workspace to review the adjustment to the visa application fee.',
  ],
  APPLICATION_CREATED: [
    'Ouvrez votre espace agence pour retrouver la demande de visa et consulter son état d’avancement.',
    'افتح مساحة وكالتك للاطّلاع على طلب التأشيرة ومتابعة حالته.',
    'Open your agency workspace to find the visa application and check its status.',
  ],
  REGISTRATION_REJECTED: [
    'Après examen du dossier de votre agence, notre équipe a mis à jour le statut de votre inscription dans le portail.',
    'بعد دراسة ملف وكالتك، حدّث فريقنا حالة طلب التسجيل في البوابة.',
    'Our team has reviewed your agency’s application. You can check the registration status in the portal.',
  ],
};

const staff = {
  ACCOUNT_READY: [
    'Connectez-vous au portail pour accéder à votre espace de gestion.',
    'سجّل الدخول إلى البوابة للوصول إلى مساحة الإدارة.',
    'Sign in to the portal to open your staff workspace.',
  ],
  APPLICATION_SUBMITTED: [
    'Une agence a transmis une demande de visa. Ouvrez votre espace de gestion pour examiner le dossier du voyageur.',
    'قدّمت وكالة طلب تأشيرة. افتح مساحة الإدارة لمراجعة ملف المسافر.',
    'An agency has submitted a visa application. Open your staff workspace to review the traveller’s file.',
  ],
  STATUS_CHANGED: [
    'Consultez le suivi de la demande dans votre espace de gestion pour connaître la dernière mise à jour et la prochaine étape.',
    'راجع تفاصيل الطلب في مساحة الإدارة لمعرفة آخر تحديث والخطوة التالية.',
    'Check the application in your staff workspace for the latest update and the next step.',
  ],
  MESSAGE_POSTED: [
    'Ouvrez la conversation dans le dossier de visa pour lire le message de l’agence et lui répondre.',
    'افتح المحادثة في ملف التأشيرة لقراءة رسالة الوكالة والردّ عليها.',
    'Open the conversation in the visa application to read the agency’s message and reply.',
  ],
};

export function lead(type, lang, audience) {
  if (typeof type !== 'string' || !Object.hasOwn(copy, type)) throw new TypeError('UNSUPPORTED_PORTAL_MESSAGE');
  const row = audience === 'staff' && Object.hasOwn(staff, type) ? staff[type] : copy[type];
  return row[lang === 'ar' ? 1 : lang === 'en' ? 2 : 0];
}
