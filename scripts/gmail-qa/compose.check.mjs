import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composePortalMessage as compose } from '../../src/lib/visa-os-gmail/messages/compose.mjs';

const origin = 'https://visa.essafariavoyages.com';
const prefix = '/reset-access/';
const path = prefix + 'OnlySynthetic_0123456789-Test';
const registrationPath = path.replace(prefix,'/activate/');
const pathFor = type => type === 'REGISTRATION_ACTIVATION' ? registrationPath : path;
const now = new Date('2026-12-27T22:00:00.000Z');
const expiresAt = '2026-12-28T00:15:00+01:00';
const base = { path, now, expiresAt, name: 'PRIVATE_NAME', to: 'private@example.invalid', body: 'PRIVATE_BODY', attachment:'private.pdf' };
const access = { ...base, type: 'ACTIVATION' };
const all = ['ACTIVATION', 'REGISTRATION_ACTIVATION', 'PASSWORD_RESET', 'DOCUMENT_REQUESTED', 'APPLICATION_DECISION', 'INTERNAL_TEST'];

for (const [locale, greeting] of [['fr','Bonjour,'],['ar','مرحبًا،'],['en','Hello,']]) {
  for (const type of all) {
    test('Texte et confidentialité · ' + locale + ' · ' + type, () => {
      const result = compose({...base,type,locale,path:pathFor(type)});
      assert.deepEqual(Object.keys(result).sort(), ['subject','text']);
      const {subject,text} = result;
      assert.ok(text.startsWith(greeting));
      assert.ok(text.endsWith('ESSAFARIA VISA OS'));
      assert.match(subject, / — ESSAFARIA VISA OS$/);
      assert.doesNotMatch(subject, /[\r\n]|https|OnlySynthetic/);
      assert.doesNotMatch(subject+text, /PRIVATE|private|\.pdf|<[^>]+>|[\u0000\r]/i);
      const links = text.match(/https?:\/\/\S+/g) ?? [];
      if (type === 'INTERNAL_TEST') {
        assert.deepEqual(links, []);
        assert.doesNotMatch(text, /[.@]\w|OnlySynthetic/);
      } else if (type === 'DOCUMENT_REQUESTED' || type === 'APPLICATION_DECISION') {
        assert.deepEqual(links, [origin+'/portal']);
        assert.equal(text, compose({type,locale,path:'//bad.example/?secret=1',expiresAt:'injected'}).text);
      } else {
        assert.deepEqual(links,[origin+pathFor(type)]);
        if (type === 'REGISTRATION_ACTIVATION') {
          const regular = compose({...access,locale});
          assert.equal(subject,regular.subject);
          assert.equal(text,regular.text.replace(path,registrationPath));
        }
        assert.match(text,/28 .+ 2026/);
        assert.match(text,/00:15:00/);
        assert.match(text,/heure d’Alger|بتوقيت الجزائر|Algiers time/);
      }
    });
  }
}

test('Langue par défaut et variantes régionales', () => {
  for (const locale of [null,'','xx','ar\r\nBcc: bad','__proto__','toString',{},'fr-FR']) {
    assert.deepEqual(compose({...access,locale}),compose({...access,locale:'fr'}));
  }
  assert.deepEqual(compose({...access,locale:'AR-dz'}),compose({...access,locale:'ar'}));
  assert.deepEqual(compose({...access,locale:'en-GB'}),compose({...access,locale:'en'}));
});

test('Types non autorisés et pollution de prototype', () => {
  for (const type of [undefined, 'UNKNOWN', 'UNKNOWN_EVENT', 'prototype', 'constructor', '__proto__', 'ACTIVATION\nCc: bad', ['ACTIVATION']]) {
    assert.throws(() => compose({...access,type}),{message:'UNSUPPORTED_PORTAL_MESSAGE'});
  }
});

test('Liens strictement internes uniquement', () => {
  for (const attempt of [null, undefined, [], 5, '//bad.example', origin+path, '/activate/' + 'a'.repeat(43), prefix + 'a'.repeat(19), prefix+'b'.repeat(91), path+'\n',path+'\r\nBcc: third@else.invalid',path+'?redirect=bad',path+'/..',path+'#id',path+'%0a',path+'=',path+'é',path+'\u202e']) {
    assert.throws(()=>compose({...access,path:attempt}),{message:'INVALID_ACCESS_PATH'});
  }
  for (const length of [20,43,90]) {
    const sample = prefix+'a'.repeat(length);
    assert.ok(compose({...access,path:sample}).text.includes(origin+sample));
  }
});

test('Horodatages incorrects, zones absentes, dates impossibles', () => {
  for (const attempt of [undefined,null,new Date(NaN),5,NaN,Infinity,{},'2026-12-28','2026-12-27T23:00:00','2026-12-27T23:00:00Z\r\nBcc: bad','2026-12-27T25:15:00Z']) {
    assert.throws(()=>compose({...access,expiresAt:attempt}),{message:'INVALID_ACCESS_TIMESTAMP'});
  }
  assert.throws(()=>compose({...access,now:'2026-03-03T11:00:00Z',expiresAt:'2026-02-31T12:00:00Z'}),{message:'INVALID_ACCESS_TIMESTAMP'});
  assert.throws(()=>compose({...access,now:'impossible'}),{message:'INVALID_ACCESS_TIMESTAMP'});
});

test('Séparation stricte du parcours d’inscription', () => {
  for (const attempt of [path, null, undefined, origin+registrationPath, '/activate/'+'a'.repeat(19), '/activate/'+'a'.repeat(91), registrationPath+'\r\nBcc: third@else.invalid', registrationPath+'?redirect=bad', registrationPath+'#id', registrationPath+'%0a', registrationPath+'/..']) {
    assert.throws(()=>compose({...base,type:'REGISTRATION_ACTIVATION',path:attempt}),{message:'INVALID_ACCESS_PATH'});
  }
  for (const type of ['ACTIVATION','PASSWORD_RESET']) {
    assert.throws(()=>compose({...base,type,path:registrationPath}),{message:'INVALID_ACCESS_PATH'});
  }
});

for (const [type,hours,audience] of [
  ['ACTIVATION',24],['REGISTRATION_ACTIVATION',72],
  ['PASSWORD_RESET',2],['PASSWORD_RESET',2,'staff'],['PASSWORD_RESET',24,'agency'],
]) {
  test('Validité du lien · ' + type + ' · ' + (audience ?? 'défaut'), () => {
    const max = hours * 3600_000;
    const input = {...access,type,audience,path:pathFor(type)};
    for (const delta of [-1, 0, max+1]) {
      const invalid = new Date(now.getTime()+delta);
      assert.throws(()=>compose({...input,expiresAt:invalid}), {message:'INVALID_ACCESS_LIFETIME'});
    }
    for (const delta of [1,3600_000,max]) {
      const valid = new Date(now.getTime()+delta);
      assert.deepEqual(compose({...input,expiresAt:valid}),compose({...input,now:now.toISOString(),expiresAt:valid.toISOString()}));
    }
  });
}
