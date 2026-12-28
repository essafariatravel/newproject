// Exercise the real qualified production namespace on an ephemeral Unix socket,
// with a deliberately tiny schema and a transport which cannot contact Google.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import type {Pool} from "pg";
import {recordMail} from "@/lib/visa-os-gmail/portal-gmail";
import {runMailWorker} from "@/lib/visa-os-gmail/worker";
import {readMail} from "@/lib/visa-os-gmail/preview/read-mail.mjs";
import {eventKey} from "@/lib/visa-os-gmail/secrets";

type Harness={pool:Pool;socket:string;tasks:Array<()=>Promise<void>>;stage:(s:string)=>void};
export async function runFlows({pool,socket,tasks,stage}:Harness){
  const {rows:[server]}=await pool.query(`select inet_server_addr() is null and inet_client_addr() is null as local,
    current_setting('listen_addresses') as bind,current_setting('data_directory') as dir`);
  assert.ok(server.local&&server.bind===""&&server.dir===socket+"/data"&&process.env.NODE_ENV==="test");
  stage("namespaced synthetic fixtures");
  await pool.query(`
    create schema visa_os;
    create table visa_os.agencies(id uuid primary key,status text default 'ACTIVE',legal_name text default 'Offline');
    create table visa_os.users(id uuid primary key, agency_id uuid references visa_os.agencies,
      role text,email text unique,name text default 'Offline',status text default 'ACTIVE',credential_version int default 1,
      activation_pending boolean default false,must_change_password boolean default false);
    create table visa_os.agency_registrations(id uuid primary key,agency_id uuid,admin_user_id uuid,status text,
      locale text,contact_first_name text,decided_at timestamptz);
    create table visa_os.document_requests(id uuid primary key,application_id uuid,status text,fulfilled_document_id uuid);
    update visa_os_mail.control set hold=false,reminders=true;
  `);
  const tenant=randomUUID(),foreign=randomUUID(),id=randomUUID(),other=randomUUID(),inactive=randomUUID();
  await pool.query("insert into visa_os.agencies(id) values($1),($2)",[tenant,foreign]);
  await pool.query(`insert into visa_os.users(id,agency_id,role,email,status) values
    ($1,$2,'AGENCY_ADMIN','offline@example.invalid','ACTIVE'),($3,$4,'AGENCY_ADMIN','other@example.invalid','ACTIVE'),
    ($5,$2,'AGENCY_USER','suspended@example.invalid','SUSPENDED')`,[id,tenant,other,foreign,inactive]);
  await pool.query("insert into visa_os.agency_registrations values($1,$2,$3,'APPROVED','ar','Offline',now())",[randomUUID(),tenant,id]);
  let attempts=0,calls=0,covered=0,bad=false;
  globalThis.fetch=async(url,init)=>{
    if(init?.method!=="POST"||init.redirect!=="error"||init.cache!=="no-store"||init.credentials!=="omit"){bad=true;throw Error("NETWORK_DISABLED");}
    if(url==="https://oauth2.googleapis.com/token"){
      calls++;
      const slots=await pool.query("select 1 from visa_os_mail.portal_send_reservations where event_id=$1",[eventKey("PASSWORD_CHANGED",id,id,1)]);
      if(slots.rowCount!==1)bad=true;
      return Response.json({access_token:"demo",token_type:"Bearer",expires_in:3600,scope:"https://www.googleapis.com/auth/gmail.send"});
    }
    if(url==="https://gmail.googleapis.com/gmail/v1/users/info%40essafariavoyages.com/messages/send"&&typeof init.body==="string"){
      attempts++;
      const {headers,text,html,images}=readMail(JSON.parse(init.body).raw);
      if(headers.includes("To: offline@example.invalid")&&html.includes('dir="rtl"')&&images.length===2&&
        !/https?:|other@example|suspended@example/.test(html+text)&&text.includes("•••@"))covered++;
      return Response.json({id:"offline"});
    }
    bad=true;throw Error("NETWORK_DISABLED");
  };
  const record=async(userId:string,commit:boolean,version=1)=>{
    const client=await pool.connect();
    try{
      await client.query("begin");
      const ok=await recordMail(client,{agencyId:tenant,userId,kind:"PASSWORD_CHANGED",version});
      await client.query(commit?"commit":"rollback");
      return ok;
    }finally{client.release();}
  };
  const flush=async()=>{for(const task of tasks.splice(0))await task();};
  stage("rollback and cross-tenant exclusion");
  assert.equal(await record(other,true),false);
  assert.equal(await record(inactive,true),false);
  assert.equal(await record(id,false),true);
  await flush();
  assert.equal(calls,0);
  stage("concurrent input, hold, restart and reservation before OAuth");
  const inserts=await Promise.all(Array.from({length:8},()=>record(id,true)));
  assert.equal(inserts.filter(Boolean).length,1);
  await pool.query("update visa_os_mail.control set hold=true");
  await flush();
  assert.equal(calls,0);
  await pool.query("update visa_os_mail.control set hold=false");
  await Promise.all([runMailWorker(true),runMailWorker(true)]);
  assert.equal(await record(id,true),false);
  assert.equal(attempts,1);
  assert.equal(covered,1);
  stage("revoked account or changed recipient");
  for(const [version,update] of [[2,"email='changed@example.invalid'"],[3,"status='SUSPENDED'"],
    [4,"credential_version=5"],[6,"agency_id=$2"]] as const){
    await pool.query("update visa_os.users set status='ACTIVE',email='offline@example.invalid',credential_version=$2 where id=$1",[id,version]);
    assert.equal(await record(id,true,version),true);
    await pool.query("update visa_os.users set "+update+" where id=$1",version===6?[id,foreign]:[id]);
    await flush();
  }
  assert.equal(attempts,1);
  assert.equal(calls,1);
  assert.equal(bad,false);
  assert.equal((await pool.query("select 1 from visa_os_mail.outbox where state='cancelled'")).rowCount,4);
  stage("retirement of completed replacements without a Gmail call");
  const request=randomUUID(),scope=randomUUID(),event=randomUUID();
  await pool.query("insert into visa_os.document_requests values ($1,$2,'FULFILLED',$3)",[request,scope,randomUUID()]);
  await pool.query(`insert into visa_os_mail.outbox
    (event_id,kind,source_id,scope_id,recipient_id,agency_id,address_tag,available_at,due_at)
    values ($1,'MISSING_DOCUMENTS',$2,$3,$4,$5,repeat('0',64),now()+interval '1 hour',now()+interval '1 hour')`,
    [event,request,scope,inactive,tenant]);
  await Promise.all([runMailWorker(true),runMailWorker(true)]);
  const {rows:[retired]}=await pool.query("select state,outcome,reserved from visa_os_mail.outbox where event_id=$1",[event]);
  assert.deepEqual(retired,{state:"cancelled",outcome:"resolved_before_due",reserved:false});
  assert.equal(calls,1);
  assert.equal(attempts,1);
  assert.equal(bad,false);
  console.log("PASS qualified tenant, rollback, version, address, role, 8 contenders, 2 workers, RTL and one completed reservation");
}
