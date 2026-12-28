import {clean,dateTime,mask,money,requireFact,support,words} from './common.mjs';

// HTML, preheader and plain text share a projection of verified business facts.
// Free-text notes, filenames, balances and message bodies never enter the copy.
function cents(value) {
  const [d,f='']=value.split('.');
  return BigInt(d)*100n+BigInt(f.padEnd(2,'0'));
}

export function editorial(input,locale) {
  const t=words(locale),{facts:f,type}=input;
  const pair=(label,value,latin=false)=>({label,value,latin});
  const at=(label,value=f.at)=>pair(label,dateTime(value,locale));
  const ref=()=>clean(f.reference);
  const dest=()=>clean(f.destination);
  const trip=()=>[dest(),clean(f.visa)];
  const serial=title=>title+' · '+ref();
  const agency=t('Agence','Agency','الوكالة');
  const decision=t('Décision','Decision','القرار');
  const traveller=t('Voyageur','Traveller','المسافر');
  const credit=t('Crédit','Credited','تاريخ الإيداع');
  const requested=t('Montant demandé','Requested amount','المبلغ المطلوب');
  const transaction=t('Opération','Transaction','العملية');
  const caseLink=t('Voir le dossier','View application','عرض الطلب');
  const walletLink=t('Voir le crédit','View credit','عرض الإيداع');
  const agencyWallet=t('Portefeuille de l’agence','Agency wallet','محفظة الوكالة');
  const topup=t('Voir la recharge','View top-up','عرض طلب الشحن');
  const details=()=>[...(f.traveller?[pair(traveller,clean(f.traveller))]:[]),at(decision)];
  const header=type==='TOPUP_REQUESTED'?t('Équipe financière','Finance team','الفريق المالي'):
    ['PASSWORD_CHANGED','ACTIVATION_REMINDER'].includes(type)?t('Sécurité du compte','Account security','أمان الحساب'):
    t('Portail partenaires','Partner portal','بوابة الشركاء');
  const model=(art,title,lead,action,rows,extra={})=>{
    const reference=f.reference?ref():'';
    const route=f.applicationId?trip():[];
    const preview=[...route,lead||rows[0]?.value].filter(Boolean).join(' · ');
    return {art,header,reference,route,title,lead,action,rows,preview,subject:reference?serial(title):title,...extra};
  };

  switch(type){
  case 'ACCOUNT_READY': {
    const title=t('Votre espace agence est actif','Your agency portal is active','تم تفعيل فضاء وكالتك');
    return model('ready',title,t('Vous pouvez maintenant déposer et suivre les demandes de visa de votre agence.',
      'Sign in to submit a visa application or track your agency’s cases.',
      'سجّل الدخول لإيداع طلب تأشيرة أو متابعة طلبات وكالتك.'),
      t('Me connecter','Sign in','تسجيل الدخول'),
      [pair(agency,clean(f.agency)),at(t('Activation','Activated','التفعيل'))],
      {preview:t('Vous pouvez déposer et suivre vos demandes de visa.','You can now submit and track visa applications.','يمكنك الآن إيداع طلبات التأشيرة ومتابعتها.')});
  }
  case 'PASSWORD_CHANGED':{
    const title=t('Votre mot de passe a été modifié','Your password has changed','تم تغيير كلمة المرور');
    return model('secure',title,t('Si vous avez effectué ce changement, vous n’avez rien à faire.',
      'If you made this change, no action is needed.','إذا غيّرت كلمة المرور بنفسك، فلا يلزمك أي إجراء.'),'',
      [pair(t('Compte','Account','الحساب'),mask(input.to),true),at(t('Modification','Changed','وقت التغيير'))],{
        preview:t('Vérifiez le compte et l’heure du changement.','Check which account changed and when.','تحقق من الحساب وتوقيت التغيير.'),
        warning:t('Ce n’était pas vous ?','Wasn’t you?','لم تغيّرها بنفسك؟'),
        note:t('Répondez immédiatement à cet e-mail pour prévenir notre équipe. Ne communiquez jamais votre mot de passe.',
          'Reply to this email immediately to alert our team. Never share your password.',
          'ردّ على هذا البريد فورًا لإبلاغ فريقنا. لا تشارك كلمة مرورك مع أي شخص.'),
      });
  }
  case 'FIRST_SUBMISSION':
  case 'APPLICATION_SUBMITTED':{
    const first=type==='FIRST_SUBMISSION',n=f.travellers;
    requireFact(Number.isSafeInteger(n)&&n>0&&n<=10000);
    const title=first?t('Votre premier dossier est déposé','Your first application has been submitted','أودعتم أول طلب تأشيرة'):
      t('Dossier déposé','Application submitted','تم إيداع الطلب');
    const next={
      review:t('Nous allons vérifier les pièces du dossier.','Our team will review the documents.','سيراجع فريقنا مستندات الطلب.'),
      documents:t('Des pièces sont attendues. Consultez la liste dans le dossier.','Open the application to see which documents are needed.','افتح الطلب للاطّلاع على المستندات المطلوبة.'),
      processing:t('Vous pouvez suivre le traitement du dossier dans votre espace.','Track the application in your portal.','يمكنك متابعة الطلب في فضاء الوكالة.'),
    };
    requireFact(Object.hasOwn(next,f.next));
    const subject=first?serial(title):t(`Dossier ${ref()} déposé`,`Application ${ref()} submitted`,`تم إيداع الطلب ${ref()}`)+' · '+dest();
    const lead=(first?t('Félicitations ! ','Congratulations to your team! ','تهانينا لفريقكم. '):'')+next[f.next];
    return model(first?'first':'receipt',title,lead,t('Suivre le dossier','Track application','متابعة الطلب'),
      [...(f.formula?[pair(t('Formule','Service','الصيغة'),clean(f.formula))]:[]),
        pair(t(n===1?'Voyageur':'Voyageurs',n===1?'Traveller':'Travellers','عدد المسافرين'),String(n),true),
        at(t('Dépôt','Submitted','الإيداع'))],
      {subject,preview:clean(f.visa)+' · '+next[f.next]});
  }
  case 'MESSAGE_POSTED':{
    const n=f.count;
    requireFact(Number.isSafeInteger(n)&&n>=1&&n<=40);
    const one=n===1;
    const title=one?t('Nouveau message','New message','رسالة جديدة'):
      t(`${n} nouveaux messages`,`${n} new messages`,n===2?'رسالتان جديدتان':n<=10?`${n} رسائل جديدة`:`${n} رسالة جديدة`);
    const lead=t('L’équipe ESSAFARIA vous a écrit. Répondez depuis la messagerie du dossier.',
      one?'The ESSAFARIA team sent you a message. Reply in the application thread.':
        'The ESSAFARIA team has written to you. Reply in the application thread.',
      'راسلك فريق السفارية. يمكنك الردّ مباشرة في محادثة الطلب.');
    return model(one?'note':'thread',title,lead,t('Ouvrir la conversation','Open conversation','فتح المحادثة'),
      [at(one?t('Reçu le','Received','تاريخ الاستلام'):t('Dernier message','Last message','آخر رسالة'))],
      {subject:title+t(' · dossier ',' · application ',' · الطلب ')+ref()});
  }
  case 'APPLICATION_DECISION':{
    requireFact(['APPROVED','REJECTED'].includes(f.outcome));
    const yes=f.outcome==='APPROVED';
    const title=yes?t('Décision favorable','Visa approved','تمت الموافقة على التأشيرة'):
      t('Décision de refus','Visa application refused','رُفض طلب التأشيرة');
    const lead=yes?(f.traveller?
      t('La demande est approuvée. Le visa n’est pas encore disponible au téléchargement.',
        'The application was approved. The visa is not yet available to download.',
        'تمت الموافقة على الطلب. التأشيرة غير متاحة للتنزيل بعد.'):
      t('Consultez le dossier avant de confirmer la disponibilité du visa à chaque voyageur.',
        'Check the application before confirming visa availability for each traveller.',
        'تحقق من الطلب قبل تأكيد توفر التأشيرة لكل مسافر.')):
      t('La demande de visa a été refusée. Consultez la décision avant d’en informer le voyageur.',
        'Please review the decision in the portal before informing the traveller.',
        'اطّلع على القرار في فضاء الوكالة قبل إبلاغ المسافر.');
    return model(yes?'approved':'refused',title,lead,yes?caseLink:t('Consulter la décision','Review decision','الاطّلاع على القرار'),details());
  }
  case 'DOCUMENT_REQUESTED':{
    const title=t('Pièce à remplacer','Document to replace','مستند مطلوب استبداله');
    const name=clean(f.document),expect=clean(f.expected);
    return model('replace',title,'',t('Remplacer la pièce','Replace document','استبدال المستند'),
      [pair(traveller,clean(f.traveller)),pair(t('Pièce actuelle','Current document','المستند الحالي'),name),
        pair(t('Motif','Reason','السبب'),clean(f.reason)),pair(t('Pièce attendue','Required replacement','البديل المطلوب'),expect)],
      {preview:[name,clean(f.reason)].join(' · '),note:clean(f.rules,true)});
  }
  case 'CANCELLATION_APPROVED':{
    const r=f.refund;
    const title=t('Annulation acceptée','Cancellation approved','قُبل طلب الإلغاء');
    const scope=pair(t('Périmètre','Scope','نطاق الإلغاء'),clean(f.scope));
    if(!r)return model('cancelled',title,t('Le dossier est clos. Vous pouvez toujours consulter son historique.',
      'This application is closed. Its history is still available in your portal.',
      'أُغلق الطلب. لا يزال بإمكانك مراجعة سجلّه في فضاء الوكالة.'),caseLink,[scope,at(decision)]);
    const together=t('Annulation acceptée et remboursement crédité','Cancellation approved and refund credited','قُبل الإلغاء وأُعيد المبلغ إلى المحفظة');
    const value=money(r.amount,r.currency,locale);
    return model('returned',title,'',walletLink,
      [scope,at(decision),pair(transaction,clean(r.ledgerReference),true),
        ...(f.at.getTime()!==r.at.getTime()?[at(credit,r.at)]:[])],
      {subject:serial(together),preview:t('Le crédit figure dans votre portefeuille.','View the credit in your wallet.','يمكنك الآن مراجعة الإيداع في محفظتك.'),
        amount:value,amountLabel:t('Remboursement crédité sur le portefeuille de l’agence','Refund credited to the agency wallet','أُعيد المبلغ إلى محفظة الوكالة'),positive:true});
  }
  case 'CANCELLATION_REFUSED':{
    const title=t('Annulation refusée','Cancellation declined','رُفض طلب الإلغاء');
    return model('continues',title,clean(f.reason),caseLink,
      [pair(t('État du dossier','Current status','حالة الطلب'),clean(f.status)),at(decision)],
      {note:t('Une question sur la décision ? Écrivez-nous depuis la messagerie du dossier.',
        'For questions about this decision, message us in the application thread.',
        'لأي استفسار عن القرار، راسلنا من خلال محادثة الطلب.')});
  }
  case 'WALLET_TOPUP_DECIDED':{
    requireFact(['CREDITED','REJECTED'].includes(f.outcome));
    const yes=f.outcome==='CREDITED';
    const amount=money(f.amount,f.currency,locale);
    const original=f.requested===undefined?'':money(f.requested,f.currency,locale);
    if(original)requireFact(yes&&cents(f.requested)>cents(f.amount));
    const title=original?t('Recharge partiellement créditée','Partial top-up credited','أُضيف جزء من مبلغ الشحن'):
      yes?t('Recharge créditée','Top-up credited','تم شحن المحفظة'):t('Recharge refusée','Top-up declined','رُفض طلب الشحن');
    const lead=original?t('Consultez le détail de la recharge pour vérifier l’écart.',
      'Review the top-up details to check the difference.','راجع تفاصيل طلب الشحن للتحقق من الفارق.'):
      yes?'':t('Aucun montant n’a été crédité. Consultez la demande avant de déposer un nouveau justificatif.',
          'No funds were credited. Check the request before submitting new proof of payment.',
          'لم يُضف أي مبلغ إلى الرصيد. راجع الطلب قبل إرسال إثبات دفع جديد.');
    return model(original?'partial':yes?'credited':'declined',title,lead,topup,
      [...(original?[pair(requested,original,true)]:[]),...(!yes?[pair(requested,amount,true)]:[]),at(yes?credit:decision)],
      {preview:yes?t('Votre portefeuille a été crédité. Consultez le détail de la recharge.','Your wallet has been credited. View the top-up details.','أُضيف الرصيد إلى محفظتك. راجع تفاصيل الشحن.'):lead,
       amount:yes?amount:'',positive:yes,amountLabel:original?t('Montant crédité','Amount credited','المبلغ المضاف'):agencyWallet});
  }
  case 'TOPUP_REQUESTED':{
    const title=t('Nouvelle recharge à vérifier','New top-up to review','طلب شحن جديد للمراجعة');
    return model('review',title,t('Vérifiez le montant et le justificatif de paiement avant de valider la recharge.',
      'Check the amount and proof of payment before approving the top-up.',
      'تحقق من المبلغ وإثبات الدفع قبل اعتماد طلب الشحن.'),
      t('Vérifier la recharge','Review top-up','مراجعة طلب الشحن'),
      [pair(agency,clean(f.agency)),pair(t('Mode','Method','طريقة الدفع'),clean(f.mode)),
        at(t('Demande','Requested','وقت الطلب'))],
      {amount:money(f.amount,f.currency,locale),amountLabel:requested,internal:true});
  }
  case 'VISA_READY':{
    const title=t('Le visa est prêt','The visa is ready','التأشيرة جاهزة');
    return model('visa',title,t('La demande est approuvée. Téléchargez le visa et vérifiez les informations du voyageur avant le départ.',
      'The application was approved. Download the visa and check the traveller’s details before departure.',
      'تمت الموافقة على الطلب. نزّل التأشيرة وتحقق من بيانات المسافر قبل المغادرة.'),
      t('Accéder au visa','View visa','عرض التأشيرة'),[pair(traveller,clean(f.traveller)),at(decision)],
      {subject:serial(t('Visa disponible','Visa ready','التأشيرة جاهزة'))+' · '+dest(),
        preview:t('La demande est approuvée. Le visa est disponible dans le dossier.','The visa has been approved and is ready to download.','تمت الموافقة على الطلب والتأشيرة متاحة للتنزيل.')});
  }
  case 'MISSING_DOCUMENTS':{
    requireFact(Array.isArray(f.items)&&f.items.length>0&&f.items.length<=100);
    const n=f.items.length,one=n===1;
    const single=t('Pièce à fournir','Document still needed','مستند مطلوب');
    const plural=t('Pièces à fournir','Documents still needed','مستندات مطلوبة');
    const title=one?single:t(`${n} pièces à fournir`,`${n} documents still needed`,n===2?'مستندان مطلوبان':
      n<=10?`${n} مستندات مطلوبة`:`المستندات المطلوبة (${n})`);
    return model('missing',title,'',one?t('Déposer la pièce','Upload document','رفع المستند'):t('Déposer les pièces','Upload documents','رفع المستندات'),
      f.items.map(item=>pair(clean(item.traveller),clean(item.document))),
      {subject:serial(one?single:plural),preview:[...trip(),title].join(' · ')});
  }
  case 'REFUND_CREDITED':{
    const title=t('Remboursement crédité','Refund credited','تم إيداع مبلغ الاسترداد');
    return model('refund',title,'',walletLink,
      [pair(t('Destination','Destination','الوجهة'),dest()),pair(transaction,clean(f.ledgerReference),true),at(credit)],
      {amount:money(f.amount,f.currency,locale),amountLabel:agencyWallet,positive:true,
       preview:t('Retrouvez le crédit dans le portefeuille de votre agence.','View the credit in your agency wallet.','راجع الإيداع في محفظة وكالتك.')});
  }
  case 'ACTIVATION_REMINDER':{
    const renew=f.renew===true;
    const title=renew?t('Demandez un nouveau lien','Request a new link','اطلب رابطًا جديدًا'):t('Activez votre espace agence','Activate your agency portal','فعّل فضاء وكالتك');
    return model(renew?'renew':'reminder',title,
      renew?t('Votre invitation a expiré. Écrivez-nous depuis votre adresse de connexion pour recevoir un nouveau lien.',
        'Your invitation has expired. Email us from your sign-in address to request a new link.',
        'انتهت صلاحية دعوتك. راسلنا من بريد تسجيل الدخول لطلب رابط جديد.'):
        t('Créez votre mot de passe pour terminer l’activation de votre compte.',
        'Create your password to finish setting up your account.','أنشئ كلمة مرورك لإتمام تفعيل حسابك.'),
      renew?t('Écrire à l’équipe','Email the team','مراسلة الفريق'):t('Activer mon compte','Activate my account','تفعيل حسابي'),
      [pair(agency,clean(f.agency)),...(renew?[pair(t('Contact','Contact','للتواصل'),support,true)]:
        [at(t('Lien valable jusqu’au','Link valid until','صالح حتى'),input.expiresAt)])],
      {note:renew?'':t('Ce lien est personnel et à usage unique. Ne le transférez pas.','This link is personal and works once. Do not forward it.','هذا الرابط شخصي ويُستخدم مرة واحدة. لا تشاركه مع أحد.')});
  }
  default:throw Error('MAIL_UNSUPPORTED');
  }
}
