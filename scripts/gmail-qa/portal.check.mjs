import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fixture as f, hashToken } from './doublures.mjs';

const src=new URL('../../src/lib/visa-os-gmail/portal-gmail.ts',import.meta.url);
const target=new URL('./doublures.mjs',import.meta.url);
const hooks=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL!==src.href || id==='node:crypto' || id==='./mail-runtime.mjs' || id==='./routing.mjs') return next(id,ctx);
  if(!['next/server','drizzle-orm','@/lib/db','@/lib/crypto','@/db/schema','./gmail.mjs'].includes(id)) throw Error('Unexpected dependency');
  return {shortCircuit:true,url:target.href};
}});
const {queueGmailAccess,queueGmailUpdates}=await import(src.href);
hooks.deregister();

const token='fake-activation-token-0000000';
const email='agency@example.invalid';
const account={userId:'user',agencyId:'tenant',token,issuedTo:email,type:'PASSWORD_RESET'};
const id='issued-once';
const notice='notif-1';
function setup(t){
  const env=process.env;
  process.env={VERCEL_ENV:'production',VISA_OS_GMAIL_ACCESS:'1',VISA_OS_GMAIL_UPDATES:'1'};
  t.after(()=>{process.env=env;});
  t.mock.method(console,'warn',()=>{});
  const link={id,userId:'user',tokenHash:hashToken(token),expiresAt:new Date(Date.now()+3600000),usedAt:null};
  Object.assign(f,{ready:true,tasks:[],sent:[],noContext:false,
    agencies:[{id:'tenant',status:'ACTIVE'}],
    users:[{id:'user',agencyId:'tenant',role:'AGENCY_ADMIN',status:'ACTIVE',activationPending:false,email,credentialVersion:3}],
    notifications:[{id:notice,agencyId:'tenant',applicationId:'case',userId:'user',type:'DOCUMENT_REQUESTED',documentRequestId:'req'}],
    applications:[{id:'case',agencyId:'tenant',decisionAt:null}],
    documentRequests:[{id:'req',applicationId:'case',status:'OPEN'}],
    agencyRegistrations:[{adminUserId:'user',agencyId:'tenant',status:'APPROVED',locale:'ar'}],
    accountAccessTokens:[{...link,credentialVersion:3,purpose:'PASSWORD_RESET'}],
    accountActivationTokens:[{...link,purpose:'AGENCY_ADMIN_ACTIVATION'}],
  });
  return async()=>{
    assert.equal(f.sent.length,0);
    for(const fn of f.tasks)await fn();
    assert.equal(console.warn.mock.calls.length,0);
    return f.sent;
  };
}
test('Bonne agence, bonne langue, aucune donnée du dossier',async t=>{
  const run=setup(t);
  queueGmailUpdates([notice]);
  assert.deepEqual(await run(),[{eventId:notice,type:'DOCUMENT_REQUESTED',to:email,locale:'ar'}]);
});
test('Décision effectivement enregistrée, sans motif ni résultat',async t=>{
  const run=setup(t);
  f.notifications[0].type='APPLICATION_DECISION';
  f.applications[0].decisionAt=new Date();f.agencyRegistrations=[];
  queueGmailUpdates([notice]);
  assert.deepEqual(await run(),[{eventId:notice,type:'APPLICATION_DECISION',to:email,locale:'fr'}]);
});
for (const [label,change] of [
  ['agence suspendue',()=>f.agencies[0].status='SUSPENDED'],['utilisateur suspendu',()=>f.users[0].status='SUSPENDED'],
  ['compte du personnel',()=>f.users[0].role='ADMIN'],['autre agence liée à l’utilisateur',()=>f.users[0].agencyId='other'],
  ['utilisateur différent',()=>f.users[0].id='other'],
]){
  test('Aucun message pour '+label,async t=>{
    const run=setup(t);queueGmailUpdates([notice]);queueGmailAccess(account);
    queueGmailAccess({...account,type:'REGISTRATION_ACTIVATION'});change();
    assert.equal(f.tasks.length,3);assert.deepEqual(await run(),[]);
  });
}
for (const [label,change] of [
  ['dossier d’une autre agence',()=>f.applications[0].agencyId='other'],['notification d’une autre agence',()=>f.notifications[0].agencyId='other'],
  ['pièce déjà reçue',()=>f.documentRequests[0].status='FULFILLED'],['requête d’un autre dossier',()=>f.documentRequests[0].applicationId='other'],
  ['notification sans décision',()=>f.notifications[0].type='APPLICATION_DECISION'],['changement de solde',()=>f.notifications[0].type='WALLET_ADJUSTED'],
  ['événement non demandé',()=>f.notifications[0].id='other']]){
  test('Aucun envoi pour '+label,async t=>{
    const run=setup(t);queueGmailUpdates([notice]);change();assert.deepEqual(await run(),[]);
  });
}
for(const type of ['REGISTRATION_ACTIVATION','ACTIVATION','PASSWORD_RESET']){
  test('Émission autorisée après validation de la ligne '+type,async t=>{
    const run=setup(t);f.accountAccessTokens[0].purpose=type;
    queueGmailAccess({...account,type});
    const [out]=await run();
    assert.equal(f.sent.length,1);assert.equal(out.to,email);assert.equal(out.eventId,id);assert.equal(out.locale,'ar');
    if (type==='PASSWORD_RESET') assert.equal(out.audience,'agency');
    assert.equal(out.path,(type==='REGISTRATION_ACTIVATION'?'/activate/':'/reset-access/')+token);
  });
}
for (const [label,change] of [
  ['mot de passe changé',()=>f.users[0].credentialVersion++],['jeton invalide',()=>f.accountAccessTokens[0].tokenHash='other'],
  ['activation en attente',()=>f.users[0].activationPending=true],
  ['jeton utilisé',()=>f.accountAccessTokens[0].usedAt=new Date()],['jeton expiré',()=>f.accountAccessTokens[0].expiresAt=new Date(0)],
  ['adresse modifiée',()=>f.users[0].email='different@example.invalid'],['objet incorrect',()=>f.accountAccessTokens[0].purpose='ACTIVATION']]){
  test('Bloque le lien si '+label,async t=>{
    const run=setup(t);queueGmailAccess(account);change();assert.deepEqual(await run(),[]);
  });
}
test('Inscription non approuvée',async t=>{
  const run=setup(t);f.agencyRegistrations[0].status='PENDING';queueGmailAccess({...account,type:'REGISTRATION_ACTIVATION'});
  assert.deepEqual(await run(),[]);
});
test('Configuration incomplète ou Preview, aucun envoi depuis un événement métier',t=>{
  setup(t);f.ready=false;queueGmailAccess(account);queueGmailUpdates([notice]);
  f.ready=true;process.env.VERCEL_ENV='preview';queueGmailAccess(account);queueGmailUpdates([notice]);
  assert.equal(f.tasks.length,0);assert.equal(f.sent.length,0);
});
test('Aucun blocage métier en l’absence de contexte HTTP',t=>{
  setup(t);f.noContext=true;queueGmailAccess(account);queueGmailUpdates([notice]);
  assert.equal(f.sent.length,0);assert.equal(console.warn.mock.calls.length,2);
});
