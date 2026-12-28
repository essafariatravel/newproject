// Run only via gmail-portal-integration.mjs. SQL fixtures below are minimal projections
// of the tables the dispatchers read, inside a newly initialized private cluster.
import assert from "node:assert/strict";
import {randomBytes, randomUUID} from "node:crypto";
import type {Pool} from "pg";
import {hashToken} from "@/lib/crypto";
import {notifyUsers} from "@/lib/notifications";
import {readMail} from "@/lib/visa-os-gmail/preview/read-mail.mjs";
import {queueGmailAccess, queueGmailUpdates, queueRegistrationNotice, queueRegistrationFollowup,
  queueAccountNotice, queueStaffNotice, queuePriceChange} from "@/lib/visa-os-gmail/portal-gmail";

type Harness = {pool: Pool; socket: string; tasks: Array<() => Promise<void>>; stage: (label: string) => void};
type Notice = Parameters<typeof notifyUsers>[1];
type Delivery = {to: string; text: string; subject: string};

const agency = randomUUID(), other = randomUUID(), admin = randomUUID(), member = randomUUID();
const staff = randomUUID(), foreign = randomUUID(), application = randomUUID(), second = randomUUID();
const recovery=randomUUID(), adjustment=randomUUID();
const request = randomUUID(), registration = randomUUID(), pending = randomUUID(), topup = randomUUID();
const addr = "admin@example.invalid", secondAddr = "member@example.invalid";
const staffAddr = "staff@example.invalid", pendingAddr = "new@example.invalid";
const appLink = "/portal/applications/" + application, adminLink = "/admin/applications/" + application;
const testMarker = "DO_NOT_DELIVER_THIS_DATA";
const titleBody = {title:testMarker,body:testMarker};
const base = {...titleBody,agencyId:agency, applicationId:application, link:appLink};
const decision = {...base,type:"APPLICATION_DECISION"} as const;
const piece = {...base,type:"DOCUMENT_REQUESTED",documentRequestId:request,
  link:appLink+"?tab=documents#request-"+request} as const;

async function install(pool: Pool, socket: string) {
  // Do not accept a caller-supplied DSN or attempt to fall back to a hosted database.
  const {rows:[server]} = await pool.query(`SELECT inet_server_addr() IS NULL AND inet_client_addr() IS NULL AS local,
    current_setting('listen_addresses') AS bind, current_setting('data_directory') AS dir`);
  assert.ok(server.local && server.bind === "" && server.dir === socket+"/data");
  await pool.query(`
    CREATE SCHEMA visa_os;
    CREATE TABLE visa_os.agencies(id uuid PRIMARY KEY,status text NOT NULL DEFAULT 'ACTIVE');
    CREATE TABLE visa_os.users(id uuid PRIMARY KEY, agency_id uuid REFERENCES visa_os.agencies,
      role text NOT NULL,email text UNIQUE NOT NULL,status text NOT NULL DEFAULT 'ACTIVE',
      credential_version int NOT NULL DEFAULT 1,activation_pending boolean NOT NULL DEFAULT false,
      CHECK ((role IN ('AGENCY_USER','AGENCY_ADMIN')) = (agency_id IS NOT NULL)));
    CREATE TABLE visa_os.agency_registrations(id uuid PRIMARY KEY, agency_id uuid REFERENCES visa_os.agencies,
      admin_user_id uuid REFERENCES visa_os.users, status text NOT NULL, email text NOT NULL,contact_email text NOT NULL,
      locale text NOT NULL, created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now(),decided_at timestamptz);
    CREATE TABLE visa_os.agency_registration_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      registration_id uuid NOT NULL REFERENCES visa_os.agency_registrations,status text NOT NULL DEFAULT 'OPEN',
      created_at timestamptz DEFAULT now());
    CREATE TABLE visa_os.agency_registration_followup_tokens(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      registration_id uuid NOT NULL REFERENCES visa_os.agency_registrations,token_hash text UNIQUE NOT NULL,
      used_at timestamptz,revoked_at timestamptz,expires_at timestamptz NOT NULL,created_at timestamptz DEFAULT now());
    CREATE TABLE visa_os.applications(id uuid PRIMARY KEY,agency_id uuid NOT NULL REFERENCES visa_os.agencies,
      assigned_to uuid REFERENCES visa_os.users,submitted_at timestamptz,completed_at timestamptz,decision_at timestamptz);
    CREATE TABLE visa_os.account_recovery_requests(id uuid PRIMARY KEY, user_id uuid REFERENCES visa_os.users,
      identifier text NOT NULL, status text NOT NULL DEFAULT 'PENDING',created_at timestamptz DEFAULT now());
    CREATE TABLE visa_os.application_price_adjustments(id uuid PRIMARY KEY,
      application_id uuid NOT NULL REFERENCES visa_os.applications,type text NOT NULL DEFAULT 'DISCOUNT',created_at timestamptz DEFAULT now());
    CREATE TABLE visa_os.document_requests(id uuid PRIMARY KEY,application_id uuid NOT NULL REFERENCES visa_os.applications,
      status text NOT NULL);
    CREATE TABLE visa_os.wallet_topup_requests(id uuid PRIMARY KEY, agency_id uuid NOT NULL REFERENCES visa_os.agencies,
      status text NOT NULL);
    CREATE TABLE visa_os.notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES visa_os.users,
      agency_id uuid REFERENCES visa_os.agencies,application_id uuid REFERENCES visa_os.applications,type text NOT NULL,
      title text NOT NULL,body text NOT NULL,link text,document_request_id uuid REFERENCES visa_os.document_requests,
      topup_request_id uuid,read_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE visa_os.account_access_tokens(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES visa_os.users,
      token_hash text UNIQUE NOT NULL,purpose text NOT NULL,credential_version int NOT NULL DEFAULT 1,
      expires_at timestamptz NOT NULL,used_at timestamptz);
    CREATE TABLE visa_os.account_activation_tokens(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES visa_os.users,
      token_hash text UNIQUE NOT NULL,purpose text NOT NULL,expires_at timestamptz NOT NULL,used_at timestamptz);
  `);
  await pool.query("INSERT INTO visa_os.agencies(id) VALUES ($1),($2)",[agency,other]);
  await pool.query(`INSERT INTO visa_os.users(id,agency_id,role,email) VALUES
    ($1,$2,'AGENCY_ADMIN',$3),($4,$2,'AGENCY_USER',$5),($6,NULL,'SUPER_ADMIN',$7),($8,$9,'AGENCY_USER','foreign@example.invalid')`,
    [admin,agency,addr,member,secondAddr,staff,staffAddr,foreign,other]);
  await pool.query(`INSERT INTO visa_os.agency_registrations(id,agency_id,admin_user_id,status,email,contact_email,locale) VALUES
    ($1,$2,$3,'APPROVED',$4,'alt@example.invalid','ar'),($5,NULL,NULL,'PENDING',$6,'contact@example.invalid','fr')`,
    [registration,agency,admin,addr,pending,pendingAddr]);
  await pool.query(`INSERT INTO visa_os.applications(id,agency_id,submitted_at,assigned_to) VALUES ($1,$2,now(),$3),($4,$5,now(),NULL)`,
    [application,agency,staff,second,other]);
  await pool.query("INSERT INTO visa_os.account_recovery_requests(id,user_id,identifier) VALUES($1,$2,$3)",[recovery,admin,addr]);
  await pool.query("INSERT INTO visa_os.application_price_adjustments(id,application_id) VALUES($1,$2)",[adjustment,application]);
  await pool.query("INSERT INTO visa_os.document_requests VALUES($1,$2,'OPEN')",[request,application]);
  await pool.query("INSERT INTO visa_os.wallet_topup_requests VALUES($1,$2,'PENDING')",[topup,agency]);
}

function parse(raw: string): Delivery {
  const {headers, text, html, images} = readMail(raw);
  assert.ok(headers && text && html && images.length >= 2);
  assert.match(headers,/^Content-Type: multipart\/alternative;/m);
  assert.equal(headers.match(/^To:/gmi)?.length, 1);
  assert.doesNotMatch(headers,/^(Cc|Bcc|Attachment|Content-Disposition):/mi);
  const to = /^To: ([a-z]+@example\.invalid)\r?$/mi.exec(headers)?.[1];
  assert.ok(to);
  const subject = [...headers.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)]
    .map(m=>Buffer.from(m[1]!,"base64").toString()).join("");
  const hrefs = Array.from(html.matchAll(/\shref="([^"]*)"/gi), m => m[1]!);
  assert.deepEqual(hrefs, text.match(/https?:\/\/\S+/g) ?? []);
  assert.ok(subject.includes("ESSAFARIA VISA OS"));
  assert.ok(text.includes("ESSAFARIA VISA OS"));
  for (const sensitive of [testMarker, agency, admin, application, request, pending, registration, topup]) {
    assert.ok(!(subject+text+html).includes(sensitive));
  }
  return {to,text,subject};
}

export async function runFlows({pool,socket,tasks,stage}: Harness) {
  stage("fictional portal fixtures");
  await install(pool,socket);
  const messages: Delivery[] = [];
  let requests=0, unexpected=0, warnings=0, checks=0, failure=false, mailAttempts=0;
  const warn = console.warn;
  const disabled = globalThis.fetch;
  // Only two exact destinations have a test response. No fallback to native fetch.
  globalThis.fetch = async (url, options) => {
    requests++;
    try {
      assert.equal(options?.method,"POST");
      assert.equal(options?.redirect,"error");
      if (url==="https://oauth2.googleapis.com/token") {
        assert.ok(options?.body instanceof URLSearchParams);
        assert.equal(options.body.get("refresh_token"),"dummy-renewal");
        return Response.json({token_type:"Bearer",access_token:"dummy-access",expires_in:3500,
          scope:"https://www.googleapis.com/auth/gmail.send"});
      }
      assert.equal(url,"https://gmail.googleapis.com/gmail/v1/users/info%40essafariavoyages.com/messages/send");
      assert.equal(new Headers(options?.headers).get("authorization"),"Bearer dummy-access");
      assert.ok(typeof options?.body==="string");
      const message=parse(JSON.parse(options.body).raw);
      mailAttempts++;
      if (failure) return Response.json({error:{}},{status:503});
      messages.push(message);
      return Response.json({id:"synthetic_message_id"});
    } catch (error) {
      unexpected++;
      throw error;
    }
  };
  console.warn = () => {warnings++;};
  const flush = async (expected:string[], expectFailure=false) => {
    assert.equal(requests,0,"Mail provider called before the response");
    while (tasks.length) await Promise.all(tasks.splice(0).map(task=>task()));
    assert.equal(unexpected,0,"Unexpected HTTP or MIME");
    assert.equal(warnings,expectFailure?1:0,"Unexpected warning from dispatch");
    assert.equal(requests,2*(expected.length+Number(expectFailure)),"OAuth and Gmail must each be called once per attempt");
    assert.deepEqual(messages.map(m=>m.to).sort(),[...expected].sort());
    checks++;
    warnings=0;
    requests=0;
    return messages.splice(0);
  };
  const notice = async (payload:Notice,recipients:string[]=[admin], expected:string[]=[addr]) => {
    stage(payload.type);
    await notifyUsers(recipients,payload);
    return flush(expected);
  };
  try {
    const [arabic] = await notice(piece,[admin,admin,member],[addr,secondAddr]);
    assert.ok(arabic && /[\u0600-\u06ff]/.test(arabic.subject));
    const {rows:lines} = await pool.query("SELECT id FROM visa_os.notifications WHERE type='DOCUMENT_REQUESTED'");
    assert.equal(lines.length,2,"Duplicate notification");
    stage("concurrent replay");
    for (let i=0;i<5;i++) queueGmailUpdates(lines.map(row=>row.id));
    await flush([]);
    await notice(piece,[foreign],[]);
    await notice({...piece,applicationId:second},[admin],[]);
    await notice({...piece,agencyId:other},[admin],[]);
    await notice({...piece,documentRequestId:null},[admin],[]);
    await notifyUsers([admin],piece);
    await pool.query("UPDATE visa_os.document_requests SET status='FULFILLED'");
    await flush([]);
    await pool.query("UPDATE visa_os.document_requests SET status='OPEN'");
    await notifyUsers([admin],piece);
    await pool.query("UPDATE visa_os.agencies SET status='SUSPENDED' WHERE id=$1",[agency]);
    await flush([]);
    await pool.query("UPDATE visa_os.agencies SET status='ACTIVE'");
    await notifyUsers([admin],piece);
    await pool.query("UPDATE visa_os.users SET status='SUSPENDED' WHERE id=$1",[admin]);
    await flush([]);
    await pool.query("UPDATE visa_os.users SET status='ACTIVE'");
    await notice(decision,[admin],[]);
    await pool.query("UPDATE visa_os.applications SET decision_at=now() WHERE id=$1",[application]);
    await notice(decision,[admin,staff,foreign],[addr]);
    await notice({...decision,link:adminLink},[staff],[]);
    await notice(piece,[admin],[]);
    await pool.query("UPDATE visa_os.applications SET decision_at=NULL");
    console.log("PASS Portal ownership, stale documents, suspended accounts, final decision, duplicate suppression");

    for (const type of ["APPLICATION_SUBMITTED","STATUS_CHANGED","APPLICATION_ASSIGNED","MESSAGE_POSTED",
      "CANCELLATION_REQUESTED"] as const) {
      await notice({...base,type,link:adminLink},[staff],[staffAddr]);
    }
    await pool.query("UPDATE visa_os.applications SET assigned_to=NULL WHERE id=$1",[application]);
    await notice({...base,type:"APPLICATION_ASSIGNED",link:adminLink},[staff],[]);
    const fulfilled={...piece,type:"DOCUMENT_REQUEST_FULFILLED",link:adminLink} as const;
    await notice(fulfilled,[staff],[]);
    await pool.query("UPDATE visa_os.document_requests SET status='FULFILLED'");
    await notice(fulfilled,[staff],[staffAddr]);
    await pool.query("UPDATE visa_os.document_requests SET status='OPEN'");
    await notice({...titleBody,agencyId:agency,type:"TOPUP_REQUESTED",link:"/admin/wallet"},[staff],[staffAddr]);
    for (const type of ["APPLICATION_SUBMITTED","STATUS_CHANGED","DOCUMENTS_REQUIRED","DOCUMENT_REJECTED",
      "RESUBMISSION_REQUIRED","DOCUMENT_ACCEPTED","APPLICATION_CREATED","MESSAGE_POSTED",
      "CANCELLATION_APPROVED","CANCELLATION_REFUSED"] as const) {
      await notice({...base,type});
    }
    await pool.query("UPDATE visa_os.applications SET completed_at=now() WHERE id=$1",[application]);
    await notice({...base,type:"APPLICATION_COMPLETED"});
    await pool.query("UPDATE visa_os.applications SET completed_at=NULL");
    for (const type of ["WALLET_ADJUSTED","WALLET_TOPUP_DECIDED","AGENCY_ONBOARDED"] as const) {
      await notice({...titleBody,agencyId:agency,type,link:"/portal"});
    }
    await pool.query("UPDATE visa_os.users SET activation_pending=true WHERE id=$1",[admin]);
    await notice(piece,[admin],[]);
    await notice({...titleBody,agencyId:agency,type:"REGISTRATION_APPROVED",link:"/portal"});
    await pool.query("UPDATE visa_os.users SET activation_pending=false WHERE id=$1",[admin]);
    await notice({...titleBody,agencyId:agency,type:"REGISTRATION_REJECTED",link:"/portal"},[admin],[]);
    await notice({...titleBody,type:"REGISTRATION_SUBMITTED",link:"/admin/registrations/"+pending},[staff],[staffAddr]);
    await notice({...base,type:"STATUS_CHANGED",link:adminLink},[admin],[]);
    await notice({...base,type:"STATUS_CHANGED",link:appLink},[staff],[]);
    await notice({...base,type:"STATUS_CHANGED",link:adminLink,agencyId:other},[staff],[]);
    await notifyUsers([staff],{...base,type:"APPLICATION_SUBMITTED",link:adminLink});
    await pool.query("UPDATE visa_os.users SET status='SUSPENDED' WHERE id=$1",[staff]);
    await flush([]);
    await pool.query("UPDATE visa_os.users SET status='ACTIVE' WHERE id=$1",[staff]);
    process.env.VISA_OS_GMAIL_STAFF="0";
    await notice({...base,type:"APPLICATION_SUBMITTED",link:adminLink},[staff],[]);
    process.env.VISA_OS_GMAIL_STAFF="1";
    process.env.VISA_OS_GMAIL_UPDATES="0";
    await notice(piece,[admin],[]);
    process.env.VISA_OS_GMAIL_UPDATES="1";
    console.log("PASS Portal agency and staff routing, independent switches");

    stage("registration status and address");
    process.env.VISA_OS_GMAIL_REGISTRATIONS="0";
    queueRegistrationNotice(pending,"REGISTRATION_RECEIVED");
    await flush([]);
    process.env.VISA_OS_GMAIL_REGISTRATIONS="1";
    queueRegistrationNotice(pending,"REGISTRATION_RECEIVED");
    queueRegistrationNotice(pending,"REGISTRATION_RECEIVED");
    const [received] = await flush([pendingAddr]);
    assert.ok(received && !/https?:\/\//.test(received.text));
    queueRegistrationNotice(pending,"REGISTRATION_DECLINED");
    await flush([]);
    await pool.query("UPDATE visa_os.agency_registrations SET status='MORE_INFORMATION_REQUIRED',updated_at=now() WHERE id=$1",[pending]);
    queueRegistrationNotice(pending,"REGISTRATION_INFORMATION");
    await flush([pendingAddr]);
    queueRegistrationNotice(pending,"REGISTRATION_INFORMATION");
    await flush([]);
    stage("registration document follow-up");
    const follow = randomBytes(32).toString("base64url");
    await pool.query(`INSERT INTO visa_os.agency_registration_followup_tokens(registration_id,token_hash,expires_at)
      VALUES($1,$2,now()+interval '30 minutes')`,[pending,hashToken(follow)]);
    queueRegistrationFollowup(pending,follow);
    await flush([]);
    await pool.query("INSERT INTO visa_os.agency_registration_requests(registration_id) VALUES($1)",[pending]);
    for (const column of ["revoked_at","used_at","expires_at"] as const) {
      queueRegistrationFollowup(pending,follow);
      await pool.query(`UPDATE visa_os.agency_registration_followup_tokens SET ${column}=now()-interval '1 hour'`);
      await flush([]);
      await pool.query("UPDATE visa_os.agency_registration_followup_tokens SET revoked_at=NULL,used_at=NULL,expires_at=now()+interval '30 minutes'");
    }
    queueRegistrationFollowup(registration,follow);
    queueRegistrationFollowup(pending,follow+"x");
    await flush([]);
    queueRegistrationFollowup(pending,follow);
    queueRegistrationFollowup(pending,follow);
    const [followup]=await flush([pendingAddr]);
    assert.ok(followup && followup.text.includes("https://visa.essafariavoyages.com/agency/verification/"+follow));
    await pool.query("UPDATE visa_os.agency_registration_requests SET status='RECEIVED'");
    await pool.query("UPDATE visa_os.agency_registrations SET status='UNDER_REVIEW',updated_at=now() WHERE id=$1",[pending]);
    queueStaffNotice(pending,"REGISTRATION_FILES_RECEIVED");
    await flush([staffAddr]);
    await pool.query("UPDATE visa_os.agency_registrations SET status='REJECTED',updated_at=now(),decided_at=now() WHERE id=$1",[pending]);
    queueRegistrationNotice(pending,"REGISTRATION_RECEIVED");
    await flush([]);
    queueRegistrationNotice(pending,"REGISTRATION_DECLINED");
    const [declined] = await flush([pendingAddr]);
    assert.ok(declined && declined.subject!==received.subject && !/https?:\/\//.test(declined.text));
    queueRegistrationNotice(pending,"REGISTRATION_DECLINED");
    await flush([]);
    console.log("PASS Portal registration transitions, private address and replay");

    for (const type of ["REGISTRATION_ACTIVATION","ACTIVATION","PASSWORD_RESET"] as const) {
      stage(type);
      const onboarding=type==="REGISTRATION_ACTIVATION";
      const token=randomBytes(32).toString("base64url");
      await pool.query("UPDATE visa_os.users SET activation_pending=$1 WHERE id=$2",[type!=="PASSWORD_RESET",admin]);
      const table=onboarding?"visa_os.account_activation_tokens":"visa_os.account_access_tokens";
      const account={type,token,userId:admin,agencyId:agency,issuedTo:addr};
      await pool.query(`INSERT INTO ${table}(user_id,token_hash,purpose,expires_at) VALUES($1,$2,$3,now()+interval '30 minutes')`,
        [admin,hashToken(token),onboarding?"AGENCY_ADMIN_ACTIVATION":type]);
      queueGmailAccess({...account,issuedTo:secondAddr});
      queueGmailAccess({...account,agencyId:other});
      queueGmailAccess({...account,userId:foreign});
      queueGmailAccess({...account,token:token+"b"});
      await flush([]);
      queueGmailAccess(account);
      await pool.query(`UPDATE ${table} SET used_at=now() WHERE token_hash=$1`,[hashToken(token)]);
      await flush([]);
      await pool.query(`UPDATE ${table} SET used_at=NULL,expires_at=now()-interval '1 minute' WHERE token_hash=$1`,[hashToken(token)]);
      queueGmailAccess(account);
      await flush([]);
      await pool.query(`UPDATE ${table} SET expires_at=now()+interval '30 minutes' WHERE token_hash=$1`,[hashToken(token)]);
      queueGmailAccess(account);
      if (onboarding) {
        await pool.query("UPDATE visa_os.agency_registrations SET status='PENDING' WHERE id=$1",[registration]);
        await flush([]);
        await pool.query("UPDATE visa_os.agency_registrations SET status='APPROVED' WHERE id=$1",[registration]);
      } else {
        await pool.query("UPDATE visa_os.users SET credential_version=2 WHERE id=$1",[admin]);
        await flush([]);
        await pool.query("UPDATE visa_os.users SET credential_version=1 WHERE id=$1",[admin]);
      }
      process.env.VISA_OS_GMAIL_ACCESS="0";
      queueGmailAccess(account);
      await flush([]);
      process.env.VISA_OS_GMAIL_ACCESS="1";
      if (type==="PASSWORD_RESET") {
        await pool.query("UPDATE visa_os.account_access_tokens SET expires_at=now()+interval '24 hours' WHERE token_hash=$1",[hashToken(token)]);
        queueGmailAccess(account);
        await pool.query("UPDATE visa_os.users SET activation_pending=true WHERE id=$1",[admin]);
        await flush([]);
        await pool.query("UPDATE visa_os.users SET activation_pending=false WHERE id=$1",[admin]);
      }
      queueGmailAccess(account);
      queueGmailAccess(account);
      const [delivered]=await flush([addr]);
      const expectedPath=(onboarding?"/activate/":"/reset-access/")+token;
      assert.ok(delivered && delivered.text.includes("https://visa.essafariavoyages.com"+expectedPath));
      assert.ok(!delivered.subject.includes(token));
      queueGmailAccess(account);
      await flush([]);
      console.log("PASS Portal",type,"expiry, reuse, owner checks and canonical single-use link");
    }

    stage("staff access recovery");
    const staffToken=randomBytes(32).toString("base64url");
    const resetStaff={userId:staff,agencyId:null,token:staffToken,issuedTo:staffAddr,type:"PASSWORD_RESET"} as const;
    await pool.query(`INSERT INTO visa_os.account_access_tokens(user_id,token_hash,purpose,expires_at)
      VALUES($1,$2,'PASSWORD_RESET',now()+interval '30 minutes')`,[staff,hashToken(staffToken)]);
    process.env.VISA_OS_GMAIL_STAFF="0";
    queueGmailAccess(resetStaff);
    await flush([]);
    process.env.VISA_OS_GMAIL_STAFF="1";
    queueGmailAccess({...resetStaff,agencyId:agency});
    await flush([]);
    queueGmailAccess(resetStaff);
    const [reset]=await flush([staffAddr]);
    assert.ok(reset && reset.text.includes("https://visa.essafariavoyages.com/reset-access/"+staffToken));
    stage("account and staff messages");
    for (const type of ["PASSWORD_CHANGED","AGENCY_ONBOARDED","ACCOUNT_READY"] as const) {
      stage(type);
      queueAccountNotice(admin,2,type);
      await flush([]);
      queueAccountNotice(admin,1,type);
      queueAccountNotice(admin,1,type);
      await flush([addr]);
    }
    queueAccountNotice(member,1,"AGENCY_ONBOARDED");
    queueAccountNotice(staff,1,"AGENCY_ONBOARDED");
    await flush([]);
    queueAccountNotice(staff,1,"PASSWORD_CHANGED");
    const [account]=await flush([staffAddr]);
    assert.ok(account && account.text.includes("https://visa.essafariavoyages.com/admin"));
    stage("recovery queue");
    await pool.query("INSERT INTO visa_os.users(id,role,email) VALUES($1,'ADMIN','otherstaff@example.invalid')",[randomUUID()]);
    queueStaffNotice(recovery,"RECOVERY_REQUESTED");
    await flush([staffAddr]);
    await pool.query("UPDATE visa_os.account_recovery_requests SET status='CLOSED'");
    queueStaffNotice(recovery,"RECOVERY_REQUESTED");
    await flush([]);
    stage("price adjustment");
    queuePriceChange(randomUUID());
    await flush([]);
    queuePriceChange(adjustment);
    queuePriceChange(adjustment);
    await flush([addr]);
    console.log("PASS Portal account and staff alerts, recovery queue, price adjustments");
    stage("provider uncertainty");
    failure=true;
    await notifyUsers([admin],piece);
    await flush([],true);
    failure=false;
    const {rows:[recent]}=await pool.query("SELECT id FROM visa_os.notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1",[admin]);
    queueGmailUpdates([recent.id]);
    await flush([]);
    const {rows:[count]}=await pool.query("SELECT count(*)::int AS attempts FROM visa_os_mail.portal_send_reservations");
    assert.equal(count.attempts,mailAttempts);
    stage("preview safety");
    process.env.VERCEL_ENV="preview";
    const {rows:[before]}=await pool.query("SELECT count(*)::int AS count FROM visa_os.notifications");
    await notice(piece,[admin],[]);
    const {rows:[after]}=await pool.query("SELECT count(*)::int AS count FROM visa_os.notifications");
    assert.equal(after.count,before.count+1,"Disabling email must preserve in-app notifications");
    queueRegistrationNotice(pending,"REGISTRATION_DECLINED");
    await flush([]);
    console.log("PASS Portal ambiguous delivery remains blocked, Preview guard,",checks,"scenarios,",mailAttempts,"simulated requests");
  } finally {
    globalThis.fetch = disabled;
    console.warn = warn;
  }
}
