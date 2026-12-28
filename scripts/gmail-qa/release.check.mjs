import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {checkMailConfiguration as check} from '../lib/gmail-release-check.mjs';
const base={VERCEL_ENV:'production',DATABASE_SCHEMA:'visa_os',VERCEL_GIT_COMMIT_REF:'release-fixture',
 TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://visa.essafariavoyages.com',TRANSACTIONAL_EMAIL_PROVIDER:'gmail-api',
 VISA_OS_GMAIL_MODE:'transactional',VISA_OS_GMAIL_ACCESS:'0',VISA_OS_GMAIL_UPDATES:'0',
 VISA_OS_GMAIL_REGISTRATIONS:'0',VISA_OS_GMAIL_STAFF:'0'};
test('A private deployment may verify disabled families with no access grant',()=>{
 assert.deepEqual(check(base),{flags:'0000',credentials:false,privateKeys:false});
});
test('A deployment with any active email family needs both private keys and all three server settings',()=>{
 const complete={...base,VISA_OS_GMAIL_ACCESS:'1',VISA_OS_GMAIL_UPDATES:'1',
  VISA_OS_GMAIL_STAFF:'1',VISA_OS_GMAIL_REGISTRATIONS:'1',VISA_OS_GMAIL_QUEUE_KEY:randomBytes(32).toString('base64url'),
  CRON_SECRET:randomBytes(32).toString('base64url'),VISA_OS_GMAIL_CLIENT_ID:'unit',VISA_OS_GMAIL_CLIENT_SECRET:'dummy',
  VISA_OS_GMAIL_REFRESH_TOKEN:'sample'};
 assert.deepEqual(check(complete),{flags:'1111',credentials:true,privateKeys:true});
 for(const key of ['VISA_OS_GMAIL_CLIENT_ID','VISA_OS_GMAIL_CLIENT_SECRET','VISA_OS_GMAIL_REFRESH_TOKEN',
  'VISA_OS_GMAIL_QUEUE_KEY','CRON_SECRET','VISA_OS_GMAIL_UPDATES','VISA_OS_GMAIL_ACCESS'])
   assert.throws(()=>check({...complete,[key]:''}),/MAIL_RELEASE_NOT_READY/);
 for(const cfg of [{VISA_OS_MAIL_PREVIEW_TO:'x'},{DATABASE_SCHEMA:'visa_os_preview'},{VERCEL_ENV:'preview'},
   {VISA_OS_GMAIL_MODE:'internal-test'},{TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://preview.example.invalid'},
   {VERCEL_GIT_COMMIT_REF:'codex/isolated-clean-preview-gmail-20261227'}]){
   assert.throws(()=>check({...base,...cfg}),/MAIL_RELEASE_NOT_READY/);
   assert.throws(()=>check({...complete,...cfg}),/MAIL_RELEASE_NOT_READY/);
 }
 for(const cfg of [{VISA_OS_GMAIL_ACCESS:'0'},{VISA_OS_GMAIL_UPDATES:'0'},{CRON_SECRET:complete.VISA_OS_GMAIL_QUEUE_KEY}])
   assert.throws(()=>check({...complete,...cfg}),/MAIL_RELEASE_NOT_READY/);
});
