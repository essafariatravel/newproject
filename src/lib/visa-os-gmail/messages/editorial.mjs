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
      {preview:t('Vous pouvez vous connecter et déposer un dossier de visa.','You can now sign in and submit a visa application.','يمكنك الآن تسجيل الدخول وإيداع طلب تأشيرة.')});
  }
  case 'PASSWORD_CHANGED':{
    const title=t('Votre mot de passe a été modifié','Your password has changed','تم تغيير كلمة المرور');
    return model('secure',title,t('Si vous avez effectué ce changement, vous n’avez rien à faire.',
      'If you made this change, no action is needed.','إذا غيّرت كلمة المرور بنفسك، فلا يلزمك أي إجراء.'),'',
      [pair(t('Compte','Account','الحساب'),mask(input.to),true),at(t('Modification','Changed','وقت التغيير'))],{
        preview:t('Si vous ne reconnaissez pas ce changement, prévenez notre équipe.','If you don’t recognize this change, alert our team.','إذا لم تُجرِ هذا التغيير، فأبلغ فريقنا.'),
        warning:t('Ce n’était pas vous ?','Didn’t change your password?','لم تغيّرها بنفسك؟'),
        note:t('Répondez immédiatement à cet e-mail pour prévenir notre équipe. Ne communiquez jamais votre mot de passe.',
          'Reply to this email immediately to alert our team. Never share your password.',
          'ردّ على هذا البريد فورًا لإبلاغ فريقنا. لا تشارك كلمة مرورك مع أي شخص.'),
      });
  }
  case 'FIRST_SUBMISSION':
  case 'APPLICATION_SUBMITTED':{
    const first=type==='FIRST_SUBMISSION',n=f.travellers;
    requireFact(Number.isSafeInteger(n)&&n>0&&n<=10000);
    const title=first?t('Votre premier dossier est déposé','Your first application has been submitted','تم إيداع أول طلب تأشيرة لك'):
      t('Dossier déposé','Application submitted','تم إيداع الطلب');
    const next={
      review:t('Notre équipe va vérifier les pièces.','Our team will review the documents.','سيراجع فريقنا المستندات.'),
      documents:t('Complétez le dossier avec les pièces demandées.','Upload the requested documents to complete the application.','أكمل الطلب برفع المستندات المطلوبة.'),
      processing:t('Suivez l’avancement du dossier dans votre espace.','Track progress in your portal.','تابع تقدّم الطلب في فضاء الوكالة.'),
    };
    requireFact(Object.hasOwn(next,f.next));
    const subject=serial(f.next==='documents'?t('Dépôt à compléter','Documents needed','مستندات مطلوبة'):first?t('Premier dépôt','First application','أول طلب'):t('Dépôt reçu','Application received','استلمنا الطلب'));
    const who=t(n===1?'1 voyageur':`${n} voyageurs`,n===1?'1 traveller':`${n} travellers`,
      n===1?'مسافر واحد':n===2?'مسافران':n<=10?`${n} مسافرين`:`${n} مسافرًا`);
    const route=[...trip(),who];
    const lead=(first&&f.next!=='documents'?t('Félicitations ! ','Congratulations! ','تهانينا. '):'')+next[f.next];
    const action=f.next==='documents'?t('Déposer les pièces','Upload documents','رفع المستندات'):
      t('Suivre le dossier','Track application','متابعة الطلب');
    const rows=[];
    if(f.group){
      const {position:p,total:g}=f.group;
      requireFact(n===1&&Number.isInteger(p)&&Number.isInteger(g)&&g>=2&&g<=5&&p>=1&&p<=g);
      rows.push(pair(t('Groupe','Group','المجموعة'),t(`Dossier ${p} sur ${g}`,`Application ${p} of ${g}`,`الطلب ${p} من ${g}`)));
    }
    if(f.formula)rows.push(pair(t('Formule','Service','الصيغة'),clean(f.formula)));
    rows.push(at(t('Dépôt','Submitted','الإيداع')));
    return model(first?'first':'receipt',title,lead,action,rows,
      {subject,route,preview:f.next==='documents'?next.documents+' '+route.join(' · '):route.join(' · ')+'. '+next[f.next],due:f.next==='documents'});
  }
  case 'MESSAGE_POSTED':{
    const n=f.count;
    requireFact(Number.isSafeInteger(n)&&n>=1&&n<=40);
    const one=n===1;
    const title=one?t('Nouveau message','New message','رسالة جديدة'):
      t(`${n} nouveaux messages`,`${n} new messages`,n===2?'رسالتان جديدتان':n<=10?`${n} رسائل جديدة`:`${n} رسالة جديدة`);
    const summary=one?t('Message','Message','رسالة'):
      t(`${n} messages`,`${n} messages`,n===2?'رسالتان':n<=10?`${n} رسائل`:`${n} رسالة`);
    const lead=t('L’équipe ESSAFARIA vous a écrit. Pour garder votre réponse dans le dossier, utilisez la conversation.',
      'The ESSAFARIA team has written to you. Reply in the conversation to keep the exchange with this application.',
      'راسلك فريق السفارية. ردّ من خلال المحادثة ليبقى ردّك ضمن ملف الطلب.');
    const preview=one?t('Lisez le message et répondez dans le dossier.','Read and reply in the application thread.','اقرأ الرسالة وردّ عليها في محادثة الطلب.'):
      t('Retrouvez les messages dans la même conversation.','Read all messages in the same conversation.','اطّلع على الرسائل في المحادثة نفسها.');
    return model(one?'note':'thread',title,lead,t('Ouvrir la conversation','Open conversation','فتح المحادثة'),
      [at(one?t('Reçu le','Received','تاريخ الاستلام'):t('Dernier message','Last message','آخر رسالة'))],
      {subject:serial(summary),preview:trip().join(' · ')+'. '+preview});
  }
  case 'APPLICATION_DECISION':{
    requireFact(['APPROVED','REJECTED'].includes(f.outcome));
    const yes=f.outcome==='APPROVED',single=yes&&f.traveller;
    const title=yes?t('Décision favorable','Application approved','تمت الموافقة على الطلب'):
      t('Demande de visa refusée','Visa application refused','رُفض طلب التأشيرة');
    const lead=yes?(single?
      t('Votre demande est approuvée. Le fichier du visa n’est pas encore disponible au téléchargement.',
        'Your application was approved. The visa is not yet available to download.',
        'تمت الموافقة على طلبك. التأشيرة غير متاحة للتنزيل بعد.'):
      t('Consultez le dossier avant de confirmer la disponibilité du visa à chaque voyageur.',
        'Check the application before confirming visa availability for each traveller.',
        'تحقق من الطلب قبل تأكيد توفر التأشيرة لكل مسافر.')):
      t('Nous sommes désolés de vous annoncer ce refus. Consultez la décision avant d’en informer le voyageur.',
        'We’re sorry the application was refused. Please review the decision before informing the traveller.',
        'نأسف لإبلاغك برفض الطلب. اطّلع على القرار قبل إبلاغ المسافر.');
    const subject=serial(single?t('Visa accordé','Visa approved','تمت الموافقة على التأشيرة'):yes?title:
      t('Décision visa','Visa decision','قرار التأشيرة'));
    const preview=single?t('Fichier en attente','File pending','الملف قيد الانتظار')+' · '+dest()+'. '+
      t('Le téléchargement sera proposé dans le dossier.','Once ready, the file will be available in the application.','سيُتاح التنزيل في الطلب عند توفر الملف.'):
      dest()+' · '+(yes?lead:t('Consultez la décision avant de prévenir le voyageur.','Review the decision before contacting the traveller.','اطّلع على القرار قبل إبلاغ المسافر.'));
    return model(yes?'approved':'refused',title,lead,yes?caseLink:t('Ouvrir le dossier','Open application','فتح الطلب'),details(),{subject,preview});
  }
  case 'DOCUMENT_REQUESTED':{
    const title=t('Pièce à remplacer','Document to replace','مستند مطلوب استبداله');
    const name=clean(f.document),expect=clean(f.expected);
    return model('replace',title,'',t('Remplacer la pièce','Replace document','استبدال المستند'),
      [pair(traveller,clean(f.traveller)),pair(t('Pièce actuelle','Current document','المستند الحالي'),name),
        pair(t('Motif','Reason','السبب'),clean(f.reason)),pair(t('Pièce attendue','Required replacement','البديل المطلوب'),expect)],
      {preview:t('Un remplacement est demandé. Déposez la nouvelle copie dans le dossier.','A replacement is needed. Upload the new copy in the application.','يلزم استبدال مستند. ارفع النسخة الجديدة في الطلب.'),
        note:clean(f.rules,true),instruction:t('Déposez le fichier dans le portail. Ne l’envoyez pas par e-mail.','Upload the file in the portal. Do not email it.','ارفع الملف في البوابة فقط. لا تُرسله بالبريد.')});
  }
  case 'CANCELLATION_APPROVED':{
    const r=f.refund;
    const title=t('Dossier annulé','Application cancelled','أُلغي الطلب');
    const scope=pair(t('Périmètre','Scope','نطاق الإلغاء'),clean(f.scope));
    if(!r)return model('cancelled',title,t('Votre demande d’annulation a été acceptée. L’historique du dossier reste disponible.',
      'Your cancellation was approved. The application history is still available.',
      'قُبل طلب الإلغاء. لا يزال بإمكانك مراجعة سجلّ الطلب.'),caseLink,[scope,at(decision)],{
        preview:dest()+' · '+t('L’historique du dossier reste disponible dans votre espace.','The application history remains available in your portal.','يبقى سجلّ الطلب متاحًا في فضاء الوكالة.')});
    const together=t('Annulation et crédit','Cancelled & credited','إلغاء واسترداد');
    const value=money(r.amount,r.currency,locale);
    return model('returned',title,'',walletLink,
      [scope,at(decision),pair(transaction,clean(r.ledgerReference),true),
        ...(f.at.getTime()!==r.at.getTime()?[at(credit,r.at)]:[])],
      {subject:serial(together),preview:t('Dossier annulé. Le remboursement figure dans le portefeuille de l’agence.','Application cancelled. The refund is in the agency wallet.','أُلغي الطلب. أُعيد المبلغ إلى محفظة الوكالة.'),
        amount:value,amountLabel:t('Remboursement crédité sur le portefeuille de l’agence','Refund credited to the agency wallet','أُعيد المبلغ إلى محفظة الوكالة'),positive:true});
  }
  case 'CANCELLATION_REFUSED':{
    const title=t('Annulation refusée','Cancellation declined','رُفض طلب الإلغاء');
    const status=clean(f.status);
    return model('continues',title,'',caseLink,
      [pair(t('État du dossier','Current status','حالة الطلب'),status),
        pair(t('Motif','Reason','السبب'),clean(f.reason)),at(decision)],
      {preview:t('Consultez le motif et l’état actuel du dossier dans votre espace.',
        'View the reason and current application status in your portal.','راجع السبب وحالة الطلب الحالية في فضاء الوكالة.'),
       note:t('Une question sur la décision ? Écrivez-nous depuis la messagerie du dossier.',
        'For questions about this decision, message us in the application thread.',
        'لأي استفسار عن القرار، راسلنا من خلال محادثة الطلب.')});
  }
  case 'WALLET_TOPUP_DECIDED':{
    requireFact(['CREDITED','REJECTED'].includes(f.outcome));
    const yes=f.outcome==='CREDITED';
    const amount=money(f.amount,f.currency,locale);
    const original=f.requested===undefined?'':money(f.requested,f.currency,locale);
    const rows=[];
    if(original){
      requireFact(yes&&cents(f.requested)>cents(f.amount));
      const difference=cents(f.requested)-cents(f.amount);
      const decimal=String(difference/100n)+'.'+String(difference%100n).padStart(2,'0');
      rows.push(pair(requested,original,true),pair(t('Écart non crédité','Amount not credited','المبلغ غير المضاف'),money(decimal,f.currency,locale),true));
    }else if(!yes)rows.push(pair(requested,amount,true));
    rows.push(at(yes?credit:decision));
    const title=original?t('Recharge partiellement créditée','Partial top-up credited','أُضيف جزء من مبلغ الشحن'):
      yes?t('Recharge créditée','Top-up credited','تم شحن المحفظة'):t('Recharge refusée','Top-up declined','رُفض طلب الشحن');
    const subject=serial(original?t('Crédit partiel','Partial credit','إيداع جزئي'):yes?t('Crédit reçu','Credit received','تم الإيداع'):title);
    const preview=original?t('Le montant crédité est inférieur à la demande. Vérifiez l’écart.','The credited amount is lower than requested. Check the difference.','المبلغ المضاف أقل من المبلغ المطلوب. تحقّق من الفارق.'):
      yes?t('Votre recharge a été créditée en totalité sur le portefeuille de l’agence.','The full top-up has been credited to the agency wallet.','أُضيف مبلغ الشحن بالكامل إلى محفظة الوكالة.'):
        t('Aucun crédit effectué. Vérifiez la demande avant tout nouvel envoi.','No credit was issued. Check the request before resubmitting.','لم يُضف أي مبلغ. راجع الطلب قبل تقديمه مجددًا.');
    const lead=yes?'':t('Aucun montant n’a été crédité. Consultez la demande avant de déposer un nouveau justificatif.',
      'No funds were credited. Check the request before submitting new proof of payment.',
      'لم يُضف أي مبلغ إلى الرصيد. راجع الطلب قبل إرسال إثبات دفع جديد.');
    return model(original?'partial':yes?'credited':'declined',title,lead,original?t('Voir le détail de la recharge','View top-up details','عرض تفاصيل الشحن'):topup,
      rows,{subject,preview,amount:yes?amount:'',positive:yes,amountLabel:original?t('Montant crédité','Amount credited','المبلغ المضاف'):agencyWallet});
  }
  case 'TOPUP_REQUESTED':{
    const title=t('Nouvelle recharge à vérifier','New top-up to review','طلب شحن جديد للمراجعة');
    return model('review',title,t('Vérifiez le montant et le justificatif de paiement avant de valider la recharge.',
      'Check the amount and proof of payment before approving the top-up.',
      'تحقق من المبلغ وإثبات الدفع قبل اعتماد طلب الشحن.'),
      t('Vérifier la recharge','Review top-up','مراجعة طلب الشحن'),
      [pair(agency,clean(f.agency)),pair(t('Mode','Method','طريقة الدفع'),clean(f.mode)),
        at(t('Demande','Requested','وقت الطلب'))],
      {subject:serial(t('Recharge à vérifier','Review top-up','طلب شحن للمراجعة')),preview:t('Recharge en attente. Contrôlez le montant et le justificatif avant de valider.','Top-up pending. Check the amount and payment proof before approval.','طلب شحن معلّق. تحقّق من المبلغ وإثبات الدفع قبل الموافقة.'),
        amount:money(f.amount,f.currency,locale),amountLabel:requested,internal:true});
  }
  case 'VISA_READY':{
    const title=t('Le visa est prêt','The visa is ready','التأشيرة جاهزة');
    const rows=[pair(traveller,clean(f.traveller))];
    if(f.group){
      const {ready:r,total:g}=f.group;
      requireFact(Number.isInteger(r)&&Number.isInteger(g)&&r>=1&&g>=2&&r<=g&&g<=5);
      const progress=t(r===1?`1 visa disponible sur ${g}`:`${r} visas disponibles sur ${g}`,
        r===1?`1 of ${g} visas ready`:`${r} of ${g} visas ready`,
        r===1?`تأشيرة واحدة جاهزة من أصل ${g}`:r===2?`تأشيرتان جاهزتان من أصل ${g}`:`${r} تأشيرات جاهزة من أصل ${g}`);
      rows.push(pair(t('Groupe','Group','المجموعة'),progress));
    }
    rows.push(at(decision));
    return model('visa',title,t('Téléchargez le visa. Vérifiez le nom, le numéro de passeport et les dates avant de le remettre au voyageur.',
      'Download the visa. Check the name, passport number and dates before sharing it with the traveller.',
      'نزّل التأشيرة. تحقّق من الاسم ورقم جواز السفر والتواريخ قبل تسليمها للمسافر.'),
      t('Accéder au visa','View visa','عرض التأشيرة'),rows,
      {subject:serial(t('Visa prêt','Visa ready','التأشيرة جاهزة')),
        group:!!f.group,preview:(f.group?rows[1].value+' · ':'')+dest()+' · '+t('Ouvrez le visa et vérifiez les informations du voyageur avant le départ.','Open the visa and check the traveller’s details before departure.','افتح التأشيرة وتحقّق من بيانات المسافر قبل المغادرة.')});
  }
  case 'MISSING_DOCUMENTS':{
    requireFact(Array.isArray(f.items)&&f.items.length>0&&f.items.length<=100);
    const n=f.items.length,one=n===1;
    const single=t('Pièce à fournir','Document still needed','مستند مطلوب');
    const title=one?single:t(`${n} pièces à fournir`,`${n} documents still needed`,n===2?'مستندان مطلوبان':
      n<=10?`${n} مستندات مطلوبة`:`المستندات المطلوبة (${n})`);
    const identifiers=f.items.map(item=>JSON.stringify([item.traveller,item.document]));
    const repeated=new Set(identifiers).size<n;
    return model('missing',title,repeated?t('Vérifiez dans le dossier quelle pièce correspond à chaque voyageur.',
      'Check which document belongs to each traveller in the application.','تحقّق من المستند المطلوب لكل مسافر داخل الطلب.'):'',one?t('Déposer la pièce','Upload document','رفع المستند'):t('Déposer les pièces','Upload documents','رفع المستندات'),
      f.items.map((item,i)=>pair(clean(item.traveller),(n>3||repeated?(i+1)+'. ':'')+clean(item.document))),
      {subject:serial(t(title,one?'Document needed':`${n} files needed`,title)),instruction:t('Déposez les fichiers dans le portail. Ne les envoyez pas par e-mail.','Upload files in the portal. Do not email them.','ارفع الملفات في البوابة ولا ترسلها عبر البريد الإلكتروني.'),
        preview:dest()+' · '+t('Consultez la liste à jour et déposez les pièces manquantes.','Check the current list and upload the missing documents.','راجع القائمة المحدّثة وارفع المستندات الناقصة.')});
  }
  case 'REFUND_CREDITED':{
    const title=t('Remboursement crédité','Refund credited','تم إيداع مبلغ الاسترداد');
    return model('refund',title,'',walletLink,
      [pair(t('Destination','Destination','الوجهة'),dest()),pair(transaction,clean(f.ledgerReference),true),at(credit)],
      {amount:money(f.amount,f.currency,locale),amountLabel:agencyWallet,positive:true,
       subject:serial(t('Remboursement','Refund','استرداد')),preview:t('Le portefeuille de l’agence a été crédité. Consultez l’opération.','The agency wallet was credited. View the transaction.','أُعيد المبلغ إلى محفظة الوكالة. راجع العملية.')});
  }
  case 'ACTIVATION_REMINDER':{
    const renew=f.renew===true;
    const title=renew?t('Votre invitation a expiré','Your invitation has expired','انتهت صلاحية دعوتك'):t('Activez votre espace agence','Activate your agency portal','فعّل فضاء وكالتك');
    return model(renew?'renew':'reminder',title,
      renew?t('Saisissez votre adresse de connexion dans le portail. Notre équipe vérifiera votre demande avant de créer un nouveau lien.',
        'Enter your sign-in email in the portal. Our team will review the request before issuing a new link.',
        'أدخل بريد تسجيل الدخول في البوابة. سيراجع فريقنا الطلب قبل إصدار رابط جديد.'):
        t('Créez votre mot de passe pour terminer l’activation de votre compte.',
        'Create your password to finish setting up your account.','أنشئ كلمة مرورك لإتمام تفعيل حسابك.'),
      renew?t('Demander une nouvelle invitation','Request a new invitation','طلب دعوة جديدة'):t('Activer mon compte','Activate my account','تفعيل حسابي'),
      [pair(agency,clean(f.agency)),...(renew?[pair(t('Assistance','Support','الدعم'),support,true)]:
        [at(t('Lien valable jusqu’au','Link valid until','صالح حتى'),input.expiresAt)])],
      {preview:renew?t('Demandez une nouvelle invitation dans le portail avec votre adresse de connexion.','Use your sign-in email to request a new invitation in the portal.','اطلب دعوة جديدة في البوابة باستخدام بريد تسجيل الدخول.'):
         t('Vérifiez la date limite avant d’activer votre compte.','Check the expiry date before activating your account.','تحقّق من موعد انتهاء الصلاحية قبل تفعيل الحساب.'),
       note:renew?t('En cas de difficulté, répondez à ce message.','If the form does not open, reply to this email.','إذا تعذّر فتح النموذج، فردّ على هذه الرسالة.'):
         t('Ce lien est personnel et à usage unique. S’il a expiré, répondez depuis votre adresse de connexion.',
           'This personal link works once. If it has expired, reply from your sign-in email.',
           'هذا الرابط شخصي ويُستخدم مرة واحدة. إذا انتهت صلاحيته، فردّ من بريد تسجيل الدخول.')});
  }
  default:throw Error('MAIL_UNSUPPORTED');
  }
}
