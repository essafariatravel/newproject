import {replacement,cancellationReason} from '../messages/reasons.mjs';
import {variants,audienceFor} from '../messages/catalog.mjs';
import {words,requireFact} from '../messages/common.mjs';

export function fixture(number,locale='fr',now=Date.now()) {
  const entry=variants.find(x=>x[0]===number);
  requireFact(entry);
  const [,type]=entry;
  const t=words(locale),at=new Date('2026-12-27T13:32:00Z');
  const account={name:t('Inès Benali','Inès Benali','إيناس بن علي'),agency:t('Rivage Voyages','Rivage Travel','وكالة الريف للسياحة')};
  const applicationId='00000001-0000-4000-8000-000000000001';
  const requestId='00000003-0000-4000-8000-000000000001';
  const dossier={applicationId,reference:'EVT-26-4K8J2M7T',destination:t('Chine','China','الصين'),visa:t('Tourisme','Tourism','سياحة')};
  const receipt={...dossier,at,formula:t('Accompagnement','Assisted','مرافقة'),travellers:3,next:'review'};
  const traveller=t('S. B.','S. B.','س. ب.');
  const document=t('Photo d’identité','ID photo','صورة شخصية');
  const amount={reference:'TOP-2026-000173',amount:'125000.00',currency:'DZD',at};
  const cancellation={...dossier,at,scope:t('Dossier complet','Entire application','الطلب بالكامل')};
  const refund={amount:'31500.50',currency:'DZD',at,ledgerReference:'WLT-2026-000418'};
  const facts={
    '01':{...account,at,reference:'AGR-2026-K7M4Q9',city:t('Oran, Algérie','Oran, Algeria','وهران، الجزائر'),phone:'+213 5•• •• 42 18'},
    '02':account,'02m':account,'03':{},'04':{agency:account.agency,at},'05':{at},
    '06':receipt,'07':{...dossier,at,count:1},'07g':{...dossier,at,count:3},'08':{...dossier,at,outcome:'APPROVED',traveller},
    '08r':{...dossier,at,outcome:'REJECTED',traveller},
    '09':{...dossier,requestId,traveller,document,...replacement('Copie floue.',document,t),rules:"PDF, JPEG, PNG, WEBP, DOC, DOCX · 2"+t(" Mo max."," MB max."," ميغابايت كحد أقصى")},
    '10':cancellation,'10c':{...cancellation,refund},
    '11':{...dossier,at,reason:cancellationReason('Le dossier a déjà été transmis.',t),
      status:t('En traitement','In progress','قيد المعالجة')},
    '12':{...amount,outcome:'CREDITED'},'12p':{...amount,requested:amount.amount,amount:'100000.00',outcome:'CREDITED'},
    '12r':{...amount,outcome:'REJECTED'},
    '13':{...amount,agency:account.agency,mode:t('Virement bancaire','Bank transfer','تحويل بنكي'),topupId:'00000002-0000-4000-8000-000000000001'},
    '14':{...dossier,at,traveller},'15':{...dossier,requestId,items:[{traveller,document},{traveller:t('R. B.','R. B.','ر. ب.'),document:t('Attestation de travail','Employment certificate','شهادة عمل')}]},
    '16':{reference:dossier.reference,destination:dossier.destination,...refund},
    '17':account,'17m':{...account,renew:true},'18':receipt,
  }[number];
  const route=['02','17'].includes(number)?'activate':['02m','03'].includes(number)?'reset-access':null;
  const ttl=number==='02'?72:number==='17'?48:24;
  return {type,facts,locale,audience:audienceFor(type),to:'contact@rivage.example',
    ...(route?{path:'/'+route+'/'+'x'.repeat(43),expiresAt:new Date(now+ttl*3_600_000)}:{})};
}
