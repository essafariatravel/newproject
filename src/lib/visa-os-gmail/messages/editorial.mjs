import { clean, dateTime, mask, money, requireFact, words } from './common.mjs';

// A single editorial model drives both MIME alternatives. Only human-readable,
// server-resolved facts appear here, never notification bodies or private notes.
export function editorial(input,locale) {
  const t=words(locale),{facts:f,type}=input;
  const at=()=>dateTime(f.at,locale);
  const ref=()=>clean(f.reference);
  const dest=()=>clean(f.destination);
  const destinationFr=()=>{
    const destination=dest();
    if(/^(?:le |la |l['’]|les )/i.test(destination))return destination;
    if(/^(?:Chine|France|Turquie|Thaïlande|Malaisie|Russie|Tunisie|Corée du Sud|Grande-Bretagne|Suisse|Pologne|Belgique|Grèce|Suède|Norvège|Finlande|République .+)$/i.test(destination))return 'la '+destination;
    if(/^(?:Royaume-Uni|Canada|Japon|Brésil|Vietnam|Maroc|Qatar|Mexique|Portugal|Liban|Sénégal|Pakistan|Koweït)$/i.test(destination))return 'le '+destination;
    if(/^(?:Inde|Italie|Indonésie|Allemagne|Espagne|Autriche|Australie|Arabie saoudite|Égypte|Irlande|Afrique du Sud|Azerbaïdjan|Ouzbékistan)$/i.test(destination))return 'l’'+destination;
    if(/^(?:Émirats arabes unis|États-Unis|Pays-Bas|Philippines|Maldives)$/i.test(destination))return 'les '+destination;
    return destination;
  };
  const amount=()=>money(f.amount,f.currency,locale);
  const reference=t('Référence','Reference','المرجع');
  const traveller=t('Voyageur','Traveller','المسافر');
  const agency=t('Agence','Agency','الوكالة');
  const time=t('Date et heure','Date and time','التاريخ والوقت');
  const visa=t('Type de visa','Visa type','نوع التأشيرة');
  const decision=t('Décision','Decision','القرار');
  const reason=t('Motif','Reason','السبب');
  const see=t('Ouvrir le dossier','Open application','فتح الطلب');
  const history=t('Voir l’historique','View wallet history','عرض سجل المحفظة');
  const pair=(label,value,ltr=false)=>({label,value,ltr});
  const referenceRow=()=>pair(reference,ref(),true);
  const caseRows=()=>[pair(t('Destination','Destination','الوجهة'),dest()),pair(visa,clean(f.visa))];
  const account=t('Sécurité du compte','Account security','أمان الحساب');
  const wallet=t('Portefeuille agence','Agency wallet','محفظة الوكالة');
  const view=(art,layout,subject,section,title,intro,rows,action='',note='',highlight='')=>
    ({art,layout,subject,section,title,intro,rows,action,note,highlight});

  switch(type){
  case 'ACCOUNT_READY': {
    const title=t('Votre espace agence est actif','Your agency portal is active','تم تفعيل فضاء وكالتك');
    return view('ready','confirm',title,t('Activation confirmée','Activation complete','اكتمل التفعيل'),title,
      t('Vous pouvez maintenant déposer et suivre vos dossiers de visa.','You can now submit and track visa applications.','يمكنك الآن إيداع طلبات التأشيرة ومتابعتها.'),
      [pair(agency,clean(f.agency)),pair(t('Activation','Activated','التفعيل'),at())],
      t('Me connecter','Sign in','تسجيل الدخول'));
  }
  case 'PASSWORD_CHANGED': {
    const title=t('Votre mot de passe a été modifié','Your password has changed','تم تغيير كلمة المرور');
    return view('secure','security',title,account,title,
      t('Si vous êtes à l’origine de cette modification, aucune action n’est requise.',
        'If you made this change, there is nothing else to do.','إذا أجريت هذا التغيير، فلا يلزمك أي إجراء.'),
      [pair(t('Compte','Account','الحساب'),mask(input.to),true),pair(time,at())],'',
      t('Vous ne reconnaissez pas cette modification\u00a0? Répondez immédiatement à cet e-mail pour prévenir notre équipe.',
      'Didn’t make this change? Reply to this email immediately to alert our team.',
      'لم تُجرِ هذا التغيير؟ ردّ على هذه الرسالة فورًا لإبلاغ فريقنا.'));
  }
  case 'FIRST_SUBMISSION':
  case 'APPLICATION_SUBMITTED':{
    const first=type==='FIRST_SUBMISSION',n=f.travellers;
    requireFact(Number.isSafeInteger(n)&&n>0&&n<=10000);
    const title=first?t('Votre premier dossier est déposé','Your first application has been submitted','أودعتم أول طلب تأشيرة'):
      t('Dossier déposé','Application submitted','تم إيداع الطلب');
    const next={
      review:t('Notre équipe va vérifier les pièces du dossier. Vous pourrez suivre son avancement dans votre espace.',
        'Our team will review the documents. Track progress in your portal.','سيراجع فريقنا مستندات الطلب. يمكنك متابعة التقدم في فضاء الوكالة.'),
      documents:t('Consultez la liste des pièces à fournir dans le dossier.','Open the application to see which documents to provide.','افتح الطلب للاطّلاع على المستندات المطلوبة.'),
      processing:t('Consultez le dossier pour suivre son traitement.','Open the application to follow its progress.','افتح الطلب لمتابعة معالجته.'),
    };
    requireFact(Object.hasOwn(next,f.next));
    const subject=first?title:t(`Dossier ${ref()} déposé`,`Application ${ref()} submitted`,`تم إيداع الطلب ${ref()}`)+' · '+dest();
    return view(first?'first':'receipt',first?'milestone':'receipt',subject,
      first?t('Premier dépôt','First submission','أول إيداع'):t('Reçu de dépôt','Submission receipt','إيصال الإيداع'),title,
      (first?t('Bravo pour ce premier dépôt. ','Congratulations on your first submission. ','تهانينا لفريقكم. '):'')+next[f.next],
      [...caseRows(),...(f.formula?[pair(t('Formule','Service','الصيغة'),clean(f.formula))]:[]),
        pair(t('Voyageurs','Travellers','عدد المسافرين'),String(n),true),pair(t('Dépôt','Submitted','الإيداع'),at())],
      t('Suivre le dossier','Track application','متابعة الطلب'),'',ref());
  }
  case 'MESSAGE_POSTED':{
    const title=t('Nouveau message','New message','رسالة جديدة');
    return view('note','message',title+t(' · dossier ',' · application ',' · الطلب ')+ref(),ref(),title,
      t('Un membre de notre équipe vous a écrit. Lisez son message et répondez dans la conversation du dossier.',
        'Our team has sent you a message. Read it and reply in the application conversation.',
        'لديك رسالة من فريقنا. يمكنك قراءتها والرد عليها في محادثة الطلب.'),
      [pair(t('De','From','من'),'ESSAFARIA VISA OS'),...caseRows(),pair(t('Reçu le','Received','تاريخ الاستلام'),at())],
      t('Lire le message','Read message','قراءة الرسالة'));
  }
  case 'APPLICATION_DECISION':{
    requireFact(['APPROVED','REJECTED'].includes(f.outcome));
    const yes=f.outcome==='APPROVED';
    const title=yes?t('Décision favorable','Visa approved','تمت الموافقة على التأشيرة'):t('Décision de refus','Visa refused','رُفض طلب التأشيرة');
    return view(yes?'approved':'refused',yes?'confirm':'letter',title+' · '+ref(),ref(),title,
      yes?t('La demande de visa a été approuvée. Consultez votre dossier pour vérifier si le visa est disponible.',
        'The application has been approved. Check your application in the portal for visa availability.',
        'تمت الموافقة على الطلب. راجع ملف الطلب في فضاء الوكالة للتحقق من توفر التأشيرة.'):
        t('Consultez la décision dans le dossier avant d’en informer le voyageur.',
        'The visa application was refused. Review the decision in the portal before informing the traveller.',
        'رُفض طلب التأشيرة. اطّلع على القرار في فضاء الوكالة قبل إبلاغ المسافر.'),
      [...caseRows(),...(f.traveller?[pair(traveller,clean(f.traveller))]:[]),pair(decision,at())],
      yes?see:t('Consulter la décision','Review decision','الاطّلاع على القرار'));
  }
  case 'DOCUMENT_REQUESTED':{
    const title=t('Pièce à remplacer','Document to replace','مستند مطلوب استبداله');
    return view('replace','replace',title+' · '+ref(),ref(),title,
      [dest(),clean(f.visa),clean(f.traveller)].join(' · '),
      [pair(t('Pièce actuelle','Current document','المستند الحالي'),clean(f.document)),pair(reason,clean(f.reason)),
        pair(t('Pièce attendue','Required replacement','البديل المطلوب'),clean(f.expected)),
        ...(f.rules?[pair(t('Formats et taille','File types and size','الصيغ والحجم'),clean(f.rules))]:[])],
      t('Remplacer la pièce','Replace document','استبدال المستند'));
  }
  case 'CANCELLATION_APPROVED':{
    const title=t('Annulation acceptée','Cancellation approved','قُبل طلب الإلغاء');
    return view('cancelled','receipt',title+' · '+ref(),t('Annulation','Cancellation','الإلغاء'),title,
      t('L’annulation est enregistrée. Vous pouvez consulter le détail dans votre espace.',
        'The cancellation is recorded. You can view the details in your portal.',
        'تم تسجيل الإلغاء. يمكنك الاطّلاع على التفاصيل في فضاء الوكالة.'),
      [pair(t('Éléments annulés','Cancelled','نطاق الإلغاء'),clean(f.scope)),...caseRows(),pair(decision,at())],see,'',ref());
  }
  case 'CANCELLATION_REFUSED':{
    const title=t('Annulation refusée','Cancellation declined','رُفض طلب الإلغاء');
    return view('continues','letter',title+' · '+ref(),ref(),title,
      t('Votre demande d’annulation n’a pas été acceptée. Pour toute question, écrivez-nous depuis le dossier.',
        'Your cancellation request was declined. Contact us in the application if you have any questions.',
        'لم يُقبل طلب الإلغاء. لأي استفسار، راسلنا من داخل الطلب.'),
      [pair(reason,clean(f.reason)),pair(t('État du dossier','Current status','حالة الطلب'),clean(f.status)),...caseRows(),pair(decision,at())],see);
  }
  case 'WALLET_TOPUP_DECIDED':{
    requireFact(['CREDITED','REJECTED'].includes(f.outcome));
    const yes=f.outcome==='CREDITED';
    const title=yes?t('Recharge créditée','Top-up credited','أُضيف مبلغ التعبئة'):t('Recharge refusée','Top-up declined','رُفض طلب التعبئة');
    return view(yes?'credited':'declined',yes?'credit':'decline',title+' · '+ref(),wallet,title,
      yes?t('Ce montant a été ajouté au solde de votre agence.','This amount was added to your agency balance.','أُضيف هذا المبلغ إلى رصيد وكالتك.'):
          t('Cette demande n’a donné lieu à aucun crédit.','No funds were credited for this request.','لم يُضف أي مبلغ إلى الرصيد لهذا الطلب.'),
      [referenceRow(),pair(yes?t('Crédit','Credited','تاريخ الإضافة'):decision,at()),
        ...(!yes&&f.reason?[pair(reason,clean(f.reason))]:[])],history,'',amount());
  }
  case 'TOPUP_REQUESTED':{
    const title=t('Nouvelle recharge à vérifier','Review a top‑up','طلب تعبئة جديد للمراجعة');
    return view('review','review',title+' · '+ref(),t('Équipe financière','Finance team','الفريق المالي'),title,
      t('Vérifiez la demande et son justificatif dans l’espace sécurisé.','Check the request and payment proof in the staff portal.','راجع الطلب وإثبات الدفع في بوابة الموظفين.'),
      [pair(agency,clean(f.agency)),referenceRow(),pair(t('Mode de paiement','Payment method','طريقة الدفع'),clean(f.mode)),pair(t('Demande','Requested','وقت الطلب'),at())],
      t('Vérifier la recharge','Review top-up','مراجعة التعبئة'),'',amount());
  }
  case 'VISA_READY':{
    const title=t(`Votre visa pour ${destinationFr()} est prêt`,`Your visa for ${dest()} is ready`,`تأشيرتك إلى ${dest()} جاهزة`);
    return view('visa','milestone',title,ref(),title,
      t('La demande a été approuvée. Téléchargez le visa depuis votre espace et vérifiez les informations du voyageur avant le départ.',
        'The visa has been approved. Download it from your portal and check the traveller’s details before departure.',
        'تمت الموافقة على التأشيرة. نزّلها من فضاء وكالتك وتحقق من بيانات المسافر قبل المغادرة.'),
      [pair(traveller,clean(f.traveller)),pair(visa,clean(f.visa)),pair(decision,at())],
      t('Accéder au visa','View visa','عرض التأشيرة'));
  }
  case 'MISSING_DOCUMENTS':{
    requireFact(Array.isArray(f.items)&&f.items.length>0&&f.items.length<=100);
    const title=t('Pièces à fournir','Documents still needed','مستندات مطلوبة');
    return view('missing','list',title+' · '+ref(),ref(),title,[dest(),clean(f.visa)].join(' · '),
      f.items.map(x=>pair(clean(x.traveller),clean(x.document))),
      t('Déposer les pièces','Upload documents','رفع المستندات'),
      t('Seules les pièces encore attendues figurent ici.','Only outstanding documents are listed here.','تظهر هنا المستندات التي ما زلنا ننتظرها فقط.'));
  }
  case 'REFUND_CREDITED':{
    const title=t('Remboursement crédité','Refund credited','أُعيد المبلغ إلى المحفظة');
    return view('refund','refund',title+' · '+ref(),wallet,title,
      t('Le remboursement a été enregistré sur le portefeuille de votre agence.','The refund was credited to your agency wallet.','أُضيف مبلغ الاسترداد إلى محفظة وكالتك.'),
      [pair(t('Dossier','Application','الطلب'),ref(),true),pair(t('Destination','Destination','الوجهة'),dest()),pair(t('Crédit','Credited','تاريخ الإضافة'),at())],
      history,'',amount());
  }
  case 'ACTIVATION_REMINDER':{
    const renew=f.renew===true;
    const title=renew?t('Demandez un nouveau lien','Request a new link','اطلب رابطًا جديدًا'):t('Activez votre espace agence','Activate your agency portal','فعّل فضاء وكالتك');
    return view('reminder','reminder',title,t('Invitation','Invitation','دعوة التفعيل'),title,
      renew?t('Le premier lien a expiré. Écrivez à notre équipe depuis votre adresse de connexion pour demander une nouvelle invitation.',
        'The first link has expired. Email our team from your sign-in address to request a new invitation.',
        'انتهت صلاحية الرابط الأول. راسل فريقنا من بريد تسجيل الدخول لطلب دعوة جديدة.'):
        t('Il vous reste à créer votre mot de passe pour accéder à votre espace.','Create your password to finish setting up your account.','أنشئ كلمة المرور لإتمام تفعيل حسابك.'),
      [pair(agency,clean(f.agency)),...(renew?[]:[pair(t('Lien valable jusqu’au','Link valid until','صالح حتى'),dateTime(input.expiresAt,locale))])],
      renew?t('Demander un lien','Request a link','طلب رابط جديد'):t('Activer mon compte','Activate my account','تفعيل حسابي'),renew?'':agencyPrivacy(t));
  }
  default:throw Error('MAIL_UNSUPPORTED');
  }
}

function agencyPrivacy(t) {
  return t('Ce lien est personnel et à usage unique. Ne le transférez pas.','This link is personal and works once. Do not forward it.','هذا الرابط شخصي ويُستخدم مرة واحدة. لا تشاركه مع أحد.');
}
