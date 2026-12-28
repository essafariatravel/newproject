// Use real portal transactions and isolate only Gmail, scheduling and HTTP.
import {sandbox,flush,containsBoth} from "./helpers/mail";
import {randomUUID} from "node:crypto";
import {qualifiedTable} from "@/lib/database-schema";
import {readMailActivity} from "@/lib/visa-os-gmail/activity";
import * as groupPolicy from "@/lib/group-policy";
import * as decisionFiles from "@/lib/applications";
import {expect,it,vi} from "vitest";
import {and,eq,sql} from "drizzle-orm";
import {documentTypeIdByCode,nextIp,registrationData,registrationPdf,userByEmail} from "./helpers/fixtures";
import {paymentProof} from "./helpers/payment-proof";
import {db,pool} from "@/lib/db";
import {applicants,applications,checklistItems,documents,users,visaTypes} from "@/db/schema";
import {approveRegistration,rejectRegistration,requestMoreInformation,startRegistrationReview,submitAgencyRegistration} from "@/lib/registrations";
import {createRegistrationFollowup,resolveRegistrationFollowup,uploadRegistrationFollowup} from "@/lib/registration-followup";
import {changeApplicationStatus,createDraftApplication,getApplicationForUser,recordApplicationDecision,submitApplication} from "@/lib/applications";
import {requestAdditionalDocument,requestDocumentReplacement} from "@/lib/document-requests";
import {getDocumentForUser,reviewDocument,uploadDocument} from "@/lib/documents";
import {adjustWallet} from "@/lib/wallet";
import {createTopupRequest,processTopupRequest,topupRequestById,listTopupRequests} from "@/lib/topup";
import {applyPriceAdjustment} from "@/lib/price-adjustments";
import {decideApplicationCancellation,requestApplicationCancellation} from "@/lib/application-cancellations";
import {submitVisaRequest} from "@/lib/requests";
import {appContextFor,postCaseMessage} from "@/lib/case-messages";
import {runMailWorker} from "@/lib/visa-os-gmail/worker";

const owner=()=>userByEmail("superadmin@test.example");
const staff=()=>userByEmail("admin@test.example");
const other=()=>userByEmail("a-admin@test.example");
const agency=()=>userByEmail("b-admin@test.example");
const agencyB=["b-admin@test.example","b-user@test.example"];
const finance=["superadmin@test.example","accounting@test.example"];
const team=[...finance,"admin@test.example","agent@test.example"];
const pairs=(who:string[],what:string):[string,string][]=>who.map(to=>[to,what]);
const both=(what:string)=>pairs(agencyB,what);
const ref=(title:string,reference:string)=>title+" · "+reference;
const register=(data=registrationData({locale:"fr"}))=>submitAgencyRegistration({data,files:[],ipAddress:nextIp()});
async function inbox(kind:string,who:string[],id?:string){
  const r=await pool.query(`select distinct u.email from notifications n join users u on u.id=n.user_id
    where n.type=$1 and ($2::uuid is null or n.application_id=$2)`,[kind,id??null]);
  expect(r.rows.map(x=>x.email).sort().join()===who.slice().sort().join()).toBe(true);
}
async function abortCommit(table: "agency_registration_history" | "notifications", attempt: () => Promise<unknown>) {
  await db.execute(sql`create function public.fail_test_mail_commit() returns trigger language plpgsql
    as $$ begin raise exception 'synthetic mail commit failure'; end $$`);
  try {
    await db.execute(sql.raw(`create constraint trigger fail_test_mail_commit after insert on public.${table}
      deferrable initially deferred for each row execute function public.fail_test_mail_commit()`));
    try {
      await expect(attempt()).rejects.toThrow();
    } finally {
      await db.execute(sql.raw(`drop trigger fail_test_mail_commit on public.${table}`));
    }
  } finally {
    await db.execute(sql`drop function public.fail_test_mail_commit()`);
  }
}

it("01 · deferred rollback, duplicate, review, refusal and follow-up uploads never send a staff or follow-up email",async()=>{
  const data=registrationData({locale:"fr"});
  await abortCommit("agency_registration_history",()=>register(data));
  expect((await pool.query("select 1 from agency_registrations where email=$1",[data.email])).rowCount).toBe(0);
  await flush({});
  const {id,reference}=await register(data);
  await inbox("REGISTRATION_SUBMITTED",team);
  await expect(register(data)).rejects.toMatchObject({code:"DUPLICATE"});
  await flush({[data.email]:ref("Inscription reçue",reference)});
  const actor=await staff();
  await requestMoreInformation(id,actor,"Confirm the office contact details.");
  await rejectRegistration(id,actor,"Unable to validate the supplied credentials.");
  await expect(rejectRegistration(id,actor,"Duplicate action")).rejects.toMatchObject({code:"INVALID_STATE"});
  await flush({});
  const extra=registrationData({locale:"fr"});
  const registration=await register(extra);
  await flush({[extra.email]:"Inscription reçue · "+registration.reference});
  await startRegistrationReview(registration.id,actor);
  const {token}=await createRegistrationFollowup({registrationId:registration.id,actor,note:"Send both registration documents.",
    slots:[{category:"COMMERCIAL_REGISTRATION",label:"Company record"},{category:"OTHER",label:"Certificate"}]});
  const slots=(await resolveRegistrationFollowup(token))!.slots;
  expect(slots.length).toBe(2);
  const send=(i:number)=>uploadRegistrationFollowup({token,slotId:slots[i]!.id,file:registrationPdf()});
  await send(0);
  await send(1);
  await expect(send(1)).rejects.toMatchObject({code:"INVALID_LINK"});
  await flush({});
});

it("registration switch off · preserve registration review and approval inside the portal, no email invitation",async()=>{
  sandbox.env.VISA_OS_GMAIL_REGISTRATIONS="0";
  try{
    const {id}=await register();
    const approval=await approveRegistration({registrationId:id,actor:await staff()});
    expect((await pool.query("select 1 from notifications where type='REGISTRATION_APPROVED' and user_id=$1",[approval.adminUserId])).rowCount).toBe(1);
    expect((await pool.query("select 1 from account_activation_tokens where user_id=$1",[approval.adminUserId])).rowCount).toBe(0);
    await flush({});
  }finally{sandbox.env.VISA_OS_GMAIL_REGISTRATIONS="1";}
});

async function draft(passport:string,actor:Awaited<ReturnType<typeof agency>>){
  const agencyId=actor.agencyId!;
  await adjustWallet({agencyId,actor:await owner(),amount:500,reason:"Preview wallet funding"});
  const [visa]=await db.select({id:visaTypes.id}).from(visaTypes).where(eq(visaTypes.code,"JP-BUS"));
  const app=await createDraftApplication({agencyId,visaTypeId:visa!.id,createdBy:actor});
  const applicationId=app.id;
  await db.insert(applicants).values({applicationId,firstName:"Preview",lastName:"Fixture",dateOfBirth:"1990-01-01",
    nationality:"Japanese",passportNumber:passport,passportExpiryDate:"2036-01-01"});
  const items=await db.select().from(checklistItems).where(and(eq(checklistItems.applicationId,applicationId),eq(checklistItems.required,true)));
  expect(items.length).toBeGreaterThan(0);
  for(const item of items)await uploadDocument({applicationId,actor,file:registrationPdf(),checklistItemId:item.id});
  return {applicationId,actor,reference:app.reference,items};
}
const normal=(r:string)=>ref("Dépôt reçu",r);
const first=(reference:string)=>ref("Premier dépôt",reference);
async function submitted(passport:string){
  const d=await draft(passport,await agency());
  await flush({});
  await submitApplication(d);
  const messages=await flush(both(normal(d.reference)));
  for(const m of messages){
    containsBoth(m,d.reference,"Japon","Japan Business Visa");
    expect(m.url.endsWith("/portal/applications/"+d.applicationId)).toBe(true);
    expect((m.text+m.html).includes(passport)).toBe(false);
  }
  await expect(submitApplication(d)).rejects.toMatchObject({code:"ALREADY_SUBMITTED"});
  await flush({});
  return d;
}
async function progress(id:string){
  const actor=await staff();
  for(const toStatusCode of ["DOCUMENTS_CHECKING","IN_PROCESS"])await changeApplicationStatus({actor,applicationId:id,toStatusCode});
  await flush({});
}
it("18 + 06 · simultaneous first submissions preserve two complete receipts per account and a single first case",async()=>{
  const actor=await agency();
  const a=await draft("PX900001",actor),b=await draft("PX900002",actor);
  await inbox("WALLET_ADJUSTED",[agencyB[0]!]);
  await inbox("WALLET_BALANCE_CHANGED",[agencyB[1]!]);
  await flush({});
  await Promise.all([submitApplication(a),submitApplication(b)]);
  const r=await pool.query("select application_id from visa_os_mail.first_submissions where agency_id=$1",[actor.agencyId]);
  expect(r.rowCount).toBe(1);
  const [winner,next]=r.rows[0].application_id===a.applicationId?[a,b]:[b,a];
  const messages=await flush([...both(first(winner!.reference)),...both(normal(next!.reference))]);
  for(const message of messages){
    const d=message.subject===first(winner!.reference)?winner!:next!;
    containsBoth(message,d.reference,"Japan Business Visa","Japon");
    expect(message.url.endsWith("/portal/applications/"+d.applicationId)).toBe(true);
    expect((await getApplicationForUser(d.applicationId,actor)).app.id).toBe(d.applicationId);
    await expect(getApplicationForUser(d.applicationId,await other())).rejects.toMatchObject({code:"NOT_FOUND"});
  }
  await inbox("APPLICATION_SUBMITTED",[...team,...agencyB],a.applicationId);
  await expect(submitApplication(a)).rejects.toThrow();
  await getApplicationForUser(a.applicationId,actor);
  await flush({});
},30000);

async function releaseThread(id:string){
  await pool.query(`update visa_os_mail.outbox set available_at=statement_timestamp()
    where kind='MESSAGE_POSTED' and scope_id=$1 and state='ready'`,[id]);
}

it("07 · agency and internal messages stay silent, visible message only once and no body, withdrawal at final read",async()=>{
  const {applicationId,actor,reference}=await submitted("PX900003");
  const reviewer=await staff();
  const fd=new FormData();
  fd.set("body","PRIVATE_MARKER");
  await postCaseMessage(actor,applicationId,fd);
  fd.set("visibility","INTERNAL");
  await postCaseMessage(reviewer,applicationId,fd);
  await flush({});
  fd.set("visibility","AGENCY");fd.set("attempt",randomUUID());
  await postCaseMessage(reviewer,applicationId,fd);
  await postCaseMessage(reviewer,applicationId,fd);
  await flush({}); // In-app is immediate. Leave a short window to read or group.
  await releaseThread(applicationId);
  const messages=await flush(both("Message · "+reference));
  for(const m of messages){
    containsBoth(m,reference,"Japon");
    expect(m.url.endsWith("/portal/applications/"+applicationId+"?tab=messages")).toBe(true);
  }
  await expect(appContextFor(applicationId,await other())).rejects.toThrow();
  fd.set("attempt",randomUUID());
  await postCaseMessage(reviewer,applicationId,fd);
  await pool.query("update communications set visibility='INTERNAL' where id=$1",[fd.get("attempt")]);
  await releaseThread(applicationId);
  await flush({});
  fd.set("attempt",randomUUID());
  await postCaseMessage(reviewer,applicationId,fd);
  await releaseThread(applicationId);
  sandbox.hook=async()=>{await pool.query("update communications set visibility='INTERNAL' where id=$1",[fd.get("attempt")]);};
  sandbox.tasks.splice(0);
  await flush({},1);
});

it("07 · notified thread, per-recipient read status, concurrent schedulers, no duplicate after a retry",async()=>{
  const {applicationId,actor,reference}=await submitted("PX900103");
  const reviewer=await staff();
  const post=async()=>{
    const fd=new FormData();
    fd.set("body","PRIVATE_MARKER");fd.set("attempt",randomUUID());fd.set("visibility","AGENCY");
    await postCaseMessage(reviewer,applicationId,fd);
  };
  await post();
  await post();
  await flush({});
  const read=await pool.query(`update notifications set read_at=clock_timestamp()
    where application_id=$1 and type='MESSAGE_POSTED' and user_id=$2 and agency_id=$3 returning id`,
    [applicationId,actor.id,actor.agencyId]);
  expect(read.rowCount).toBe(2);
  await releaseThread(applicationId);
  await post(); // arrives at the end of the first two messages’ grace period
  sandbox.tasks.push(async()=>{await runMailWorker(true);});
  const results=await flush({[actor.email]:"Message · "+reference,
    [agencyB[1]!]:"3 messages · "+reference});
  expect(results.every(m=>m.url.endsWith(applicationId+"?tab=messages"))).toBe(true);
  const reservations=await pool.query(`select count(*)::int n,count(distinct j.bundle_id)::int bundles,
    count(*) filter(where j.state='accepted')::int included,
    count(*) filter(where j.state='cancelled' and j.outcome='obsolete')::int ignored,
    count(r.event_id)::int slots from visa_os_mail.outbox j left join visa_os_mail.portal_send_reservations r using(event_id)
    where kind='MESSAGE_POSTED' and scope_id=$1`,[applicationId]);
  expect(reservations.rows[0]).toEqual({n:6,bundles:2,slots:2,included:4,ignored:2});
  await post();
  await pool.query(`update notifications set read_at=clock_timestamp() where application_id=$1 and type='MESSAGE_POSTED'`,[applicationId]);
  await releaseThread(applicationId);
  await flush({});
  await flush({});
},30000);

it("13, 12 and 12r · finance-only pending alerts, partial credit matches ledger, repeated decision and missing rights",async()=>{
  const actor=await agency();
  const input={actor,agencyId:actor.agencyId!,idempotencyKey:randomUUID(),amount:700,proof:paymentProof(),note:"PRIVATE_MARKER"};
  const req=await createTopupRequest(input);
  await inbox("TOPUP_REQUESTED",team);
  expect((await createTopupRequest(input)).id).toBe(req.id);
  // A real pending alert must still resolve after the 50-row queue rolls over.
  const later=await pool.query(`with copies as (
    insert into agencies(legal_name,email)
    select 'Queue fixture '||n, 'queue-'||n||'@example.invalid' from generate_series(1,51) n returning id)
    insert into wallet_topup_requests(agency_id,amount,created_at)
    select id,100,clock_timestamp()+interval '1 second' from copies returning id`);
  expect((await listTopupRequests({status:"PENDING",limit:50})).some(r=>r.id===req.id)).toBe(false);
  expect((await listTopupRequests({status:"PENDING",limit:50,focusId:req.id}))[0]?.id).toBe(req.id);
  const alerts=await flush(pairs(finance,ref("Recharge à vérifier",req.reference)));
  await pool.query("delete from wallet_topup_requests where id=any($1::uuid[])",[later.rows.map(r=>r.id)]);
  for(const m of alerts){
    expect(m.url.endsWith("/admin/billing?topup="+req.id+"#topup-"+req.id)).toBe(true);
    containsBoth(m,req.reference,"700","DZD","Virement bancaire","Agency B Ltd");
    expect((await topupRequestById(req.id,await userByEmail(m.to)))?.agencyId).toBe(actor.agencyId);
  }
  await expect(topupRequestById(req.id,await other())).rejects.toMatchObject({code:"NOT_FOUND"});
  await expect(topupRequestById(req.id,await userByEmail(agencyB[1]!))).rejects.toMatchObject({code:"FORBIDDEN"});
  const decision={requestId:req.id,actor:await owner(),decision:"CREDIT" as const,amount:611.5,decisionNote:"PRIVATE_MARKER"};
  const ok=await processTopupRequest(decision);
  expect((await listTopupRequests({status:"PENDING",limit:50,focusId:req.id})).some(r=>r.id===req.id)).toBe(false);
  await inbox("WALLET_TOPUP_DECIDED",[actor.email]);
  await expect(processTopupRequest(decision)).rejects.toThrow();
  const [receipt]=await flush({[actor.email]:ref("Crédit partiel",req.reference)});
  expect(receipt!.url.endsWith("/portal/wallet?tab=recharges&rq="+encodeURIComponent(req.reference))).toBe(true);
  containsBoth(receipt!,"611,50","700","88,50","Écart non crédité","Montant demandé",req.reference,"DZD");
  expect((await pool.query("select 1 from wallet_transactions where id=$1 and agency_id=$2 and amount=611.50",
    [ok.walletTransactionId,actor.agencyId])).rowCount).toBe(1);

  const full=await createTopupRequest({...input,idempotencyKey:randomUUID()});
  await processTopupRequest({...decision,requestId:full.id,amount:700});
  const [paid]=await flush({[actor.email]:ref("Crédit reçu",full.reference)});
  expect(paid!.text.includes("Montant demandé")).toBe(false);
  containsBoth(paid!,full.reference,"700","DZD");
  const refused=await createTopupRequest({...input,idempotencyKey:randomUUID()});
  const financeUser=await userByEmail(finance[1]!);
  await db.update(users).set({role:"VISA_AGENT"}).where(eq(users.id,financeUser.id));
  try{await flush({[finance[0]!]:ref("Recharge à vérifier",refused.reference)});}
  finally{await db.update(users).set({role:"ACCOUNTING"}).where(eq(users.id,financeUser.id));}
  const outcome=await processTopupRequest({actor:await staff(),requestId:refused.id,decision:"REJECT",decisionNote:"PRIVATE_MARKER"});
  expect(outcome.walletTransactionId).toBeNull();
  const [negative]=await flush({[actor.email]:ref("Recharge refusée",refused.reference)});
  containsBoth(negative!,"700","DZD",refused.reference);
  expect(negative!.url.endsWith("/portal/wallet?tab=recharges&rq="+encodeURIComponent(refused.reference))).toBe(true);
  const closed=await createTopupRequest({...input,idempotencyKey:randomUUID()});
  await processTopupRequest({actor:await staff(),requestId:closed.id,decision:"REJECT",decisionNote:"PRIVATE_MARKER"});
  await flush({[actor.email]:ref("Recharge refusée",closed.reference)});
},30000);

it("11, 10, 16 · refusal, ordinary refund and cancellation credit reconcile exactly once, silent discounts",async()=>{
  const {applicationId,actor,reference}=await submitted("PX900004");
  const adjustment={applicationId,actor:await owner(),type:"DISCOUNT" as const,amount:5,
    reason:"PRIVATE_MARKER",idempotencyKey:randomUUID()};
  await applyPriceAdjustment(adjustment);
  expect((await applyPriceAdjustment(adjustment)).replayed).toBe(true);
  await flush({});
  const refund={...adjustment,type:"REFUND" as const,amount:7.5,idempotencyKey:randomUUID()};
  await applyPriceAdjustment(refund);
  expect((await applyPriceAdjustment(refund)).replayed).toBe(true);
  const [credited]=await flush({[actor.email]:ref("Remboursement",reference)});
  containsBoth(credited!,reference,"7,50","DZD");
  const txRef=new URL(credited!.url).searchParams.get("q");
  expect(txRef).toBeTruthy();
  containsBoth(credited!,txRef!);
  expect((await pool.query("select id from wallet_transactions where reference=$1 and application_id=$2 and agency_id=$3 and amount=7.50",
    [txRef,applicationId,actor.agencyId])).rowCount).toBe(1);
  const reason="Synthetic PRIVATE_MARKER";
  const requestId=await requestApplicationCancellation({applicationId,actor,reason});
  await inbox("CANCELLATION_REQUESTED",team,applicationId);
  await expect(requestApplicationCancellation({applicationId,actor,reason})).rejects.toMatchObject({code:"DUPLICATE"});
  await flush({});
  const reviewer=await staff();
  const balance=async()=> (await pool.query("select balance::text b from agencies where id=$1",[actor.agencyId])).rows[0].b;
  const before=await balance();
  await decideApplicationCancellation({applicationId,requestId,actor:reviewer,reason:"Le dossier a déjà été transmis. PRIVATE_MARKER",decision:"REFUSED"});
  expect(await balance()).toBe(before);
  await inbox("CANCELLATION_REFUSED",agencyB,applicationId);
  const denied=await flush(both(ref("Annulation refusée",reference)));
  for(const m of denied)containsBoth(m,reference,"Le dossier a déjà été transmis.");
  const second=await requestApplicationCancellation({applicationId,actor,reason});
  await flush({});
  await decideApplicationCancellation({applicationId,requestId:second,actor:reviewer,reason,decision:"APPROVED",refundAmount:"10"});
  await inbox("CANCELLATION_APPROVED",agencyB,applicationId);
  expect(Number(await balance())-Number(before)).toBe(10);
  const messages=await flush({[agencyB[1]!]:ref("Dossier annulé",reference),
    [actor.email]:ref("Annulation et crédit",reference)});
  for(const m of messages){
    containsBoth(m,reference,"Dossier complet");
    if(m.to!==actor.email){
      expect(/rembours|DZD|portefeuille/i.test(m.text+m.html)).toBe(false);
      expect(m.url.endsWith("/portal/applications/"+applicationId)).toBe(true);
    }else{
      const ledger=new URL(m.url).searchParams.get("q");
      expect(ledger).toBeTruthy();
      containsBoth(m,"10","DZD",ledger!);
    }
  }
  const paired=await pool.query(`select count(*)::int n,count(distinct bundle_id)::int bundles,
    count(r.event_id)::int slots from visa_os_mail.outbox j left join visa_os_mail.portal_send_reservations r using(event_id)
    where kind in ('REFUND_CREDITED','CANCELLATION_APPROVED') and scope_id=$1 and state='accepted'`,[applicationId]);
  expect(paired.rows[0]).toEqual({n:3,bundles:2,slots:2});
  await flush({});
},30000);

it("10 + 16 · loss of financial rights before Gmail strips the credit, keeps one case notice per member",async()=>{
  const {applicationId,reference,actor}=await submitted("PX900105");
  await decideApplicationCancellation({applicationId,actor:await staff(),reason:"Synthetic cancellation",decision:"APPROVED",refundAmount:"3"});
  sandbox.hook=async()=>{await db.update(users).set({role:"AGENCY_USER"}).where(eq(users.id,actor.id));};
  sandbox.tasks.splice(0);
  try{
    const messages=await flush(both(ref("Dossier annulé",reference)));
    for(const m of messages){
      expect(/rembours|DZD|portefeuille/i.test(m.text+m.html)).toBe(false);
      expect(m.url.endsWith("/portal/applications/"+applicationId)).toBe(true);
    }
    expect((await pool.query(`select 1 from visa_os_mail.outbox where scope_id=$1 and kind='REFUND_CREDITED'
      and state='cancelled' and not reserved`,[applicationId])).rowCount).toBe(1);
  }finally{await db.update(users).set({role:"AGENCY_ADMIN"}).where(eq(users.id,actor.id));}
  await flush({});
});

it("10 · immediate staff cancellation without credit never generates a refund receipt",async()=>{
  const {applicationId,reference}=await submitted("PX900005");
  await decideApplicationCancellation({applicationId,actor:await staff(),reason:"Synthetic cancellation",decision:"APPROVED",refundAmount:"0"});
  await flush(both(ref("Dossier annulé",reference)));
});

async function ageRequirements(id:string,minutes:number,acceptanceAge=minutes){
  await pool.query(`update visa_os_mail.outbox set finished_at=now()-$2::int*interval '1 minute'
    where scope_id=$1 and kind='DOCUMENT_REQUESTED' and state in ('accepted','uncertain')`,[id,acceptanceAge]);
  await pool.query("update document_requests set created_at=now()-$2::int*interval '1 minute' where application_id=$1",[id,minutes]);
  await pool.query(`update documents set created_at=now()-($2::int+90)*interval '1 minute',
    reviewed_at=now()-($2::int+60)*interval '1 minute' where application_id=$1 and status='REJECTED'`,[id,minutes]);
  await pool.query(`update visa_os_mail.outbox set due_at=now()+(1440-$2::int)*interval '1 minute',
    available_at=now()+(1440-$2::int)*interval '1 minute' where scope_id=$1 and kind='MISSING_DOCUMENTS'`,[id,minutes]);
}
it("09 and 15 · rejection alone stays silent, explicit replacement, one grouped reminder at 24 h after a restart",async()=>{
  const {applicationId,reference,items,actor:client}=await submitted("PX900006");
  const actor=await staff();
  const item=items.find(x=>x.documentTypeCode==="PHOTO")!;
  const [doc]=await db.select({id:documents.id}).from(documents).where(eq(documents.checklistItemId,item.id));
  await reviewDocument({actor,documentId:doc!.id,status:"REJECTED",reviewNotes:"PRIVATE_MARKER",rejectionReason:"Image is blurry."});
  await flush({});
  const retired=await requestDocumentReplacement({applicationId,actor,checklistItemId:item.id,reason:"Please review."});
  const replace=await requestDocumentReplacement({applicationId,actor,checklistItemId:item.id,reason:"Copie floue. PRIVATE_MARKER"});
  const messages=await flush(both(ref("Pièce à remplacer",reference)));
  expect(messages.every(m=>!m.url.includes(retired.id)&&!m.text.includes("Please review."))).toBe(true);
  for(const m of messages){
    containsBoth(m,reference,"Japon","P. F.","La copie manque de netteté.","PDF, JPEG, PNG","2 Mo");
    expect(m.url.includes("/portal/applications/"+applicationId+"?tab=documents#request-")).toBe(true);
    expect((m.text+m.html).includes("Fixture")).toBe(false);
  }
  await expect(getDocumentForUser(doc!.id,await other())).rejects.toMatchObject({code:"NOT_FOUND"});
  const extra=await requestAdditionalDocument({applicationId,actor,documentTypeId:await documentTypeIdByCode("INSURANCE"),reason:"PRIVATE_MARKER"});
  const drop=await requestAdditionalDocument({applicationId,actor,documentTypeId:await documentTypeIdByCode("BANK_STATEMENT"),reason:"PRIVATE_MARKER"});
  await inbox("DOCUMENT_REQUESTED",agencyB,applicationId);
  await flush({});
  await ageRequirements(applicationId,1439);
  await flush({});
  await ageRequirements(applicationId,1440);
  await pool.query("update visa_os_mail.control set reminders=false");
  await flush({});
  await pool.query("update visa_os_mail.control set reminders=true");
  sandbox.tasks.push(async()=>{await runMailWorker(true);});
  sandbox.hook=async()=>{await pool.query("update document_requests set status='CANCELLED' where id=$1",[drop.id]);};
  const reminder=await flush(both(ref("2 pièces à fournir",reference)));
  const ignored=await pool.query(`select event_id from visa_os_mail.outbox
    where kind='MISSING_DOCUMENTS' and source_id=$1 and state='cancelled' and outcome='obsolete'`,[drop.id]);
  expect(ignored.rowCount).toBe(2);
  for(const m of reminder){
    expect(m.url.includes("/portal/applications/"+applicationId+"?tab=documents#request-")).toBe(true);
    expect(/photo/i.test(m.text)&&/assurance|insurance/i.test(m.text)).toBe(true);
  }
  const bundled=await pool.query(`select count(*)::int n,count(distinct bundle_id)::int bundles
    from visa_os_mail.outbox where kind='MISSING_DOCUMENTS' and source_id=any($1::uuid[]) and state='accepted'`,[[replace.id,extra.id]]);
  expect(bundled.rows[0]).toEqual({n:4,bundles:2});
  await ageRequirements(applicationId,3000);
  await flush({});
  await uploadDocument({applicationId,actor:client,checklistItemId:item.id,file:registrationPdf()});
  await flush({});
},30000);


it("09 · direct staff workspace replacement on an uploaded version not marked rejected, including a late upload",async()=>{
  const {applicationId,actor:client,reference,items}=await submitted("PX900206");
  const actor=await staff(),item=items.find(x=>x.documentTypeCode==="PHOTO")!;
  const [doc]=await db.select().from(documents).where(eq(documents.checklistItemId,item.id));
  expect(doc!.status).toBe("UPLOADED");
  const workspaceExpected={applicationId,checklistItemId:item.id,version:doc!.version,updatedAt:doc!.updatedAt.toISOString(),documentId:doc!.id};
  const input={applicationId,actor,checklistItemId:item.id,workspaceExpected,reason:"Copie floue. PRIVATE_MARKER"};
  const request=await requestDocumentReplacement(input);
  await expect(requestDocumentReplacement(input)).rejects.toMatchObject({code:"INVALID_STATE"});
  await inbox("DOCUMENT_REQUESTED",agencyB,applicationId);
  const notices=await flush(both(ref("Pièce à remplacer",reference)));
  for(const notice of notices){
    expect(notice.url.endsWith("?tab=documents#request-"+request.id)).toBe(true);
    containsBoth(notice,"La copie manque de netteté.","P. F.");
  }
  await flush({});
  await uploadDocument({applicationId,actor:client,checklistItemId:item.id,expectedRequestId:request.id,file:registrationPdf()});
  await ageRequirements(applicationId,1441);
  await flush({});
  await expect(requestDocumentReplacement(input)).rejects.toMatchObject({code:"INVALID_STATE"});
  const late=await requestDocumentReplacement({applicationId,actor,checklistItemId:item.id,reason:"Copie floue."});
  sandbox.tasks.splice(0); // one dispatcher for a deterministic last-read race
  sandbox.hook=async()=>{await uploadDocument({applicationId,actor:client,checklistItemId:item.id,expectedRequestId:late.id,file:registrationPdf()});};
  await flush({},1);
},30000);


it("09 · free wording stays in the portal, a precise replacement uses only public copy. 07 folds only its exact repetition",async()=>{
  const {applicationId,actor:client,items,reference}=await submitted("PX900207");
  const actor=await staff(),item=items.find(x=>x.documentTypeCode==="PHOTO")!;
  const reason="Merci de fournir la version conforme.\r\nPRIVATE_MARKER";
  const req=await requestDocumentReplacement({applicationId,actor,checklistItemId:item.id,reason});
  const notes=await flush(both(ref("Pièce à remplacer",reference)));
  for(const m of notes){
    containsBoth(m,"Voir la consigne",reference,"P. F.");
    expect(m.url.endsWith("#request-"+req.id)).toBe(true);
  }
  const post=async (body:string,writer=actor)=>{
    const fd=new FormData();
    fd.set("body",body);fd.set("attempt",randomUUID());fd.set("visibility","AGENCY");
    await postCaseMessage(writer,applicationId,fd);
  };
  await post(reason);
  // Browsers encode form line breaks as CRLF. A pasted repeat in the
  // portal composer may have LF. The instruction itself is unchanged.
  await post(reason.replaceAll("\r\n","\n"));
  await releaseThread(applicationId);
  await flush({});
  await post(reason+" Complément.");
  await post(reason,await owner());
  await releaseThread(applicationId);
  await flush(both("2 messages · "+reference));
  await pool.query("update documents set created_at=now()-interval '26 hours' where application_id=$1",[applicationId]);
  await ageRequirements(applicationId,1441);
  await flush(both(ref("Pièce à fournir",reference)));
  await flush({});
  await uploadDocument({applicationId,actor:client,checklistItemId:item.id,expectedRequestId:req.id,file:registrationPdf()});
  await post(reason);
  await releaseThread(applicationId);
  await flush(both("Message · "+reference));
},30000);

it("09 · an acceptance after the request or an absent document suppresses replacement mail",async()=>{
  const {applicationId,items}=await submitted("PX900208");
  const actor=await staff(),item=items.find(x=>x.documentTypeCode==="PHOTO")!;
  const [doc]=await db.select().from(documents).where(eq(documents.checklistItemId,item.id));
  await requestDocumentReplacement({applicationId,actor,checklistItemId:item.id,reason:"Copie floue."});
  await reviewDocument({actor,documentId:doc!.id,status:"ACCEPTED"});
  await flush({});
  const empty=await requestAdditionalDocument({applicationId,actor,documentTypeId:await documentTypeIdByCode("INSURANCE"),reason:"PRIVATE_MARKER"});
  await requestDocumentReplacement({applicationId,actor,checklistItemId:empty.checklistItemId!,reason:"Copie floue."});
  await flush({});
},30000);

it("09 delayed · do not send 15 just after its own replacement notice, including a repeated scheduler tick",async()=>{
  const {applicationId,items,reference}=await submitted("PX900106");
  const actor=await staff(),item=items.find(x=>x.documentTypeCode==="PHOTO")!;
  const [doc]=await db.select({id:documents.id}).from(documents).where(eq(documents.checklistItemId,item.id));
  await reviewDocument({actor,documentId:doc!.id,status:"REJECTED",rejectionReason:"Image is blurry."});
  await requestDocumentReplacement({applicationId,actor,checklistItemId:item.id,reason:"Copie floue."});
  await ageRequirements(applicationId,1500);
  await flush(both(ref("Pièce à remplacer",reference)));
  await ageRequirements(applicationId,2940,1439);
  await flush({});
  await ageRequirements(applicationId,2941,1440);
  await flush(both(ref("Pièce à fournir",reference)));
  await flush({});
},30000);

it("15 · excludes optional, uncommunicated, fulfilled and cancelled requests and rechecks during OAuth",async()=>{
  const {applicationId,actor:client}=await submitted("PX900007");
  const actor=await staff();
  const add=async(code:string)=>requestAdditionalDocument({applicationId,actor,documentTypeId:await documentTypeIdByCode(code),reason:"PRIVATE_MARKER"});
  const optional=await add("INSURANCE");
  const cancelled=await add("BANK_STATEMENT");
  const fulfilled=await add("HOTEL_RESERVATION");
  const missing=await add("FLIGHT_RESERVATION");
  await pool.query("update checklist_items set required=false where id=$1",[optional.checklistItemId]);
  await pool.query("update document_requests set status='CANCELLED' where id=$1",[cancelled.id]);
  await uploadDocument({applicationId,actor:client,checklistItemId:fulfilled.checklistItemId,file:registrationPdf()});
  await inbox("DOCUMENT_REQUEST_FULFILLED",team,applicationId);
  await expect(uploadDocument({applicationId,actor:client,checklistItemId:fulfilled.checklistItemId,file:registrationPdf()})).rejects.toMatchObject({code:"UPLOAD_NOT_ALLOWED"});
  await pool.query("delete from notifications where document_request_id=$1 and user_id<>$2",[missing.id,client.id]);
  await ageRequirements(applicationId,1440);
  sandbox.tasks.splice(0);
  sandbox.hook=async()=>{await uploadDocument({applicationId,actor:client,checklistItemId:missing.checklistItemId,file:registrationPdf()});};
  await flush({},1);
  await flush({});
},30000);

it("08 + 14 · one verified approval, inaccessible to the other tenant, rollback and repeated decision silent",async()=>{
  const {applicationId,actor:client,reference}=await submitted("PX900008");
  const actor=await staff();
  await progress(applicationId);
  const decide=()=>recordApplicationDecision({actor,applicationId,outcome:"APPROVED",file:registrationPdf(),note:"PRIVATE_MARKER"});
  await expect(recordApplicationDecision({actor,applicationId,outcome:"APPROVED"})).rejects.toMatchObject({code:"NO_FILE"});
  await abortCommit("notifications",decide);
  await flush({});
  const [app]=await db.select({at:applications.decisionAt}).from(applications).where(eq(applications.id,applicationId));
  expect(app!.at).toBeNull();
  const approved=await decide();
  await inbox("APPLICATION_DECISION",agencyB,applicationId);
  const emails=await flush(both(ref("Visa prêt",reference)));
  for(const m of emails){
    containsBoth(m,reference,"P. F.","Japan Business Visa");
    expect(m.url.endsWith("/portal/applications/"+applicationId+"#official-decision")).toBe(true);
    expect((m.text+m.html).includes(approved.documentId)).toBe(false);
  }
  expect((await getDocumentForUser(approved.documentId,client)).appAgencyId).toBe(client.agencyId);
  await expect(getDocumentForUser(approved.documentId,await other())).rejects.toMatchObject({code:"NOT_FOUND"});
  await expect(decide()).rejects.toMatchObject({code:"BAD_STATE"});
  await flush({});
},30000);

it("08 then 14 · unreadable bytes delay the availability notice until independent integrity checks succeed",async()=>{
  const {applicationId,reference}=await submitted("PX900009");
  await progress(applicationId);
  const approved=await recordApplicationDecision({actor:await staff(),applicationId,outcome:"APPROVED",file:registrationPdf()});
  expect((await decisionFiles.getDecisionDocuments(applicationId)).some(d=>d.id===approved.documentId)).toBe(true);
  // Simulate a temporarily empty verified inventory. Never alter an immutable blob.
  const inventory=vi.spyOn(decisionFiles,"getDecisionDocuments").mockResolvedValue([]);
  try{
    await flush(both(ref("Visa accordé",reference)));
    await pool.query("update visa_os_mail.outbox set available_at=now() where scope_id=$1 and kind='VISA_READY'",[applicationId]);
    await flush({});
  }finally{inventory.mockRestore();}
  await pool.query("update visa_os_mail.outbox set available_at=now() where scope_id=$1 and kind='VISA_READY'",[applicationId]);
  await flush(both(ref("Visa prêt",reference)));
  await flush({});
},30000);

it("08r · authoritative refusal closes requirements, no availability or reminder",async()=>{
  const {applicationId,reference}=await submitted("PX900010");
  const actor=await staff();
  await progress(applicationId);
  await requestAdditionalDocument({applicationId,actor,documentTypeId:await documentTypeIdByCode("BANK_STATEMENT"),reason:"PRIVATE_MARKER"});
  await recordApplicationDecision({actor,applicationId,outcome:"REJECTED",file:registrationPdf(),note:"PRIVATE_MARKER"});
  await ageRequirements(applicationId,1441);
  const messages=await flush(both(ref("Décision visa",reference)));
  for(const m of messages){
    containsBoth(m,reference,"Japon","P. F.");
    expect(!m.url.includes("official-decision")).toBe(true);
  }
  await flush({});
},30000);

it("06 / 18 · direct wizard path reads prior history with switches closed and does not backfill on re-enable",async()=>{
  const actor=await other(),agencyId=actor.agencyId!;
  await adjustWallet({agencyId,actor:await owner(),amount:500,reason:"PRIVATE_MARKER"});
  const [visa]=await db.select({id:visaTypes.id,country:visaTypes.countryId}).from(visaTypes).where(eq(visaTypes.code,"JP-BUS"));
  const docs=await Promise.all(["PASSPORT","PHOTO"].map(async code=>({documentTypeId:await documentTypeIdByCode(code),file:registrationPdf()})));
  const input={actor,visaTypeId:visa!.id,countryId:visa!.country,documents:docs,travellers:[{fullName:"Synthetic Holder",nationality:"DZ"}],
    priorityCode:"STANDARD",idempotencyKey:randomUUID(),agencyNotes:"PRIVATE_MARKER"};
  sandbox.env.VISA_OS_GMAIL_UPDATES="0";
  try{
    const historic=await submitVisaRequest({...input,idempotencyKey:randomUUID()});
    expect(historic.reused).toBe(false);
  }finally{sandbox.env.VISA_OS_GMAIL_UPDATES="1";}
  await flush({});
  const receipt=await submitVisaRequest(input);
  expect((await submitVisaRequest(input)).reused).toBe(true);
  const messages=await flush(pairs([actor.email,"a-user@test.example"],normal(receipt.reference)));
  for(const m of messages){
    expect(m.url.endsWith("/portal/applications/"+receipt.applicationId)).toBe(true);
    expect((m.text+m.html).includes("Synthetic Holder")).toBe(false);
  }
  expect((await pool.query("select 1 from visa_os_mail.first_submissions where agency_id=$1",[agencyId])).rowCount).toBe(0);
  await expect(getApplicationForUser(receipt.applicationId,await agency())).rejects.toMatchObject({code:"NOT_FOUND"});
},30000);

it("06 / 08 · in a legacy case with two applicants, no proof of a single holder means no promise about a whole group",async()=>{
  const {applicationId,actor,reference}=await submitted("PX900011");
  await db.insert(applicants).values({applicationId,firstName:"Second",lastName:"Traveller",nationality:"Japanese",passportNumber:"PX999900"});
  await progress(applicationId);
  const approval=await recordApplicationDecision({actor:await staff(),applicationId,outcome:"APPROVED",file:registrationPdf()});
  const messages=await flush(both(ref("Décision favorable",reference)));
  expect(messages.every(m=>!m.url.includes("#official-decision"))).toBe(true);
  expect((await getDocumentForUser(approval.documentId,actor)).appAgencyId).toBe(actor.agencyId);
  expect((await pool.query("select 1 from visa_os_mail.outbox where kind='VISA_READY' and scope_id=$1",[applicationId])).rowCount).toBe(0);
},30000);
it("06 · an open demand at dispatch directs the recipient straight to the right upload",async()=>{
  const d=await draft("PX905100",await agency());
  await submitApplication(d);
  const need=await requestAdditionalDocument({actor:await staff(),applicationId:d.applicationId,
    documentTypeId:await documentTypeIdByCode("INSURANCE"),reason:"PRIVATE_MARKER"});
  const receipts=await flush(both(ref("Dépôt à compléter",d.reference)));
  for(const m of receipts){
    expect(m.url.endsWith("/portal/applications/"+d.applicationId+"?tab=documents#request-"+need.id)).toBe(true);
    containsBoth(m,"Déposer les pièces");
  }
  await uploadDocument({applicationId:d.applicationId,actor:d.actor,checklistItemId:need.checklistItemId!,expectedRequestId:need.id,file:registrationPdf()});
  await flush({});
},30000);

it("14 · only verified files across individually submitted, same-agency applications count toward group readiness",async()=>{
  const actor=await agency(),group=randomUUID(),agent=await staff();
  const roster=await Promise.all(["PX905101","PX905102","PX905103"].map(n=>draft(n,actor)));
  const [a,b,c]=roster as [typeof roster[number],typeof roster[number],typeof roster[number]];
  // The optional group tables are absent in the embedded test migrations.
  // Use the production fields and uniqueness constraints in this fixture only.
  const dbCheck=(await pool.query("select current_database() as db,inet_server_addr()::text as ip")).rows[0];
  expect(dbCheck.db).toBe("essafaria_test");
  expect(["127.0.0.1/32","::1/128","127.0.0.1","::1"]).toContain(dbCheck.ip);
  const groups=qualifiedTable("visa_request_groups"),members=qualifiedTable("visa_request_group_members");
  await pool.query(`create table ${groups} (
      id uuid,agency_id uuid,member_count integer,primary key(agency_id,id));
      create table ${members} (
        group_id uuid,agency_id uuid,application_id uuid unique,position integer,primary key(agency_id,group_id,position))`);
  const flag=vi.spyOn(groupPolicy,"groupEnabled").mockReturnValue(true);
  try{
    await pool.query(`insert into ${groups} values ($1,$2,3)`,[group,actor.agencyId]);
    for(const [i,d] of roster.entries()){
      await submitApplication(d);
      await pool.query(`insert into ${members} values ($1,$2,$3,$4)`,[group,actor.agencyId,d.applicationId,i+1]);
    }
    const receipts=await flush(roster.flatMap(d=>both(normal(d.reference))));
    for(const [i,d] of roster.entries()){
      const messages=receipts.filter(m=>m.subject===normal(d.reference));
      expect(messages.length).toBe(2);
      for(const m of messages)containsBoth(m,"Dossier "+(i+1)+" sur 3");
      await progress(d.applicationId);
    }
    const approval=(d:typeof a)=>recordApplicationDecision({actor:agent,applicationId:d.applicationId,outcome:"APPROVED",file:registrationPdf()});
    await approval(a);
    const ready=(d:typeof a)=>both(ref("Visa prêt",d.reference));
    const one=await flush(ready(a));
    for(const m of one)containsBoth(m,"1 visa disponible sur 3");
    await approval(b);
    for(const m of await flush(ready(b))){
      containsBoth(m,"2 visas disponibles sur 3");
      expect(m.url.endsWith("/"+b.applicationId+"#official-decision")).toBe(true);
      expect((m.text+m.html).includes(a.reference)).toBe(false);
    }
    await pool.query(`update ${members} set agency_id=$1 where application_id=$2`,[(await other()).agencyId,a.applicationId]);
    await approval(c);
    for(const m of await flush(ready(c)))expect((m.text+m.html).includes("sur 3")).toBe(false);
    await flush({});
  }finally{
    flag.mockRestore();
    await pool.query(`drop table ${members},${groups}`);
  }
},60000);
it("09 · the standard form cannot supersede a concurrent request or duplicate the email even after the first dispatch",async()=>{
  const {applicationId,items,reference,actor:client}=await submitted("PX905201");
  const item=items.find(x=>x.documentTypeCode==="PHOTO")!,actor=await staff();
  const input={applicationId,checklistItemId:item.id,actor,reason:"La copie est trop sombre.",requireUnrequested:true};
  const attempts=await Promise.allSettled([requestDocumentReplacement(input),requestDocumentReplacement(input)]);
  expect(attempts.filter(r=>r.status==="fulfilled")).toHaveLength(1);
  const [req]=attempts.flatMap(r=>r.status==="fulfilled"?[r.value]:[]);
  for(const m of await flush(both(ref("Pièce à remplacer",reference))))containsBoth(m,"La copie est trop sombre.","copie bien éclairée");
  await expect(requestDocumentReplacement(input)).rejects.toMatchObject({code:"INVALID_STATE"});
  await flush({});
  await uploadDocument({applicationId,actor:client,checklistItemId:item.id,expectedRequestId:req!.id,file:registrationPdf()});
  await flush({});
},30000);
it("Operations · one count per grouped envelope, covered instructions, completed documents and no duplicates",async()=>{
  const report=await readMailActivity(await owner());
  expect(report?.sample===false&&report.accepted>0&&report.covered>=2&&report.grouped>0).toBe(true);
  expect(report?.duplicates).toBe(0);
  expect(typeof report?.docs).toBe("number"); // the standard-form upload above is within the last 24 h
  expect(/@|PRIVATE_MARKER|address_tag|sealed_link|reset-access/.test(JSON.stringify(report))).toBe(false);
});

it("07 · two independent replacements with identical wording cannot silence the conversation based on one delivered email",async()=>{
  const {applicationId,items,reference,actor:client}=await submitted("PX905202");
  const actor=await staff(),reason="Copie floue.";
  const requests=[];
  for(const code of ["PHOTO","PASSPORT"]){
    const item=items.find(x=>x.documentTypeCode===code)!;
    const req=await requestDocumentReplacement({applicationId,actor,reason,checklistItemId:item.id});
    requests.push(req);
    if(code==="PHOTO")await flush(both(ref("Pièce à remplacer",reference)));
  }
  // Reproduce the period when the second notification is not accepted yet.
  await pool.query(`update visa_os_mail.outbox set available_at=statement_timestamp()+interval '1 hour'
    where kind='DOCUMENT_REQUESTED' and source_id=$1 and state='ready'`,[requests[1]!.id]);
  const fd=new FormData();fd.set("body",reason);fd.set("visibility","AGENCY");fd.set("attempt",randomUUID());
  await postCaseMessage(actor,applicationId,fd);
  await releaseThread(applicationId);
  await flush(both("Message · "+reference));
  for(const req of requests)await uploadDocument({applicationId,actor:client,
    checklistItemId:req.checklistItemId!,expectedRequestId:req.id,file:registrationPdf()});
  await ageRequirements(applicationId,1441);await flush({});
},30000);
