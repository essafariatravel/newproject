import {test} from 'node:test';
import assert from 'node:assert/strict';
import {replacement,cancellationReason} from '../../src/lib/visa-os-gmail/messages/reasons.mjs';

const locales=[
  [(fr)=>fr,'netteté','requise','validité','incomplète','correspond pas','transmis','commencé','dépassé','Consultez'],
  [(_,en)=>en,'clear enough','required','validity','incomplete','requested document','forwarded','started','passed','See the reason'],
  [(_f,_e,ar)=>ar,'واضحة','مطلوب','صلاحية','غير مكتملة','لا يطابق','أُرسل','بدأت','انقضت','اطّلع']
];
for(const [t,blur,sign,expired,cut,wrong,forwarded,started,late,fallback] of locales){
  test('09 · only specific replacements reach the message · '+blur,()=>{
    for(const [reason,match] of [
      ['Copie floue',blur], ['The print is illegible',blur], ['غير واضح',blur],
      ['Le document n’est pas signé',sign],['Signature missing',sign],['بدون توقيع',sign],
      ['Pièce expirée',expired],['Expired',expired],['منتهي الصلاحية',expired],
      ['Page 2 manquante',cut],['Back missing',cut],['ناقص',cut],
      ['Autre voyageur',wrong],['Wrong document',wrong],['مستند خاطئ',wrong]
    ]){
      const item=replacement(reason+'. PRIVATE_MARKER','Doc',t);
      assert.ok(item?.reason.includes(match),reason);
      assert.ok(item.expected.startsWith('Doc'));
      assert.doesNotMatch(JSON.stringify(item),/PRIVATE_MARKER/);
    }
    for(const line of ['Copie lisible', 'Pas flou', 'Copie floue et incomplète', 'Copie floue ?', 'non expiré',
      'Merci de ne pas signer','No problem','Not expired','Check expiration date','Non signé ou incomplet','غير منتهي الصلاحية','PRIVATE_MARKER',''])
      assert.equal(replacement(line,'Doc',t),null,line);
  });
  test('11 · no free text, no inverted reason · '+forwarded,()=>{
    for (const [reason,match] of [
      ['Le dossier a déjà été transmis',forwarded],['Already submitted',forwarded],['تم إرسال الطلب',forwarded],
      ['En cours de traitement',started],['Processing has started',started],['قيد المعالجة',started],
      ['Hors délai',late],['Deadline has passed',late],['انقضت مهلة الإلغاء',late]
    ]){
      const text=cancellationReason(reason+'. PRIVATE_MARKER',t);
      assert.ok(text.includes(match),reason);
      assert.doesNotMatch(text,/PRIVATE_MARKER/);
    }
    for (const reason of ['Il n’a pas encore été transmis','Le dossier n’est plus en cours de traitement',
      'A été transmis ?', 'Il n’a jamais été transmis', 'Si le dossier est transmis', 'Not already submitted',
      'No longer in progress','لم يتم إرسال الطلب','PRIVATE_MARKER',''])assert.ok(cancellationReason(reason,t).includes(fallback),reason);
  });
}
