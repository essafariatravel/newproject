import { agencyReset } from './reset.mjs';
import { receipt, welcome, reset } from './approved-templates.mjs';
import { art, clean, dateTime, escape, ltr, requireFact, support, words } from './common.mjs';

function render(template,values,locale) {
  const rtl=locale==='ar';
  let html=template.html.replace(/{{\?(\w+)}}([\s\S]*?){{\/\1}}/g,(_,name,section)=>values[name]?section:'');
  const assets=template.assets.filter(name=>html.includes('{{image.'+name+'}}'));
  const images=art(assets);
  const slots={...values,lang:locale,dir:rtl?'rtl':'ltr'};
  assets.forEach((key,i)=>{slots['image.'+key]=images[i].id;});
  if(rtl) {
    html=html.replace(/left|right/g,x=>x==='left'?'right':'left').replace(/<table ([^>]*?)dir="ltr"/g,'<table $1dir="rtl"')
      .replace(/letter-spacing:[^;}"]+/g,'letter-spacing:normal')
      .replace(/class="route(wide|small)" style="/g,'class="route$1" dir="rtl" style="transform:scaleX(-1);')
      .replace('padding:0 0 0 5%!important','padding:0 5% 0 0!important')
      .replace('</style>', 'h1{line-height:1.35!important}</style>');
  }
  html=html.replace(/{{([\w.]+)}}/g,(_,key)=>{
    requireFact(Object.hasOwn(slots,key) && typeof slots[key]==='string');
    return ['phone','reference','account'].includes(key)?ltr(slots[key]):escape(slots[key]);
  });
  return {html, images};
}

export function approved(input,locale,link) {
  const t=words(locale), f=input.facts, type=input.type;
  if(type==='PASSWORD_RESET'){
    const v=agencyReset[locale];
    return {subject:v.heading,text:[v.section,v.heading,v.intro,v.action,link,v.privacy,v.note,'ESSAFARIA TRAVEL',v.place].join('\n\n'),
      ...render(reset,{...v,link},locale)};
  }
  const name=clean(f.name),first=clean(f.first??name.split(' ')[0]),agency=clean(f.agency),account=clean(input.to);
  const partner=t('Portail partenaires','Partner portal','بوابة الشركاء');
  const team=t('Équipe des relations partenaires','Partner relations team','فريق علاقات الشركاء');
  const place=agencyReset[locale].place;
  const license=t('Licence de tourisme 2220','Tourism licence 2220','رخصة السياحة 2220')+' \u00a0·\u00a0 IATA\u00a003217141';
  const common={name,agency,account,partner,team,place,license};
  const signature=['ESSAFARIA TRAVEL',team,support,place,license].join('\n');
  if(type==='REGISTRATION_RECEIVED'){
    const reference=clean(f.reference), city=clean(f.city,true),phone=clean(f.phone,true);
    requireFact(!phone||(/•/.test(phone)&&phone.replace(/\D/g,'').length<=8));
    const date=dateTime(f.at,locale);
    const subject=t('Inscription reçue','Sign-up received','استلمنا طلب التسجيل')+' · '+reference;
    const wait=t('Aucune action n’est requise pour le moment.','No action is needed for now.','لا يلزمك أي إجراء حاليًا.');
    // The photograph is fixed. Never caption it with another city's name,
    // or show the specimen city for a different agency.
    const oran=/^(?:Oran|وهران)\s*[,،]\s*(?:Algérie|Algeria|الجزائر|DZ)$/iu.test(city);
    const location=oran?'\u00a0'+t('Oran, Algérie','Oran, Algeria','وهران، الجزائر'):'';
    const v={...common,reference,city,phone,date,location,agencyPin:!oran&&city?'pin':'',wait,
      title:subject,preview:t('Notre équipe va vérifier votre demande. Vous n’avez rien à faire.','Our team will review your request. No action is needed.','سيراجع فريقنا طلبك. لا يلزمك أي إجراء.'),
      head1:t('Demande','Registration','استلمنا'), head2:t('d’inscription','request','طلب'), head3:t('reçue','received','التسجيل'),
      greeting:t('Bonjour '+first+',','Hello '+first+',','مرحبًا '+first+'،'),
      received:t('Nous avons reçu la demande d’inscription de','We have received the registration request from','استلمنا طلب تسجيل'),
      agencyDot:agency+'.',keep:t('Référence à conserver','Your reference','مرجع الطلب'),
      done:t('Reçue','Received','الاستلام'),check:t('Vérification','Verification','التحقق'),decision:t('Décision','Decision','القرار'),
      next:t('Quelle est la prochaine étape\u00a0?','What happens next?','ما الخطوة التالية؟'),
      process:t('Notre équipe va vérifier les informations de votre agence. Si votre demande est approuvée, vous recevrez par e-mail un lien pour activer votre compte.',
        'Our team will verify your agency’s details. If your request is approved, we will email you a link to activate your account.',
        'سيتحقق فريقنا من معلومات وكالتك. في حال الموافقة، سنرسل إليك رابطًا عبر البريد الإلكتروني لتفعيل حسابك.'),
      manager:t('Responsable','Contact person','المسؤول'),email:t('E-mail professionnel','Business email','البريد المهني'),
      telephone:t('Téléphone','Phone','الهاتف'),
      correction:t('Une information à corriger\u00a0?','Need to correct something?','هل تريد تصحيح معلومة؟'),
      answer:t('Répondez à ce message.','Reply to this email.','ردّ على هذه الرسالة.')};
    const text=[subject,v.greeting,v.received+' '+v.agencyDot,wait,v.keep+' · '+reference+'\n'+date,
      [v.done,v.check,v.decision].join('  ·  '),v.next+'\n'+v.process,[agency,city,v.manager+' · '+name,v.email+' · '+account,phone&&v.telephone+' · '+phone].filter(Boolean).join('\n'),v.correction+' '+v.answer,signature].join('\n\n');
    return {subject,text,...render(receipt,v,locale)};
  }
  requireFact(['REGISTRATION_ACTIVATION','ACTIVATION'].includes(type));
  const manual=type==='ACTIVATION';
  const title=manual?t('Activez votre nouvel accès','Activate your new account','فعّل حسابك الجديد'):
    t('Activez votre compte agence','Activate your agency account','فعّل حساب وكالتك');
  const lead=manual?t('Votre compte pour','Your account for','حسابك لدى'):t('L’inscription de','Registration for','تسجيل');
  const status=manual?t('est créé.','is ready to activate.','جاهز للتفعيل.'):t('est approuvée.','has been approved.','تمت الموافقة عليه.');
  const end=status+' '+t('Créez votre mot de passe pour déposer et suivre les demandes de visa de vos clients.',
    'Create a password to submit and track visa applications for your clients.','أنشئ كلمة مرور لإيداع طلبات التأشيرة الخاصة بعملائك ومتابعتها.');
  const v={...common,link,title,lead,end,
    preview:manual?t('Votre compte vient d’être créé. Choisissez votre mot de passe.','Your account has been created. Set your password.','أُنشئ حسابك. اختر كلمة مرورك.'):
      t('Inscription approuvée. Créez votre mot de passe.','Registration approved. Set your password.','تمت الموافقة على تسجيلك. أنشئ كلمة مرورك.'),
    heading:Array.from(first).length>16?t('Bienvenue à bord','Welcome aboard','أهلًا بك'):
      t('Bienvenue à bord, ','Welcome aboard, ','أهلًا بك، ')+first,
    action:t('Activer mon compte','Activate my account','تفعيل حسابي'),
    valid:t('Lien valable jusqu’au','Link valid until','الرابط صالح حتى'),expiry:dateTime(input.expiresAt,locale,false),
    local:t('(heure d’Alger)','(Algiers time)','(بتوقيت الجزائر)'),
    private:t('Ce lien est personnel et à usage unique. Ne le transférez pas.','This personal link works once. Do not forward it.','هذا الرابط شخصي ويُستخدم مرة واحدة. لا تشاركه مع أحد.'),
    holder:t('Titulaire du compte','Account holder','صاحب الحساب'),login:t('E-mail de connexion','Sign-in email','بريد تسجيل الدخول'),
    help:t('Un problème d’activation\u00a0?','Trouble activating your account?','هل واجهتك مشكلة في التفعيل؟'),
    reply:t('Répondez à cet e-mail pour joindre notre équipe.','Reply to this email to contact our team.','ردّ على هذه الرسالة للتواصل مع فريقنا.')};
  const text=[v.heading+'.',[lead,agency,end].join(' '),v.action+'\n'+link,[v.valid,v.expiry,v.local].join(' '),
    v.private,v.holder+' · '+name+'\n'+v.login+' · '+account,v.help+' '+v.reply,signature].join('\n\n');
  return {subject:title,text,...render(welcome,v,locale)};
}
