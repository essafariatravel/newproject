import {sandbox,flush,accessToken,containsBoth,drain,decode} from "./helpers/mail";
import {expect,it,vi} from "vitest";
import { and, eq } from "drizzle-orm";
import { nextIp, registrationData, userByEmail } from "./helpers/fixtures";
import {randomUUID} from "node:crypto";
import {createAccount,changeAccountPassword} from "@/lib/account-security";
import {runMailWorker} from "@/lib/visa-os-gmail/worker";
import {canSendActivation} from "@/lib/visa-os-gmail/portal-gmail";
import { db, pool } from "@/lib/db";
import { accountAccessTokens, accountRecoveryRequests, agencies, users } from "@/db/schema";
import { activateAccount, approveRegistration, submitAgencyRegistration } from "@/lib/registrations";
import {
  issueAccessToken, recoveryDay, RECOVERY_ACKNOWLEDGEMENT, RECOVERY_LIMIT_REACHED,
  requestAccountRecovery, resetAccountFromToken, resolveAccessToken,
} from "@/lib/account-recovery";

it("delivers registration, activation and recovery through actual committed events, templates and single-use MIME links", async () => {
  const initial = await pool.query("select count(*)::int as n from visa_os_mail.portal_send_reservations");
  const actor = await userByEmail("superadmin@test.example");
  const data = registrationData({ locale: "fr", legalName: "Horizon Voyages" });
  const submit = () => submitAgencyRegistration({ data, files: [], ipAddress: nextIp() });
  const {id,reference}=await submit();
  const [receipt]=await flush({[data.email]:"Demande d’inscription reçue — "+reference});
  expect(receipt!.count).toBe(6);
  containsBoth(receipt!,reference,data.legalName,data.city!,data.contactFirstName);
  expect((receipt!.text+receipt!.html).includes(data.phone)).toBe(false);
  await expect(submit()).rejects.toMatchObject({ code: "DUPLICATE" });
  await flush({});

  const approval = await approveRegistration({ registrationId: id, actor });
  const [activation] = await flush({ [data.email]: "Bienvenue sur ESSAFARIA VISA OS" });
  expect((await approveRegistration({ registrationId: id, actor })).alreadyApproved).toBe(true);
  await flush({});
  const token = accessToken(activation!.text, "activate");
  const account = await activateAccount(token, "Preview-Only-Account-472!");
  expect(account.id).toBe(approval.adminUserId);
  await flush({ [data.email]: "Votre espace agence est actif" });
  await expect(activateAccount(token, "Preview-Only-Account-492!")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
  await flush({});

  let reset = "";
  for (const email of [data.email, ` ${data.email.toUpperCase()} `, data.email]) {
    const start = Date.now();
    expect(await requestAccountRecovery(email, nextIp())).toBe(RECOVERY_ACKNOWLEDGEMENT);
    const [recovery] = await flush({ [data.email]: "Retrouvez l’accès à votre espace" });
    // Never print a reset link or raw MIME when an assertion fails.
    expect(/3\s+demandes|limite (?:quotidienne|par compte)|2\s*heures/i.test(recovery!.text + recovery!.html)).toBe(false);
    if (reset) expect(await resolveAccessToken(reset)).toBeNull();
    reset = accessToken(recovery!.text, "reset-access");
    const expiry = (await resolveAccessToken(reset))?.expiresAt.getTime();
    expect(expiry).toBeGreaterThanOrEqual(start + 24 * 3_600_000);
    expect(expiry).toBeLessThanOrEqual(Date.now() + 24 * 3_600_000);
  }
  const pending = await db.select().from(accountRecoveryRequests).where(
    and(eq(accountRecoveryRequests.userId, account.id), eq(accountRecoveryRequests.status, "PENDING")));
  expect(pending).toHaveLength(0);
  expect(await requestAccountRecovery(data.email, nextIp())).toBe(RECOVERY_LIMIT_REACHED);
  expect(sandbox.tasks.length).toBe(0);
  await flush({});
  // The fourth, refused request must leave the most recent link usable.
  expect(await resolveAccessToken(reset)).not.toBeNull();
  await resetAccountFromToken(reset, "Preview-Only-Reset-863!");
  await flush({ [data.email]: "Votre mot de passe a été modifié" });
  expect(await resolveAccessToken(reset)).toBeNull();
  await expect(resetAccountFromToken(reset, "Preview-Only-Reset-864!")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
  await flush({});
  expect(sandbox.tasks.length).toBe(0);
  const { rows } = await pool.query("select count(*)::int as n from visa_os_mail.portal_send_reservations");
  expect(rows[0]?.n - initial.rows[0]?.n).toBe(7);
}, 30_000);

it("accepts only three concurrent recovery requests and skips superseded links before dispatch", async () => {
  const user = await userByEmail("a-admin@test.example");
  const results = await Promise.all(Array.from({ length: 6 }, (_, i) =>
    requestAccountRecovery(i % 2 ? user.email : user.email.toUpperCase(), nextIp())));
  expect(results.filter(r => r === RECOVERY_ACKNOWLEDGEMENT)).toHaveLength(3);
  expect(results.filter(r => r === RECOVERY_LIMIT_REACHED)).toHaveLength(3);
  // All six requests have completed before the queued Gmail callbacks run.
  // Only the most recent token should still match the account.
  const [message] = await flush({ [user.email]: "Retrouvez l’accès à votre espace" });
  const current = await resolveAccessToken(accessToken(message!.text, "reset-access"));
  expect(current?.email).toBe(user.email);
});

it("does not mail a recovery link to a missing, pending, or suspended agency identity", async () => {
  const user = await userByEmail("b-admin@test.example");
  const silent = async (email: string) => {
    expect(await requestAccountRecovery(email, nextIp())).toBe(RECOVERY_ACKNOWLEDGEMENT);
    await flush({});
  };
  const byUser = eq(users.id, user.id);
  const byAgency = eq(agencies.id, user.agencyId!);
  try {
    await silent("unknown-recipient@test.example");
    await db.update(users).set({ activationPending: true }).where(byUser);
    await silent(user.email);
    await db.update(users).set({ activationPending: false, status: "SUSPENDED" }).where(byUser);
    await silent(user.email);
    await db.update(users).set({ status: "ACTIVE" }).where(byUser);
    await db.update(agencies).set({ status: "SUSPENDED" }).where(byAgency);
    await silent(user.email);
    const created = await db.select({ id: accountAccessTokens.id }).from(accountAccessTokens)
      .where(eq(accountAccessTokens.userId, user.id));
    expect(created).toHaveLength(0);
  } finally {
    await db.update(agencies).set({ status: "ACTIVE" }).where(byAgency);
    await db.update(users).set({ activationPending: false, status: "ACTIVE" }).where(byUser);
  }
});

it("retains owner review and a two-hour manual link for staff", async () => {
  const owner = await userByEmail("superadmin@test.example");
  const staff = await userByEmail("agent@test.example");
  expect(await requestAccountRecovery(staff.email, nextIp())).toBe(RECOVERY_ACKNOWLEDGEMENT);
  await flush({});
  const [pending] = await db.select().from(accountRecoveryRequests).where(eq(accountRecoveryRequests.userId, staff.id));
  expect(pending?.status).toBe("PENDING");
  const start = Date.now();
  const issued = await issueAccessToken(owner, staff.id, "PASSWORD_RESET", pending!.id);
  expect(issued.expiresAt.getTime()).toBeGreaterThanOrEqual(start + 2 * 3_600_000);
  expect(issued.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 2 * 3_600_000);
  await flush({});
});

const owner=()=>userByEmail("superadmin@test.example");
const welcome="Bienvenue sur ESSAFARIA VISA OS";
const resetSubject="Retrouvez l’accès à votre espace";
const freshEmail=()=>randomUUID()+"@example.invalid";
async function manual(){
  const email=freshEmail();
  const [agency]=await db.insert(agencies).values({email,legalName:"Atlas Voyages"}).returning();
  const created=await createAccount(await owner(),{agencyId:agency!.id,name:"Inès Benali",role:"AGENCY_ADMIN",
    email,password:"Preview-Only-Account-472!"});
  return {created,email};
}

it("02m → 04 → 05 · manual invitation, 24 h server lifetime, one activation and profile change only after success",async()=>{
  const start=Date.now();
  const {created,email}=await manual();
  expect(created.activationPending).toBe(true);
  const [message]=await flush({[email]:welcome});
  expect(message!.count).toBe(3);
  containsBoth(message!,"Inès","Atlas Voyages","Activer mon compte");
  const token=accessToken(message!.text,"reset-access");
  const result=await resolveAccessToken(token);
  expect(result?.expiresAt.getTime()).toBeGreaterThanOrEqual(start+86400000);
  expect(result!.expiresAt.getTime()).toBeLessThanOrEqual(Date.now()+86400000);
  expect(Boolean(await resolveAccessToken(token))).toBe(true);
  const stored=await pool.query("select purpose from account_access_tokens where user_id=$1 and used_at is null",[created.id]);
  expect(stored.rows[0].purpose).toBe("ACTIVATION");
  const current="Preview-Only-Revise-762!";
  await resetAccountFromToken(token,current);
  await flush({[email]:"Votre espace agence est actif"});
  expect(await resolveAccessToken(token)).toBeNull();
  const actor=await userByEmail(email);
  await expect(changeAccountPassword(actor,"Preview-Only-Incorrect-123!","Preview-Only-Safe-377!")).rejects.toThrow();
  await flush({});
  await changeAccountPassword(actor,current,"Preview-Only-Safe-377!");
  const [changed]=await flush({[email]:"Votre mot de passe a été modifié"});
  expect(changed!.url).toBe("");
  expect(changed!.text.includes(email)||!changed!.text.includes("•••@")).toBe(false);
},30000);

it("03 · 23 h 59 / 24 h UTC instant, GET checks never consume, midnight in Algiers resets every address bucket",async()=>{
  const user=await userByEmail("a-user@test.example");
  await requestAccountRecovery(user.email,nextIp());
  const [msg]=await flush({[user.email]:resetSubject});
  const token=accessToken(msg!.text,"reset-access");
  const expiry=(await resolveAccessToken(token))!.expiresAt.getTime();
  vi.useFakeTimers({toFake:["Date"]});
  try{
    vi.setSystemTime(expiry-60_000);
    expect(Boolean(await resolveAccessToken(token))).toBe(true);
    expect(Boolean(await resolveAccessToken(token))).toBe(true);
    vi.setSystemTime(expiry);
    expect(await resolveAccessToken(token)).toBeNull();
    await expect(resetAccountFromToken(token,"Preview-Only-Expired-592!")).rejects.toMatchObject({code:"INVALID_TOKEN"});
    const address=freshEmail();
    vi.setSystemTime(new Date("2026-12-28T22:59:59Z"));
    expect(recoveryDay(new Date())).toBe("2026-12-28");
    for(let i=0;i<3;i++)expect(await requestAccountRecovery(address,nextIp())).toBe(RECOVERY_ACKNOWLEDGEMENT);
    expect(await requestAccountRecovery(" "+address.toUpperCase()+" ",nextIp())).toBe(RECOVERY_LIMIT_REACHED);
    vi.setSystemTime(new Date("2026-12-28T23:00:00Z"));
    expect(recoveryDay(new Date())).toBe("2026-12-29");
    expect(await requestAccountRecovery(address,nextIp())).toBe(RECOVERY_ACKNOWLEDGEMENT);
  }finally{vi.useRealTimers();}
  await flush({});
});

async function advanceInvite(user:string,manual:boolean,minutes=1440){
  const table=manual?"account_access_tokens":"account_activation_tokens";
  await pool.query(`update public.${table} set created_at=now()-$2::int*interval '1 minute',
     expires_at=now()+($3::int-$2::int)*interval '1 minute' where user_id=$1 and used_at is null`,[user,minutes,manual?1440:4320]);
  await pool.query(`update visa_os_mail.outbox set due_at=now()+(1440-$2::int)*interval '1 minute',
     available_at=now()+(1440-$2::int)*interval '1 minute' where kind='ACTIVATION_REMINDER' and recipient_id=$1`,[user,minutes]);
}
async function approved(){
  const actor=await owner();
  const data=registrationData({locale:"fr",legalName:"Soleil Voyages "+String(Math.floor(Math.random()*1000000))});
  const {id,reference}=await submitAgencyRegistration({data,files:[],ipAddress:nextIp()});
  await flush({[data.email]:"Demande d’inscription reçue — "+reference});
  const start=Date.now();
  const approval=await approveRegistration({registrationId:id,actor});
  const [msg]=await flush({[data.email]:welcome});
  const token=accessToken(msg!.text,"activate");
  const r=await pool.query("select expires_at from account_activation_tokens where user_id=$1 and used_at is null",[approval.adminUserId]);
  expect(r.rowCount).toBe(1);
  expect(r.rows[0].expires_at.getTime()).toBeGreaterThanOrEqual(start+72*3600000);
  expect(r.rows[0].expires_at.getTime()).toBeLessThanOrEqual(Date.now()+72*3600000);
  return {id,email:data.email,user:approval.adminUserId,token};
}

it("17 · original 72 h invitation only at +24 h, unique after scheduler restart, no plaintext stored",async()=>{
  const {user,email,token}=await approved();
  const saved=await pool.query("select sealed_link from visa_os_mail.outbox where recipient_id=$1 and kind='ACTIVATION_REMINDER'",[user]);
  expect(saved.rows.length===1&&saved.rows[0].sealed_link?.startsWith("v1.")&&!saved.rows[0].sealed_link.includes(token)).toBe(true);
  await advanceInvite(user,false,1439);
  await flush({});
  await advanceInvite(user,false);
  const [reminder]=await flush({[email]:"Activez votre espace agence"});
  expect(accessToken(reminder!.text,"activate")===token).toBe(true);
  expect((await pool.query("select 1 from visa_os_mail.outbox where recipient_id=$1 and sealed_link is not null",[user])).rowCount).toBe(0);
  await flush({});
  await activateAccount(token,"Preview-Only-Active-543!");
  await flush({[email]:"Votre espace agence est actif"});
},30000);

it("17m · use only the request action on expiry, suppress after revocation, suspension or replacement",async()=>{
  const {created,email}=await manual();
  await flush({[email]:welcome});
  await advanceInvite(created.id,true,1439);
  await flush({});
  await advanceInvite(created.id,true);
  const [reminder]=await flush({[email]:"Demandez un nouveau lien"});
  expect(reminder!.url==="mailto:visa@essafariavoyages.com"&&!reminder!.text.includes("reset-access")).toBe(true);
  await flush({});
  for(const change of ["revoke","suspend","replace"]){
    const x=await manual();
    await flush({[x.email]:welcome});
    await advanceInvite(x.created.id,true);
    if(change==="revoke")await pool.query("delete from account_access_tokens where user_id=$1",[x.created.id]);
    if(change==="suspend")await pool.query("update users set status='SUSPENDED' where id=$1",[x.created.id]);
    if(change==="replace")await issueAccessToken(await owner(),x.created.id,"ACTIVATION");
    await flush(change==="replace"?{[x.email]:welcome}:{});
  }
},30000);

it("switches · fallback without transport, independent hold and credential/address revalidation",async()=>{
  sandbox.env.VISA_OS_GMAIL_REGISTRATIONS="0";
  expect(canSendActivation()).toBe(false);
  expect(canSendActivation("ACTIVATION")).toBe(true);
  sandbox.env.VISA_OS_GMAIL_ACCESS="0";
  expect(canSendActivation("ACTIVATION")).toBe(false);
  const off=await manual();
  expect(off.created.activationPending).toBe(false);
  await requestAccountRecovery(off.email,nextIp());
  expect((await pool.query("select 1 from account_recovery_requests where user_id=$1 and status='PENDING'",[off.created.id])).rowCount).toBe(1);
  sandbox.env.VISA_OS_GMAIL_REGISTRATIONS="1";
  sandbox.env.VISA_OS_GMAIL_ACCESS="1";
  await pool.query("update visa_os_mail.control set hold=true");
  const held=await manual();
  expect(held.created.activationPending).toBe(false);
  await pool.query("update visa_os_mail.control set hold=false");
  await flush({});
  const changed=await manual();
  await pool.query("update users set email=$2 where id=$1",[changed.created.id,freshEmail()]);
  await flush({});
  const rotated=await manual();
  await pool.query("update users set credential_version=credential_version+1 where id=$1",[rotated.created.id]);
  await flush({});
},30000);

it("03 · OAuth interrupted, manual fallback and same reservation on restart, no duplicate after acceptance",async()=>{
  const who=await userByEmail("b-user@test.example");
  await requestAccountRecovery(who.email,nextIp());
  const jobs=async()=> (await pool.query(`select j.state,j.outcome,j.reserved,j.event_id,q.status,
    (select count(*)::int from visa_os_mail.portal_send_reservations r where r.event_id=j.event_id) slots
    from visa_os_mail.outbox j join account_recovery_requests q on q.id=j.scope_id where j.recipient_id=$1 and j.kind='PASSWORD_RESET'`,[who.id])).rows[0];
  sandbox.mode="oauth";
  await drain();
  const first=await jobs();
  expect(first).toMatchObject({state:"ready",reserved:true,status:"PENDING",outcome:"auth_failed",slots:1});
  expect(sandbox.raw.length).toBe(0);
  sandbox.mode="ok";sandbox.oauth=0;
  await pool.query("update visa_os_mail.outbox set available_at=now() where event_id=$1",[first.event_id]);
  await flush({[who.email]:resetSubject});
  expect(await jobs()).toMatchObject({state:"accepted",status:"LINK_ISSUED",slots:1,event_id:first.event_id});
  await flush({});
});

it("certain refusal, 429 and lost reply are distinct, ambiguous messages are never automatically retried",async()=>{
  for(const [mode,state] of [["refused","failed"],["limited","ready"],["lost","uncertain"]] as const){
    const {email,created}=await manual();
    sandbox.mode=mode;
    await drain();
    expect(sandbox.raw.length).toBe(1);
    expect(decode(sandbox.raw.splice(0)[0]!).to===email).toBe(true);
    sandbox.mode="ok";sandbox.oauth=0;
    const status=await pool.query("select state from visa_os_mail.outbox where recipient_id=$1 and kind='ACTIVATION'",[created.id]);
    expect(status.rows[0].state).toBe(state);
    await pool.query("update visa_os_mail.outbox set available_at=now() where recipient_id=$1 and kind='ACTIVATION'",[created.id]);
    await flush(state==="ready"?{[email]:welcome}:{});
    expect((await runMailWorker(true)).claimed).toBe(0);
  }
},30000);

it("fencing · an abandoned pre-submit lease is recovered, an expired submit lease is isolated, holds never drain",async()=>{
  const first=await manual();
  sandbox.tasks.splice(0);
  await pool.query(`update visa_os_mail.outbox set state='leased',lease_id=gen_random_uuid(),lease_until=now()-interval '1 second',
      bundle_id=event_id where recipient_id=$1 and kind='ACTIVATION'`,[first.created.id]);
  await pool.query("update visa_os_mail.control set hold=true");
  await flush({});
  await pool.query("update visa_os_mail.control set hold=false");
  await flush({[first.email]:welcome});
  const second=await manual();
  sandbox.tasks.splice(0);
  await pool.query(`update visa_os_mail.outbox set state='submitting',lease_id=gen_random_uuid(),lease_until=now()-interval '1 second',
    bundle_id=event_id where recipient_id=$1 and kind='ACTIVATION'`,[second.created.id]);
  await flush({});
  await flush({});
  const quarantined=await pool.query(`select state,outcome,sealed_link is null erased from visa_os_mail.outbox
    where kind='ACTIVATION' and recipient_id=$1`,[second.created.id]);
  expect(quarantined.rows).toEqual([{state:"uncertain",outcome:"lost_reply",erased:true}]);
  await advanceInvite(second.created.id,true);
  await flush({});
},30000);

it("03 · a post-OAuth suspension stops the submit call, interrupted requests have a manual review path",async()=>{
  const user=await userByEmail("a-user@test.example");
  await requestAccountRecovery(user.email,nextIp());
  sandbox.tasks.splice(0);
  sandbox.hook=async()=>{await pool.query("update users set status='SUSPENDED' where id=$1",[user.id]);};
  try{await flush({},1);}
  finally{await pool.query("update users set status='ACTIVE' where id=$1",[user.id]);}
  await requestAccountRecovery(user.email,nextIp());
  sandbox.mode="lost";
  await drain();
  expect(sandbox.raw.length).toBe(1);
  sandbox.mode="ok";sandbox.raw.splice(0);sandbox.oauth=0;
  await flush({});
  expect((await pool.query(`select 1 from account_recovery_requests q join visa_os_mail.outbox j on j.scope_id=q.id
    where q.status='PENDING' and j.state='uncertain' and j.sealed_link is null and q.user_id=$1`,[user.id])).rowCount).toBe(1);
});

it("03 · database errors in the private subsystem keep manual review, the old working link and the anonymous reply",async()=>{
  const {created:u}=await manual();
  const [invite]=await flush({[u.email]:welcome});
  await resetAccountFromToken(accessToken(invite!.text,"reset-access"),"Preview-Only-Activate-572!");
  await flush({[u.email]:"Votre espace agence est actif"});
  await requestAccountRecovery(u.email,nextIp());
  const [prior]=await flush({[u.email]:resetSubject});
  const token=accessToken(prior!.text,"reset-access");
  const check=async()=>{
    expect(Boolean(await resolveAccessToken(token))).toBe(true);
    expect((await pool.query("select 1 from account_recovery_requests where user_id=$1 and status='PENDING'",[u.id])).rowCount).toBe(1);
    expect((await pool.query("select 1 from account_access_tokens where user_id=$1 and used_at is null",[u.id])).rowCount).toBe(1);
    await flush({});
  };
  for(const relation of ["outbox","control"] as const){
    // The suite asserts an ephemeral loopback cluster before any SQL is allowed.
    await pool.query(`alter table visa_os_mail.${relation} rename to mail_test_unavailable`);
    try{expect(await requestAccountRecovery(u.email,nextIp())).toBe(RECOVERY_ACKNOWLEDGEMENT);}
    finally{await pool.query(`alter table visa_os_mail.mail_test_unavailable rename to ${relation}`);}
    await check();
  }
  expect(await requestAccountRecovery(u.email,nextIp())).toBe(RECOVERY_LIMIT_REACHED);
  await check();
});
