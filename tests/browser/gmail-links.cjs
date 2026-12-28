// Additional assertions on the exact single-document agency interface served
// in production. The parent owns an isolated loopback database and browser.
// Never call an external host, send Gmail, print URLs, log data or take screenshots.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async function mailRoutes({browser,admin,pool,secret,totp,openPortal,attempt,origin}){
  const state=(await pool.query('select current_database() db,inet_server_addr() ip,inet_server_port() port')).rows[0];
  assert.deepEqual(state,{db:'panorama_local_test',ip:'127.0.0.1',port:5442});
  assert.equal(origin,'http://127.0.0.1:3528');
  assert.equal(process.env.DATABASE_SCHEMA,'visa_os_preview');
  assert.equal(process.env.TRANSACTIONAL_EMAIL_PROVIDER,'disabled');
  const {userByEmail,registrationPdf}=require('../helpers/fixtures.ts');
  const {applyPriceAdjustment}=require('../../src/lib/price-adjustments.ts');
  const {changeApplicationStatus,recordApplicationDecision}=require('../../src/lib/applications.ts');
  const {requestAdditionalDocument,requestDocumentReplacement}=require('../../src/lib/document-requests.ts');
  const {createTopupRequest,processTopupRequest}=require('../../src/lib/topup.ts');
  const {paymentProof}=require('../helpers/payment-proof.ts');
  const {documentTypeIdByCode}=require('../helpers/fixtures.ts');
  const {destination,OFFLINE}=await import('../../src/lib/visa-os-gmail/messages/common.mjs');
  const {mailTarget}=await import('../../src/lib/visa-os-gmail/messages/links.mjs');
  const staff=await userByEmail('admin@test.example');
  const finance=await userByEmail('superadmin@test.example');
  const agency=await userByEmail('a-admin@test.example');
  const cases=(await pool.query('select id,reference from visa_os_preview.applications where agency_id=$1 order by created_at,id',[agency.agencyId])).rows;
  assert.equal(cases.length,3);
  const [a,b,c]=cases,other=await openPortal(browser,'b-admin@test.example',secret);
  const table=(await pool.query('select id,reference from visa_os_preview.wallet_topup_requests where idempotency_key=$1',[attempt])).rows[0];
  const ledger=await applyPriceAdjustment({actor:finance,applicationId:c.id,type:'REFUND',amount:7.5,
    idempotencyKey:randomUUID(),reason:'Synthetic case refund'});
  const ledgerReference=(await pool.query('select reference from visa_os_preview.wallet_transactions where id=$1',[ledger.walletTransactionId])).rows[0].reference;
  const partial=await createTopupRequest({actor:agency,agencyId:agency.agencyId,amount:803,proof:paymentProof(),idempotencyKey:randomUUID()});
  await processTopupRequest({actor:finance,requestId:partial.id,decision:'CREDIT',amount:613,decisionNote:'Synthetic reconciliation'});
  const need=await requestAdditionalDocument({actor:staff,applicationId:b.id,documentTypeId:await documentTypeIdByCode('INSURANCE'),reason:'Synthetic insurance request'});
  for(const toStatusCode of ['DOCUMENTS_CHECKING','IN_PROCESS'])await changeApplicationStatus({actor:staff,applicationId:a.id,toStatusCode});
  await recordApplicationDecision({actor:staff,applicationId:a.id,outcome:'APPROVED',file:registrationPdf()});
  console.log('Decision, required file, partial payment and refund committed in isolated database');
  const link=(type,facts)=>new URL(destination({type,facts},OFFLINE)).pathname;
  const wait=async (page,selector)=>{
    await page.locator(selector).first().waitFor({state:'visible',timeout:20000});
  };
  const casesSeen=[];
  async function visit(type,facts,surface,positive,marker,screen='desktop'){
    const path=link(type,facts);
    const page=admin.page;
    await page.setViewportSize(screen==='mobile'?{width:375,height:812}:{width:1366,height:820});
    const matched=mailTarget(path.slice(8));
    assert.ok(matched);
    await page.goto(path);
    await wait(page,surface);
    await positive(page);
    assert.ok(!admin.faults.length);
    await other.page.goto(path);
    await wait(other.page,'[data-do="menu:more"]');
    if(matched.includes('wallet'))await wait(other.page,'#cxTx');
    // The foreign user sees neither the requested operation nor its drawer.
    assert.equal(await other.page.evaluate(m=>document.body.innerText.includes(m),marker),false);
    assert.ok(!other.faults.length);
    casesSeen.push(type);
    console.log('PASS agency and other tenant',type,screen);
  }
  const selected=ref=>async p=>assert.ok(await p.evaluate(r=>document.querySelector('#record .rec')?.dataset.ref===r,ref));
  await visit('FIRST_SUBMISSION',{applicationId:a.id},'#record .rec',selected(a.reference),a.reference);
  const post=new FormData();
  post.set('attempt',randomUUID());post.set('visibility','AGENCY');
  post.set('body','Synthetic request for the partner portal');
  // Use the same server-only marker as vitest.config.mts, for this node
  // test process only. The running portal keeps its real module loader.
  const marker=require("node:module").registerHooks({resolve(name,context,next){
    return name==="server-only"?next("next/dist/compiled/server-only/empty.js",context):next(name,context);
  }});
  let sent;
  try{sent=await require('../../src/lib/case-messages.ts').postCaseMessage(staff,a.id,post);}
  finally{marker.deregister();}
  const {messageNoticeId}=require('../../src/lib/visa-os-gmail/portal-gmail.ts');
  const readStatus=async user=>(await pool.query(`select read_at is not null seen from visa_os_preview.notifications
    where id=$1 and user_id=$2 and application_id=$3 and type='MESSAGE_POSTED'`,[messageNoticeId(sent,user.id),user.id,a.id])).rows[0]?.seen;
  const member=await userByEmail('a-user@test.example');
  assert.equal(await readStatus(agency),false);
  assert.equal(await readStatus(member),false);
  // Wait for the actual acknowledgement within the portal's own deadline.
  // A cold Next development route can take longer than an arbitrary six seconds.
  const [reading]=await Promise.all([
    admin.page.waitForRequest(r=>r.url()===origin+'/api/agency/cases/'+a.id+'/messages-read'
      &&r.method()==='POST',{timeout:180000}),
    visit('MESSAGE_POSTED',{applicationId:a.id},'#room3 #writeBody3',async p=>{
      await wait(p,'#threadflow3 [data-first-unread="true"]');
      assert.ok(await p.evaluate(ref=>msgId===ref&&!!document.getElementById('threadflow3'),a.reference));
    },a.reference,'mobile')
  ]);
  const ack=await reading.response();
  assert.ok(ack,"The portal did not receive confirmation of the read state");
  assert.equal(ack.status(),200);
  assert.equal((await ack.json()).ok,true);
  assert.equal(await readStatus(agency),true);
  assert.equal(await readStatus(member),false);
  console.log('PASS exact read from the agency conversation, no cross-user read');
  await visit('MISSING_DOCUMENTS',{applicationId:b.id,requestId:need.id},'.dsReplace34',async p=>{
    assert.ok(await p.evaluate(id=>document.querySelector('.dsReplace34').dataset.requests.split('/').includes(id)
      &&document.getElementById('dsSend').disabled,need.id));
  },b.reference,'mobile');
  const activeUpload=async p=>{
    await p.waitForFunction(()=>document.activeElement?.getAttribute('data-do')?.startsWith('dsPickFile34:'));
    assert.ok(await p.evaluate(id=>document.querySelector('.dsReplace34').dataset.requests.split('/').includes(id),need.id));
  };
  await visit('FIRST_SUBMISSION',{applicationId:b.id,next:'documents',requestId:need.id},'.dsReplace34',activeUpload,b.reference);
  await visit('APPLICATION_SUBMITTED',{applicationId:b.id,next:'documents',requestId:need.id},'.dsReplace34',activeUpload,b.reference,'mobile');
  await visit('DOCUMENT_REQUESTED',{applicationId:b.id,requestId:randomUUID()},'.dsReplace34',activeUpload,b.reference);
  const {rows:[photo]}=await pool.query(`select d.checklist_item_id as item,d.status from visa_os_preview.documents d
    join visa_os_preview.checklist_items ci on ci.id=d.checklist_item_id
    where d.application_id=$1 and ci.document_type_code='PHOTO' order by d.version desc limit 1`,[b.id]);
  assert.equal(photo.status,'UPLOADED');
  const replace=await requestDocumentReplacement({applicationId:b.id,actor:staff,requireUnrequested:true,
    checklistItemId:photo.item,reason:'Copie floue.'});
  await visit('DOCUMENT_REQUESTED',{applicationId:b.id,requestId:replace.id},'.dsReplace34',async p=>{
    await activeUpload(p);
    assert.ok(await p.evaluate(id=>{
      const ids=document.querySelector('.dsReplace34').dataset.requests.split('/');
      return ids.length===2&&ids.includes(id)&&document.activeElement?.getAttribute('data-do')==='dsPickFile34:'+ids.indexOf(id);
    },replace.id));
  },b.reference,'mobile');
  await visit('MISSING_DOCUMENTS',{applicationId:a.id,requestId:randomUUID()},'#record .rec',async p=>{
    await selected(a.reference)(p);
    assert.equal(await p.locator('.dsReplace34').count(),0);
    await p.getByText('Aucune pièce à déposer pour ce dossier.',{exact:true}).first().waitFor({state:'visible',timeout:5000});
  },a.reference,'mobile');
  await visit('VISA_READY',{applicationId:a.id},'#official-decision',async p=>{
    await selected(a.reference)(p);
    assert.ok(await p.evaluate(()=>document.querySelector('#official-decision')?.getAttribute('data-do')?.endsWith('_d')));
  },a.reference);
  const proof=ref=>async p=>assert.ok(await p.evaluate(v=>document.querySelector('.sheet')?.innerText.includes(v),ref));
  await visit('WALLET_TOPUP_DECIDED',table,'.sheet .cxSheet',proof(table.reference),table.reference);
  await visit('WALLET_TOPUP_DECIDED',partial,'.sheet .cxSheet',async p=>{
    await proof(partial.reference)(p);
    assert.ok(await p.evaluate(()=>document.querySelector('.cxSheet h2')?.innerText.includes('613')&&document.querySelector('.cxSheet')?.innerText.includes('803')));
  },partial.reference,'mobile');
  await visit('REFUND_CREDITED',{ledgerReference},'.sheet .cxSheet',proof(ledgerReference),ledgerReference,'mobile');
  assert.equal(casesSeen.length,12);
  // Signed-out browser, no referrer, no auth cookie or preselected account.
  const agencyPath=link('MESSAGE_POSTED',{applicationId:a.id});
  const back=await openPortal(browser,'a-admin@test.example',secret,null,agencyPath);
  await wait(back.page,'#room3 #writeBody3');
  assert.ok(!back.faults.length);
  const pending=await createTopupRequest({actor:agency,agencyId:agency.agencyId,amount:450,proof:paymentProof(),idempotencyKey:randomUUID()});
  const accounting=await userByEmail('accounting@test.example');
  const password=await require('../../src/lib/crypto.ts').hashPassword(secret);
  const mfa=require('../../src/lib/mfa-crypto.ts').encryptMfaSecret(totp,accounting.id,process.env.MFA_ENCRYPTION_KEY);
  await pool.query('update visa_os_preview.users set password_hash=$1 where id=$2',[password,accounting.id]);
  await pool.query("insert into visa_os_preview.mfa_credentials(user_id,encrypted_secret,enrollment_expires_at,confirmed_at) values($1,$2,now()+interval '1 hour',now())",[accounting.id,mfa]);
  const staffPath=link('TOPUP_REQUESTED',{topupId:pending.id});
  const billing=await openPortal(browser,'accounting@test.example',secret,totp,staffPath);
  assert.equal(new URL(billing.page.url()).searchParams.get('topup'),pending.id);
  await wait(billing.page,'#topup-'+pending.id);
  assert.ok(!billing.faults.length);
  const blocked=await other.page.request.get(staffPath,{maxRedirects:0});
  assert.equal(blocked.status(),307);
  assert.equal(blocked.headers().location,'/portal');
  await blocked.dispose();
  for(const address of [agencyPath+'?next=//other.invalid','/ouvrir/messages/invalid','/ouvrir/credit/other']){
    const res=await admin.page.request.get(address,{maxRedirects:0});
    assert.equal(res.status(),404);
    await res.dispose();
  }
  console.log('PASS signed-out agency and staff MFA resume, wrong role and three invalid routes');
  await pool.query('update visa_os_preview.users set must_change_password=true where id=$1',[member.id]);
  const rotated=await openPortal(browser,'a-user@test.example',secret,null,agencyPath,true);
  await wait(rotated.page,'#room3 #writeBody3');
  assert.ok(!rotated.faults.length);
  console.log('PASS mandatory password rotation before returning to the original thread');
};
