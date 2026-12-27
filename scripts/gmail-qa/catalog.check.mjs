import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UPDATE_TYPES } from '../../src/lib/visa-os-gmail/messages/catalog.mjs';
import { composePortalMessage as compose } from '../../src/lib/visa-os-gmail/messages/compose.mjs';

const expected = [
  'APPLICATION_SUBMITTED', 'STATUS_CHANGED', 'DOCUMENTS_REQUIRED', 'DOCUMENT_REQUESTED',
  'DOCUMENT_REJECTED', 'RESUBMISSION_REQUIRED', 'DOCUMENT_ACCEPTED', 'APPLICATION_COMPLETED',
  'APPLICATION_DECISION', 'WALLET_ADJUSTED', 'APPLICATION_CREATED', 'APPLICATION_ASSIGNED',
  'MESSAGE_POSTED', 'REGISTRATION_SUBMITTED', 'REGISTRATION_APPROVED', 'REGISTRATION_REJECTED',
  'AGENCY_ONBOARDED', 'TOPUP_REQUESTED', 'WALLET_TOPUP_DECIDED', 'DOCUMENT_REQUEST_FULFILLED',
  'REGISTRATION_RECEIVED', 'REGISTRATION_DECLINED', 'REGISTRATION_INFORMATION',
  'ACCOUNT_READY', 'PASSWORD_CHANGED', 'PRICE_ADJUSTED', 'RECOVERY_REQUESTED', 'REGISTRATION_FILES_RECEIVED',
  'CANCELLATION_REQUESTED', 'CANCELLATION_APPROVED', 'CANCELLATION_REFUSED',
];
const staffOnly = new Set(['RECOVERY_REQUESTED', 'REGISTRATION_FILES_RECEIVED']);
const audienceFor = type => staffOnly.has(type) ? 'staff' : 'agency';
const applicants = new Set(['REGISTRATION_RECEIVED', 'REGISTRATION_DECLINED', 'REGISTRATION_INFORMATION']);
const origin = 'https://visa.essafariavoyages.com';
const privateData = {
  to: 'contact@example.invalid', name: 'SYNTHETIC_NAME', document: 'SYNTHETIC.pdf',
  subject: 'SYNTHETIC_SUBJECT', title: 'SYNTHETIC_TITLE', body: 'SYNTHETIC_NOTE',
  amount: 123456789, reference: 'SYNTHETIC_REFERENCE', link: 'https://example.invalid/',
  path: '/activate/SYNTHETIC_ACCESS_TOKEN', expiresAt: 'SYNTHETIC_EXPIRY',
};

test('Catalogue des mises à jour sans doublon, accès, essai ni campagne', () => {
  assert.equal(Object.isFrozen(UPDATE_TYPES), true);
  assert.deepEqual([...UPDATE_TYPES].sort(), [...expected].sort());
});

for (const [locale, greeting, warning] of [
  ['fr', 'Bonjour,', 'sans joindre de document'],
  ['ar', 'مرحبًا،', 'من دون إرفاق مستندات'],
  ['en', 'Hello,', 'without attaching documents'],
]) {
  for (const type of expected) {
    test('Catalogue · ' + locale + ' · ' + type, () => {
      const input = {type, locale, audience:audienceFor(type)};
      const result = compose(input);
      assert.deepEqual(Object.keys(result).sort(), ['subject', 'text']);
      assert.deepEqual(compose({...privateData, ...input}), result);
      const {subject, text} = result;
      assert.match(subject, /^.+ — ESSAFARIA VISA OS$/u);
      assert.ok(Buffer.byteLength(subject, 'utf8') <= 80);
      assert.ok(text.startsWith(greeting + '\n\n'));
      assert.ok(text.endsWith('\n\nESSAFARIA VISA OS'));
      assert.ok(text.includes(warning));
      assert.doesNotMatch(subject + text, /SYNTHETIC|123456789|@|\.pdf|example\.invalid|[<>\r\u202a-\u202e]|undefined/iu);
      assert.doesNotMatch(subject, /https?|[\n\t]/i);
      if (locale === 'ar') {
        assert.match(subject, /\p{Script=Arabic}/u);
        assert.match(text.split('\n\n')[1], /\p{Script=Arabic}/u);
      }
      for (const audience of ['agency', 'staff']) {
        if (staffOnly.has(type) && audience === 'agency') {
          assert.throws(() => compose({type, locale, audience}), {message:'INVALID_MAIL_AUDIENCE'});
          assert.throws(() => compose({type, locale}), {message:'INVALID_MAIL_AUDIENCE'});
          continue;
        }
        const page = audience === 'staff' ? '/admin' : '/portal';
        const message = compose({...privateData, type, locale, audience});
        assert.deepEqual(message.text.match(/https?:\/\/\S+/g) ?? [], applicants.has(type) ? [] : [origin + page]);
        assert.equal(message.subject, subject);
        assert.equal(message.text, text.replace(origin + '/portal', origin + page));
      }
    });
  }
}

test('La langue de secours est le français et les variantes locales sont reconnues', () => {
  for (const type of expected) {
    for (const locale of ['fr', 'ar', 'en']) {
      const audience = audienceFor(type);
      assert.deepEqual(compose({type, audience, locale:locale.toUpperCase() + '-DZ'}), compose({type, audience, locale}));
    }
    for (const locale of [null, 'xx', '__proto__', 'en\r\nCc: x', {}]) {
      const audience = audienceFor(type);
      assert.deepEqual(compose({type, audience, locale}), compose({type, audience, locale:'fr'}));
    }
  }
});

test('Un type inconnu ou non textuel ne produit aucun message', () => {
  for (const type of ['NEWSLETTER', 'MARKETING', 'DELIVERY_PROBE', '__proto__', 'constructor',
    'WALLET_ADJUSTED\r\nCc: x', ['MESSAGE_POSTED'], {toString: () => 'ACCOUNT_READY'}]) {
    assert.throws(() => compose({type}), {message:'UNSUPPORTED_PORTAL_MESSAGE'});
  }
});

test('Aucun résultat de visa ni mouvement chiffré dans les avis de décision', () => {
  for (const type of ['APPLICATION_DECISION', 'APPLICATION_COMPLETED', 'WALLET_TOPUP_DECIDED']) {
    for (const locale of ['fr', 'ar', 'en']) {
      const {subject, text} = compose({type, locale, result:'APPROVED', amount:123456789});
      assert.doesNotMatch(subject + text, /\p{Number}|approv|accept|approuv|refus|rejet|reject|grant|denied|declin|موافق|رفض|قبول/iu);
    }
  }
});

const followup = {
  type: 'REGISTRATION_FOLLOWUP',
  now: new Date('2026-12-27T23:45:00Z'),
  expiresAt: new Date('2026-12-30T23:45:00Z'),
  path: '/agency/verification/' + 'test_Az-0'.repeat(4) + 'example',
};

for (const [locale, temporary, approved, activate] of [
  ['fr', /lien temporaire/, /approuvé/, /activer votre compte/],
  ['ar', /الرابط المؤقت/, /الموافقة/, /تفعيل حسابك/],
  ['en', /temporary link/, /approved/, /activate your account/],
]) {
  test('Dépôt de compléments d’inscription avec un seul lien temporaire · ' + locale, () => {
    const result = compose({...privateData, ...followup, locale});
    assert.deepEqual(result, compose({...followup, locale}));
    const {text, subject} = result;
    assert.ok(Buffer.byteLength(subject, 'utf8') <= 80);
    assert.match(text, temporary);
    assert.match(text, /31 .+ 2026/);
    assert.match(text, /00:45:00/);
    assert.match(text, /heure d’Alger|بتوقيت الجزائر|Algiers time/);
    assert.doesNotMatch(subject, /[\n\r]|https|test_Az/);
    assert.doesNotMatch(subject + text, /SYNTHETIC|@|\.pdf|123456789|example\.invalid|usage unique|مرة واحدة|single.use/iu);
    assert.deepEqual(text.match(/https?:\/\/\S+/g), [origin + followup.path]);
  });
  test('Message d’approbation avec activation · ' + locale, () => {
    const path = '/activate/' + 'a'.repeat(43);
    const {text} = compose({...followup, type:'REGISTRATION_ACTIVATION', locale, path});
    assert.match(text, approved);
    assert.match(text, activate);
    assert.match(text, /usage unique|مرة واحدة|single-use/);
    assert.deepEqual(text.match(/https?:\/\/\S+/g), [origin + path]);
  });
  test('Ajustements financiers sans montant ni sens de l’opération · ' + locale, () => {
    const input = {type:'PRICE_ADJUSTED', locale};
    const result = compose(input);
    for (const kind of ['REFUND', 'SURCHARGE', 'DISCOUNT']) {
      assert.deepEqual(compose({...input, kind, amount:123456789}), result);
    }
    assert.doesNotMatch(result.subject + result.text, /\p{Number}|remise|rembours|supplément|débit|crédit|refund|surcharge|discount|خصم|استرداد|زيادة/iu);
  });
}

test('Dépôt d’inscription limité à 72 heures, sans accès croisé ni redirection', () => {
  const {path, now} = followup;
  for (const attempt of [
    null, [], path.slice(0,-1), path+'a', path+'\n', path+'?redirect=1', path+'#id', origin+path,
    path.replace('test','te.t'), path.replace('test','te/t'), path.replace('test','te%t'),
    path.replace('/agency/verification/', '/activate/'), path.replace('/agency/verification/', '/reset-access/'),
  ]) {
    assert.throws(() => compose({...followup, path:attempt}), {message:'INVALID_ACCESS_PATH'});
  }
  for (const type of ['ACTIVATION', 'REGISTRATION_ACTIVATION', 'PASSWORD_RESET']) {
    assert.throws(() => compose({...followup, type}), {message:'INVALID_ACCESS_PATH'});
  }
  for (const delta of [-1, 0, 72 * 3600000 + 1]) {
    const expiresAt = new Date(now.getTime() + delta);
    assert.throws(() => compose({...followup, expiresAt}), {message:'INVALID_ACCESS_LIFETIME'});
  }
});
