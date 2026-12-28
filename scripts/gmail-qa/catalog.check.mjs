import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TYPES,variants,permits,audienceFor} from '../../src/lib/visa-os-gmail/messages/catalog.mjs';
import {gmailReadiness,mailAllowed} from '../../src/lib/visa-os-gmail/gmail.mjs';
const base={VERCEL_ENV:'production',DATABASE_SCHEMA:'visa_os',VERCEL_GIT_COMMIT_REF:'release',
 TRANSACTIONAL_EMAIL_PROVIDER:'gmail-api',VISA_OS_GMAIL_MODE:'transactional',TRANSACTIONAL_EMAIL_APP_ORIGIN:'https://visa.essafariavoyages.com',
 VISA_OS_GMAIL_CLIENT_ID:'stub',VISA_OS_GMAIL_CLIENT_SECRET:'stub',VISA_OS_GMAIL_REFRESH_TOKEN:'stub',VISA_OS_GMAIL_QUEUE_KEY:'a'.repeat(43)};
const allowed=['REGISTRATION_RECEIVED','REGISTRATION_ACTIVATION','ACTIVATION','PASSWORD_RESET','ACCOUNT_READY','PASSWORD_CHANGED',
  'APPLICATION_SUBMITTED','MESSAGE_POSTED','APPLICATION_DECISION','DOCUMENT_REQUESTED','CANCELLATION_APPROVED','CANCELLATION_REFUSED',
  'WALLET_TOPUP_DECIDED','TOPUP_REQUESTED','VISA_READY','MISSING_DOCUMENTS','REFUND_CREDITED','ACTIVATION_REMINDER','FIRST_SUBMISSION'];
test('Exactly 18 communications and 25 distinct variants aligned with the positive list',()=>{
  assert.deepEqual([...new Set(variants.map(([n])=>Number.parseInt(n)))],Array.from({length:18},(_,i)=>i+1));
  assert.equal(new Set(variants.map(v=>v[0])).size,25);
  assert.deepEqual([...new Set(variants.map(v=>v[1]))].sort(),allowed.slice().sort());
  assert.deepEqual(TYPES.slice().sort(),allowed.slice().sort());
});
for(let i=0;i<16;i++)test('Both layers and audiences, switch matrix '+i.toString(2).padStart(4,'0'),()=>{
  const env={...base};
  const [access,updates,register,staff]=['ACCESS','UPDATES','REGISTRATIONS','STAFF'].map((name,index)=>{
    const flag=!!(i&(1<<index));env['VISA_OS_GMAIL_'+name]=flag?'1':'0';return flag;
  });
  assert.equal(gmailReadiness(env).ready,access||updates);
  for(const type of allowed){
    const authorized=type==='TOPUP_REQUESTED'?staff&&updates:type==='REGISTRATION_RECEIVED'?register&&updates:
      type==='REGISTRATION_ACTIVATION'?register&&access:type==='ACTIVATION_REMINDER'?access&&updates:
      ['ACTIVATION','PASSWORD_RESET'].includes(type)?access:updates;
    for(const role of ['staff','agency','other',null]){
      const expected=authorized&&role===(type==='TOPUP_REQUESTED'?'staff':'agency');
      assert.equal(permits(env,type,role),expected);
      assert.equal(mailAllowed(type,role,env),expected);
    }
  }
});
for(const invalid of ['STATUS_CHANGED','WALLET_ADJUSTED','PRICE_ADJUSTED','DOCUMENT_REJECTED','DOCUMENTS_REQUIRED',
 'DOCUMENT_UPLOADED','DOCUMENT_ACCEPTED','APPLICATION_COMPLETED','REGISTRATION_APPROVED','AGENCY_ONBOARDED',
 'REGISTRATION_DECLINED','REGISTRATION_INFORMATION','REGISTRATION_FOLLOWUP','REGISTRATION_FILES_RECEIVED',
 'RECOVERY_REQUESTED','APPLICATION_ASSIGNED','CANCELLATION_REQUESTED','TRAVELLER_PASSPORT_EXPIRES','MARKETING',
 'INTERNAL_TEST','DELIVERY_PROBE','BULK_EMAIL','constructor','__proto__',undefined,null,[],1,{}]){
  test('Out of scope · '+String(invalid),()=>{
    assert.equal(audienceFor(invalid),null);
    assert.equal(permits({},invalid,'agency'),false);
    assert.equal(permits({},invalid,'staff'),false);
  });
}
