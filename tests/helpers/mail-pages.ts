// Optional post-build exercise. Only synthetic fixtures from this suite ever
// reach the compiled Next server. Never log a link, page, session or identity.
import {spawn, type ChildProcess} from "node:child_process";
import {randomBytes} from "node:crypto";
import {once} from "node:events";
import {get} from "node:http";
import {createServer} from "node:net";
import {setTimeout as pause} from "node:timers/promises";
import {pool} from "@/lib/db";
import {createSession} from "@/lib/auth";
import {hashToken} from "@/lib/crypto";
import {SESSION_COOKIE} from "@/lib/types";
import {testConnectionString} from "./pg";

let server:ChildProcess|undefined;
let port=0;
const stats:Record<string,number>={};
const local="127.0.0.1";
const ensure=(ok:unknown,code:string)=>{if(!ok)throw new Error("MAIL_PAGES_"+code);};
const tick=(name:string)=>{stats[name]=(stats[name]??0)+1;};

export async function startMailPages(){
  if(process.env.ESSAFARIA_MAIL_PAGES!=="1")return;
  ensure(process.env.NODE_ENV==="test"&&process.env.DATABASE_URL===testConnectionString()&&
    process.env.DATABASE_SCHEMA==="public"&&!process.env.VERCEL_ENV&&!process.env.VERCEL&&
    process.env.STORAGE_PROVIDER==="db"&&process.env.ESSAFARIA_LOCAL_TEST_PG!=="1","LOCAL_REQUIRED");
  // The caller additionally checks the data directory and server address.
  const tcp=createServer();
  tcp.listen(0,local);
  await once(tcp,"listening");
  const address=tcp.address();
  await new Promise<void>(resolve=>tcp.close(()=>resolve()));
  if(!address||typeof address==="string")throw Error("MAIL_PAGES_PORT");
  port=address.port;
  const env:NodeJS.ProcessEnv={
    NODE_ENV:"production",NEXT_TELEMETRY_DISABLED:"1",DATABASE_URL:testConnectionString(),DATABASE_SCHEMA:"public",
    STORAGE_PROVIDER:"db",TRANSACTIONAL_EMAIL_PROVIDER:"disabled",VISA_OS_GMAIL_MODE:"off",
    AUTH_LOGIN_COUNTER_SECRET:randomBytes(32).toString("base64url"),
    TURNSTILE_MODE:"managed",TURNSTILE_SITE_KEY:"synthetic_browser_site_key",
    TURNSTILE_SECRET:"synthetic_browser_secret",TURNSTILE_HOSTNAMES:local,
  };
  for(const key of ["PATH","SystemRoot","TEMP","TMP","TMPDIR","USERPROFILE","HOME"])if(process.env[key])env[key]=process.env[key];
  server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H",local,"-p",String(port)],
    {windowsHide:true,stdio:["ignore","pipe","ignore"],env});
  let ready=false;
  server.stdout!.on("data",chunk=>{if(/ready/i.test(chunk.toString()))ready=true;});
  for(let i=0;i<160&&!ready&&server.exitCode===null;i++)await pause(125);
  ensure(ready&&server.exitCode===null,"START_FAILED");
  const login=await open("/login");
  ensure(login.code===200&&login.html.includes("<form"),"SERVER_HEALTH");
}

export async function stopMailPages(){
  if(!server)return;
  if(server.exitCode===null&&server.signalCode===null){
    const exit=once(server,"exit");
    server.kill("SIGTERM");
    await Promise.race([exit,pause(5000,undefined,{ref:false})]);
    if(server.exitCode===null&&server.signalCode===null)server.kill("SIGKILL");
  }
  server=undefined;
  process.stdout.write("MAIL_PAGES_RESULTS "+JSON.stringify(stats)+"\n");
  const targets=process.env.ESSAFARIA_MAIL_SUITE==="access"?["activate","reset-access","login","renewal"]:
    ["overview","messages","documents","official","billing","topups","ledger","operations"];
  for(const name of targets)ensure((stats[name]??0)>0,name+"_UNEXERCISED");
}

type Page={code:number;html:string;redirect:boolean;location:string;private:boolean};
function open(path:string,session?:string){
  ensure(/^\/[a-zA-Z0-9?&=/_-]+$/.test(path)&&!path.startsWith("//")&&server&&server.exitCode===null,"ROUTE");
  return new Promise<Page>((resolve,reject)=>{
    const fail=()=>reject(Error("MAIL_PAGES_LOCAL_HTTP"));
    const request=get({hostname:local,port,path,agent:false,signal:AbortSignal.timeout(15000),
      headers:{cookie:"evos_ui_locale=fr"+(session?"; "+SESSION_COOKIE+"="+session:"")}},response=>{
      let html="";
      response.setEncoding("utf8");
      response.on("data",chunk=>{html+=chunk;});
      response.on("error",fail);
      response.on("end",()=>resolve({code:response.statusCode??0,html,redirect:!!response.headers.location,location:response.headers.location??"",
        private:!!response.headers["cache-control"]?.includes("no-store")}));
    });
    request.on("error",fail);
  });
}

async function login(email:string,verified=true){
  const row=(await pool.query("select id,agency_id from users where email=$1 and status='ACTIVE'",[email])).rows[0];
  if(!row)throw Error("MAIL_PAGES_ACTOR");
  const {token}=await createSession(row.id);
  // Use an already MFA-verified staff session in this disposable fixture.
  if(verified&&!row.agency_id)await pool.query("update sessions set mfa_verified_at=now() where token_hash=$1 and user_id=$2",
    [hashToken(token),row.id]);
  return token;
}

const sections=new Set<string>();
export async function verifyMailPages(messages:{to:string;url:string;entry:string|null}[]){
  if(!server)return;
  if(process.env.ESSAFARIA_MAIL_SUITE==="business"&&!sections.has("operations")){
    const path="/admin/emails";
    for(const user of ["superadmin","admin"]){
      const page=await open(path,await login(user+"@test.example"));
      ensure(page.private&&page.code===200&&!page.redirect&&page.html.includes('data-mail-report="sample"')&&
        !page.html.includes('name="dispatch"'),"OPERATIONS_"+user.toUpperCase()+"_"+page.code);
      tick("authorizedOperators");
    }
    for(const user of ["","a-admin","b-admin","agent","accounting","superadmin"]){
      const page=await open(path,user?await login(user+"@test.example",user!=="superadmin"):undefined);
      ensure(page.code<500&&!page.html.includes("data-mail-report=")&&!page.html.includes("EX-012")&&
        (page.redirect||page.code===404||/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_REDIRECT/.test(page.html)),
        "OPERATIONS_DENY_"+user.toUpperCase()+"_"+page.code);
      tick("deniedOperators");
    }
    sections.add("operations");tick("operations");
  }
  for(const m of messages){
    if(!m.url||m.url==="mailto:visa@essafariavoyages.com")continue;
    const url=new URL(m.url);
    ensure(url.origin==="https://preview.example.invalid","UNEXPECTED_URL");
    const route=url.pathname+url.search;
    const access=/^\/(activate|reset-access)\//.exec(route);
    if(route==="/forgot-password?invitation=renew"){
      const page=await open(route);
      ensure(page.code===200&&page.html.includes('name="identifier"')&&page.html.includes('RENEW_INVITATION')
        &&!page.html.includes('name="password"'),"RENEWAL_FORM");
      tick("renewal");continue;
    }
    if(access||route==="/login"){
      const kind=access?.[1]??"login";
      if(sections.has(kind))continue;
      const page=await open(route);
      ensure(page.code===200&&page.html.includes('name="password"'),kind+"_FORM_"+page.code);
      if(access){
        const again=await open(route);
        ensure(again.code===200&&again.html.includes('name="password"'),kind+"_CONSUMED");
      }
      sections.add(kind);tick(kind);continue;
    }
    ensure(m.entry?.startsWith("/ouvrir/"),"MISSING_ENTRY");
    const [active,signedOut]=await Promise.all([open(m.entry!,await login(m.to)),open(m.entry!)]);
    ensure(active.code===307&&active.private&&active.location===route+url.hash,"MAIL_ROUTE");
    ensure(signedOut.code===307&&signedOut.private&&signedOut.location==="/login#essafaria/"+m.entry!.slice(8),"MAIL_LOGIN");
    tick("mailRoutes");
    const staff=url.pathname==="/admin/billing";
    const wallet=url.pathname==="/portal/wallet";
    const dossier=url.pathname.startsWith("/portal/applications/");
    ensure(staff||wallet||dossier,"UNKNOWN_DESTINATION");
    const section=staff?"billing":wallet?(url.searchParams.get("tab")==="recharges"?"topups":"ledger"):
      url.hash==="#official-decision"?"official":url.searchParams.get("tab")??"overview";
    if(section==="documents")ensure(/^#request-[a-f0-9-]{36}$/.test(url.hash),"DOCUMENT_ANCHOR");
    if(sections.has(section))continue;
    const who=m.to==="a-admin@test.example"?"b-admin@test.example":"a-admin@test.example";
    const mark=dossier?(await pool.query("select reference from applications where id=$1",[url.pathname.split("/").at(-1)])).rows[0]?.reference:
      staff?url.hash.slice(1):"Agency B Ltd";
    ensure(mark,"MISSING_CANARY");
    const [mine,other,guest]=await Promise.all([open(route,await login(m.to)),open(route,await login(who)),open(route)]);
    ensure(mine.code===200&&!mine.redirect&&mine.html.includes(mark),section+"_OWN_"+mine.code);
    if(wallet){
      const filter=url.searchParams.get(section==="topups"?"rq":"q");
      ensure(filter&&mine.html.includes(filter),section+"_FILTER");
      const rows=section==="topups"?"wallet_topup_requests":"wallet_transactions";
      // The query is reflected in both users' search forms. Verify separately
      // the reference belongs to the authenticated agency.
      const access=await pool.query(`select 1 from ${rows} r join users u on u.agency_id=r.agency_id
        where r.reference=$1 and u.email=$2`,[filter,m.to]);
      ensure(access.rowCount===1,section+"_MATCH");
    }
    if(url.hash)ensure(mine.html.includes(url.hash.startsWith('#request-')?url.hash.slice(1):'id="'+url.hash.slice(1)+'"'),section+"_ANCHOR");
    if(staff)ensure(/<details[^>]*\bopen\b/.test(mine.html),section+"_OPEN");
    if(dossier&&url.search)ensure(mine.html.split(/<a\b/).some(item=>{
      const tag=item.split(">")[0]!;
      return tag.includes('aria-current="page"')&&tag.includes(url.search);
    }),section+"_TAB");
    ensure(!other.html.includes(mark)&&other.code<500,section+"_FOREIGN_"+other.code);
    if(wallet)ensure(other.code===200&&other.html.includes("Agency A"),section+"_OTHER_WALLET");
    else ensure(other.redirect||other.code===404||/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_REDIRECT/.test(other.html),section+"_FORBIDDEN");
    ensure(!guest.html.includes(mark)&&guest.redirect,section+"_GUEST");
    sections.add(section);tick(section);tick("tenantChecks");tick("anonymousDenials");
  }
}
