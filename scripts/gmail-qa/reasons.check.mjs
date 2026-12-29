import {test} from 'node:test';
import assert from 'node:assert/strict';
import {replacement,cancellationReason} from '../../src/lib/visa-os-gmail/messages/reasons.mjs';

import {corrections, selectedCorrections} from '../../src/lib/replacement-options.mjs';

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
      'La copie n’est pas trop sombre','La copie n’est pas du tout floue','Si la pièce est expirée','Not dark','Not too blurry','No missing pages','ليست داكنة جدًا','Merci de ne pas signer','No problem','Not expired','Check expiration date','Non signé ou incomplet','غير منتهي الصلاحية','PRIVATE_MARKER',''])
      assert.equal(replacement(line,'Doc',t),null,line);
  });
  test('09 · one or more approved instructions from each staff language · '+blur,()=>{
    for(let lang=0;lang<3;lang++){
      for(let mask=1;mask<2**corrections.length;mask++){
        const options=corrections.filter((_,i)=>mask&(1<<i));
        const raw=options.map(x=>x.guidance[lang]).join('\n');
        assert.deepEqual(selectedCorrections(raw),options);
        assert.deepEqual(selectedCorrections(raw+'\nPRIVATE_MARKER'),[]);
        assert.equal(replacement(raw+'\nPRIVATE_MARKER','Doc',t),null);
        const data=replacement(raw,'Doc',t);
        const formText=raw.replaceAll('\n','\r\n');
        assert.deepEqual(selectedCorrections(formText),options);
        assert.deepEqual(replacement(formText,'Doc',t),data);
        assert.equal(data.reason,options.map(x=>t(...x.reason)).join(' '));
        assert.equal(data.expected,['Doc',...options.map(x=>t(...x.expected))].join(' · '));
        assert.ok(raw.length<1000&&data.reason.length<600&&data.expected.length<500);
      }
    }
    for(const key of ['Copie trop sombre','Copy too dark','النسخة داكنة جدًا'])
      assert.match(replacement(key,'Doc',t).reason,/sombre|dark|داكنة/u);
    assert.equal(replacement('Pas trop sombre','Doc',t),null);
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
