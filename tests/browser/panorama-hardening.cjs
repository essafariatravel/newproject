// Run via npm run test:panorama:browser on a clean checkout. All writes go to a
// disposable PostgreSQL cluster. No browser credentials or captures are saved.
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { mkdtemp, readFile, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { once } = require("node:events");
const { setTimeout: pause } = require("node:timers/promises");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { assertUnconfiguredCheckout, checkLocalAppPort, qualificationEnv, startQualificationCluster } = require("../../scripts/lib/qualification-postgres.ts");
const origin = "http://127.0.0.1:3528";
const ops = "/portal/experience/operations";

async function stopApp(server) {
  if (!server?.pid || server.exitCode !== null || server.signalCode) return;
  const stopped = once(server, "exit");
  if (process.platform === "win32") {
    spawnSync("taskkill.exe", ["/PID", String(server.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
  } else server.kill("SIGTERM");
  await Promise.race([stopped, pause(15000, null, { ref:false }).then(() => { throw Error("App still running"); })]);
}

async function openPortal(browser, email, password, totp, mailPath, rotate=false) {
  const context = await browser.newContext({ baseURL: origin, locale:"fr-FR", reducedMotion:"reduce", serviceWorkers:"block" });
  context.setDefaultTimeout(60000);
  context.setDefaultNavigationTimeout(180000);
  await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  const faults = [];
  page.on("pageerror", e => faults.push(e.name));
  await page.goto(mailPath || "/login?lang=fr");
  if(mailPath)assert.ok(new URL(page.url()).hash.startsWith("#essafaria/"));
  // Wait for the live local spelling hint before using the form. The server
  // markup may be visible before the client can handle a submit.
  await page.locator("#email").fill("synthetic@gmial.com");
  await page.locator("#login-correction").waitFor({state:"visible"});
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  const [login]=await Promise.all([
    page.waitForResponse(r=>r.url()===origin+"/api/auth/password/v1" && r.request().method()==="POST"),
    page.locator("form:has(#password) button.premium-button").last().click()
  ]);
  assert.equal(login.status(),200,"Local login response");
  // The document navigation can release the previous page's response body.
  // Verify the destination and access to the next protected page directly.
  if(rotate){
    await page.waitForURL(url=>url.origin===origin&&url.pathname==="/change-password",{waitUntil:"domcontentloaded"});
    assert.ok(new URL(page.url()).hash.startsWith("#essafaria/"));
    const required=await page.request.get(mailPath,{maxRedirects:0});
    assert.equal(required.status(),307);
    assert.ok(required.headers().location.startsWith('/change-password#essafaria/'));
    await required.dispose();
    const replacement=require('node:crypto').randomBytes(24).toString('hex')+'Az!';
    await page.locator('#cp-current').fill(password);
    await page.locator('#cp-new').fill(replacement);
    await page.locator('#cp-confirm').fill(replacement);
    await page.locator('form:has(#cp-new) button[type=submit]').click();
  }
  if(totp){
    await page.waitForURL(url=>url.origin===origin && url.pathname==="/mfa",{waitUntil:"domcontentloaded"});
    assert.equal((await page.request.get(origin+"/admin/billing",{maxRedirects:0})).status(),307);
    // A cold development build can leave the form visible before hydration
    // and defer the first action until the next TOTP window.
    await page.waitForLoadState("load");
    await page.waitForLoadState("networkidle",{timeout:12000}).catch(()=>{});
    const remaining=30_000-Date.now()%30_000;
    if(remaining<15_000)await pause(remaining+1200);
    await page.locator("#mfa-code").fill(await require("otplib").generate({secret:totp}));
    await page.locator("form:has(#mfa-code) button").first().click();
    await page.waitForURL(url=>url.origin===origin && url.pathname===(mailPath?"/admin/billing":"/admin"),{waitUntil:"domcontentloaded"});
    return {page,faults};
  }
  await page.waitForURL(url => url.origin === origin && (mailPath?url.pathname.startsWith("/portal/applications/"):url.pathname === "/portal"), { waitUntil:"domcontentloaded",timeout:180000 });
  await page.locator('[data-do="menu:more"]').first().waitFor({state:"visible"});
  assert.equal(await page.evaluate(expected => live.me.email === expected,email), true);
  return {page,faults};
}

async function main() {
  const env = qualificationEnv();
  assert.ok(process.env.DR_LOCAL_PG_BIN, "Provide an absolute local PostgreSQL bin directory");
  assertUnconfiguredCheckout();
  await checkLocalAppPort(3528);
  const root = await mkdtemp(path.join(tmpdir(), "panorama-local-"));
  const key = randomBytes(24).toString("hex"), secret = randomBytes(24).toString("hex")+"Az-8";
  let cluster, pool, server, browser;
  try {
    cluster = await startQualificationCluster(process.env.DR_LOCAL_PG_BIN, path.join(root, "pgdata"), 5442, key);
    const settings = {
      DATABASE_URL:"postgresql://postgres:"+key+"@127.0.0.1:5442/panorama_local_test",
      DATABASE_SCHEMA:"visa_os_preview", STORAGE_PROVIDER:"db", TRANSACTIONAL_EMAIL_PROVIDER:"disabled",
      MFA_ENCRYPTION_KEY:randomBytes(32).toString("base64"), NODE_ENV:"development", NEXT_TELEMETRY_DISABLED:"1", ESSAFARIA_LOCAL_PANORAMA:"1",
      AUTH_LOGIN_COUNTER_SECRET:randomBytes(32).toString("base64url"), TURNSTILE_MODE:"off"
    };
    Object.assign(process.env,settings);
    pool = require("../../src/lib/db.ts").pool;
    const identity = (await pool.query("select current_database() db,inet_server_addr() ip,inet_server_port() port")).rows[0];
    assert.deepEqual(identity, {db:"panorama_local_test",ip:"127.0.0.1",port:5442});
    await pool.query("create role anon nologin; create role authenticated nologin; create role service_role nologin");
    await require("../../scripts/lib/migrations.ts").applyMigrations(pool,path.resolve("migrations"),settings.DATABASE_SCHEMA);
    // Migrations include initial workflow transitions. Replace just the
    // disposable catalogue before inserting the deterministic test fixtures.
    assert.equal(path.resolve((await pool.query("show data_directory")).rows[0].data_directory),path.resolve(root,"pgdata"));
    await pool.query(`truncate visa_os_preview.statuses, visa_os_preview.priorities, visa_os_preview.currencies,
      visa_os_preview.countries, visa_os_preview.visa_categories, visa_os_preview.document_types cascade`);
    await require("../helpers/fixtures.ts").seedFixtures();
    // These release tables are separate from the regular migration ledger.
    for (const name of ["phase2d-preview-profiles","phase2cd-lifecycle-preview","phase2cd-vault-preview",
      "phase2cd-visa-dates-preview","phase2e-group-preview","phase2group-shared-preview"]) {
      await pool.query(await readFile(path.resolve("docs/release",name+".sql"),"utf8"));
    }
    const hash = await require("../../src/lib/crypto.ts").hashPassword(secret);
    await pool.query("update visa_os_preview.users set password_hash=$1 where role in ('AGENCY_USER','AGENCY_ADMIN')",[hash]);
    const totp=require("otplib").generateSecret();
    const staff=(await pool.query("update visa_os_preview.users set password_hash=$1 where email='admin@test.example' returning id",[hash])).rows[0];
    const mfa=require("../../src/lib/mfa-crypto.ts").encryptMfaSecret(totp,staff.id,settings.MFA_ENCRYPTION_KEY);
    await pool.query(`insert into visa_os_preview.mfa_credentials(user_id,encrypted_secret,enrollment_expires_at,confirmed_at)
      values($1,$2,now()+interval '1 hour',now())`,[staff.id,mfa]);
    await pool.query("update visa_os_preview.agencies set balance=1000");
    await pool.query(`insert into visa_os_preview.wallet_transactions(agency_id,type,amount,currency,balance_before,balance_after,reason,actor_id)
      select id,'CREDIT',1000,'DZD',0,1000,'Synthetic initial credit',$1 from visa_os_preview.agencies`,[staff.id]);
    console.log("Synthetic database ready");
    server=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--hostname","127.0.0.1","--port","3528"],
      {env:{...env,...settings},windowsHide:true,stdio:"ignore"});
    // Only cold compilation gets extra time on Windows. Browser assertions
    // and the real portal's request deadlines are unchanged.
    const coldWindowsMail=process.platform==="win32"&&process.env.ESSAFARIA_MAIL_ROUTES==="1";
    const deadline=Date.now()+(coldWindowsMail?15:6)*60_000;
    for(;;){
      assert.equal(server.exitCode,null,"Local app stopped before login");
      try { if ((await fetch(origin+"/login",{redirect:"error",signal:AbortSignal.timeout(coldWindowsMail?240000:60000)})).ok) break; } catch {}
      assert.ok(Date.now()<deadline,"Local login unavailable");
      await pause(450);
    }
    console.log("Local login compiled");
    // Compile cold development routes before applying the real client deadlines.
    for (const url of ["/api/auth/password/v1","/portal/experience/operations","/api/agency/requests","/api/agency/groups",
      "/portal","/portal/experience","/portal/experience/script","/api/session",
      "/mfa","/admin","/admin/billing","/api/admin/topup-decision",
      ...(process.env.ESSAFARIA_MAIL_ROUTES==="1"?[
        "/ouvrir/dossier/00000000-0000-4000-8000-000000000001",
        "/api/agency/cases/00000000-0000-4000-8000-000000000001/messages-read"
      ]:[])]) {
      const warm=await fetch(origin+url,{method:"HEAD",redirect:"manual",signal:AbortSignal.timeout(180000)});
      assert.ok(warm.status<500,"Local route unavailable "+url);
    }
    console.log("Browser endpoints ready");
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,headless:true});
    const admin=await openPortal(browser,"a-admin@test.example",secret);
    console.log("Administrator connected");
    const proof=await qualify(admin.page,pool,browser,secret);
    await staffCredit(browser,pool,secret,totp,proof);
    if(process.env.ESSAFARIA_MAIL_ROUTES==="1"){
      await require("./gmail-links.cjs")({browser,admin,pool,secret,totp,openPortal,attempt:proof,origin});
    }
    assert.deepEqual(admin.faults,[]);
  } finally {
    try {
      await browser?.close();
    } finally {
      try { await stopApp(server); }
      finally {
        await pool?.end();
        await cluster?.stop();
        await rm(root,{recursive:true,force:true,maxRetries:8,retryDelay:300});
      }
    }
  }
}

// Interrupt the browser only after the real local endpoint committed.
// Count both browser sends and the server-level contenders independently.
async function loseReply(page, pathname, matches, run, copies=1) {
  const delivered=[];
  let sends=0;
  const listener=async route=>{
    const request=route.request();
    if(new URL(request.url()).origin!==origin)return route.abort();
    if(request.method()!=="POST"||!matches(request.postData() || ""))return route.continue();
    if(++sends>1)return route.abort("connectionreset");
    await Promise.all(Array.from({length:copies},async()=>{
      const response=await route.fetch({maxRedirects:0,timeout:75000});
      const body=await response.json().catch(()=>({}));
      delivered.push({status:response.status(),code:body.code});
      await response.dispose();
    }));
    await route.abort("connectionreset");
  };
  const address=origin+pathname;
  await page.route(address,listener);
  let result;
  try { result=await run(); }
  finally { await page.unroute(address,listener); }
  assert.equal(sends,1,"a receipt check must not reissue a write");
  assert.deepEqual(delivered,Array.from({length:copies},()=>({status:200,code:undefined})));
  return result;
}

async function submit(page,count) {
  const order=await page.evaluate(async size=>{
    const offer=live.offers.find(item=>item.fee && Number(item.fee)===80);
    if(!offer)throw Error("The synthetic programme is absent");
    const group=crypto.randomUUID(),persons=Array.from({length:size},()=>crypto.randomUUID());
    const people=persons.map((attempt,index)=>{
      const files={};
      for(const [i,requirement] of offer.requirements.entries())if(requirement.required){
        const file=new File(["%PDF-1.4\n%Synthetic "+attempt+" "+i+"\n%%EOF"],"fixture.pdf",{type:"application/pdf"});
        files[i]=[{file,bytes:file.size}];
      }
      return {name:["Test Alpha","Test Bravo","Test Charlie"][index+(size===2?1:0)],
        nationality:"Algérie",expiry:(Number(live.today.slice(0,4))+3)+"-12-31",passport:"QA12"+size+"0"+index,files};
    });
    await checkBeforeSend(offer,people);
    return prepareApplication(offer,people,"",{group,persons});
  },count);
  const receipt=await loseReply(page,order.path,raw=>raw.startsWith("{") && !JSON.parse(raw).action,
    ()=>page.evaluate(async pending=>{
      let errorCode;
      try { await confirmApplication(pending); }
      catch(error) { errorCode=error.code; }
      if(errorCode!=="NETWORK"||!pending.sent)throw Error("The missing reply did not preserve the attempted order");
      return confirmApplication(pending);
    },order),count===1?2:1);
  assert.equal(new Set(receipt.map(row=>row.applicationId)).size,count);
  if(count>1){
    assert.ok(receipt.every(r=>r.reference));
    assert.equal(new Set(receipt.map(row=>row.reference)).size,count);
  }
  return {receipt,attempt:order.request.attempt||order.request.id};
}

const multipart = action=>raw=>raw.includes('name="action"\r\n\r\n'+action+'\r\n');

async function message(page,pool,applicationId) {
  await page.goto("/portal/communications?lang=fr&thread="+applicationId);
  const input=page.locator("#writeBody3");
  await input.waitFor({state:"visible"});
  const body="Synthetic delivery "+randomUUID();
  await input.fill(body);
  await loseReply(page,ops,multipart("send"),async()=>{
    await page.locator('[data-do="sendMsg3"]').evaluate(button=>{button.click();button.click();});
    await page.waitForFunction(expected=>{
      const field=document.getElementById("writeBody3");
      return field && !field.value && !sendingThreads.size && document.getElementById("threadflow3")?.textContent.includes(expected);
    },body);
  });
  const stored=await pool.query(`select c.id,count(l.id)::int entries from visa_os_preview.communications c
    left join visa_os_preview.audit_logs l on l.entity_id=c.id::text and l.action='MESSAGE_POSTED'
    where c.body=$1 group by c.id`,[body]);
  assert.equal(stored.rowCount,1);
  assert.equal(stored.rows[0].entries,1);
}

async function transfer(page,pool) {
  const attempt=randomUUID();
  const reference=await loseReply(page,ops,multipart("topup"),()=>page.evaluate(async attempt=>{
    const request={amount:250,attempt,file:new File(["%PDF-1.4\n%Synthetic receipt\n%%EOF"],"proof.pdf",{type:"application/pdf"})};
    const transfer={request,sent:false};
    try{ await confirmTransfer(transfer); }catch(error){if(error.code!=="NETWORK")throw error;}
    if(!transfer.sent)throw Error("Transfer attempt lost");
    return confirmTransfer(transfer);
  },attempt));
  const pending=await pool.query("select reference,status from visa_os_preview.wallet_topup_requests where idempotency_key=$1",[attempt]);
  assert.deepEqual(pending.rows,[{reference,status:"PENDING"}]);
  return attempt;
}
async function qualify(page,pool,browser,password) {
  const single=await submit(page,1);
  console.log("Two concurrent HTTP writes, one individual receipt after disconnect");
  const group=await submit(page,2);
  const ids=[...single.receipt,...group.receipt].map(r=>r.applicationId).sort();
  const paid=await pool.query(`select a.id,a.reference,count(t.id)::int charges,sum(abs(t.amount))::int amount
    from visa_os_preview.applications a left join visa_os_preview.wallet_transactions t
    on t.application_id=a.id and t.type='APPLICATION_CHARGE' group by a.id order by a.id`);
  assert.deepEqual(paid.rows.map(r=>r.id),ids);
  assert.equal(new Set(paid.rows.map(r=>r.reference)).size,3);
  assert.ok(paid.rows.every(r=>r.charges===1 && r.amount===80));
  for(const member of group.receipt)assert.ok(paid.rows.some(r=>r.id===member.applicationId && r.reference===member.reference));
  assert.equal((await pool.query("select count(*)::int n from visa_os_preview.documents")).rows[0].n,6);
  console.log("Three unique cases, three exact charges and six documents");
  await message(page,pool,single.receipt[0].applicationId);
  console.log("Double click and lost confirmation, one message and one audit record");
  const proof=await transfer(page,pool);
  const balances=await pool.query(`select balance::int from visa_os_preview.agencies order by legal_name`);
  assert.deepEqual(balances.rows.map(r=>r.balance),[760,1000]);
  console.log("One pending transfer after disconnect, both balances reconciled");
  const adminScope=await page.evaluate(()=>live.scope);
  const agent=await openPortal(browser,"a-user@test.example",password);
  const agentResult=await agent.page.evaluate(async ({attempt,proof,group,adminScope})=>{
    const denied=async run=>{try{await run();return false;}catch(error){return error.status;}};
    const stale=await fetch("/api/session",{headers:{"x-panorama-scope":adminScope}});
    const other=await operation("requestReceipt",{attempt});
    return [stale.status, !live.me.admin,other.applicationId,
      await denied(()=>operation("topupReceipt",{attempt:proof})),
      await denied(()=>operation("parts",{parts:["finance"]})),
      await denied(()=>jsonPost(agencyGroups,{action:"receipt",id:group}))];
  },{attempt:single.attempt,group:group.attempt,proof,adminScope});
  assert.deepEqual(agentResult,[409,true,null,403,403,409]);
  assert.deepEqual(agent.faults,[]);
  const other=await openPortal(browser,"b-admin@test.example",password);
  assert.deepEqual(await other.page.evaluate(async ({attempt,group,proof})=>[
    live.cases.length,(await operation("requestReceipt",{attempt})).applicationId,
    (await jsonPost(agencyGroups,{action:"receipt",id:group})).applications,
    (await operation("topupReceipt",{attempt:proof})).reference
  ],{attempt:single.attempt,group:group.attempt,proof}),[0,null,null,null]);
  assert.deepEqual(other.faults,[]);
  console.log("Stale workspace, role limits and second-agency isolation verified");
  return proof;
}
async function staffCredit(browser,pool,secret,totp,attempt) {
  const {page,faults}=await openPortal(browser,"admin@test.example",secret,totp);
  const billing=await page.goto("/admin/billing");
  assert.equal(billing.status(),200);
  const request=(await pool.query("select id,reference from visa_os_preview.wallet_topup_requests where idempotency_key=$1",[attempt])).rows[0];
  await page.getByText(request.reference,{exact:false}).first().waitFor();
  // Even an authenticated staff cookie must not authorize a foreign origin.
  const foreign=await page.request.post(origin+"/api/admin/topup-decision",{
    maxRedirects:0,headers:{origin:"https://example.invalid"},data:{requestId:request.id,decision:"CREDIT",amount:250},
  });
  assert.equal(foreign.status(),403);
  await foreign.dispose();
  const result=await page.evaluate(async requestId=>{
    const url="/api/admin/topup-decision";
    const read=async()=> (await fetch(url+"?requestId="+requestId,{cache:"no-store",redirect:"error"})).json();
    const before=await read();
    const submit=async()=> (await fetch(url,{method:"POST",headers:{"content-type":"application/json"},
      redirect:"error",body:JSON.stringify({requestId,decision:"CREDIT",amount:250})})).status;
    const codes=await Promise.all([submit(),submit()]);
    const after=await read();
    return [before.status,codes.sort(),after.status,Number(after.amount),Number(after.balanceAfter),!!after.walletReference];
  },request.id);
  assert.deepEqual(result,["PENDING",[200,409],"PROCESSED",250,1010,true]);
  const paid=await pool.query(`select t.amount::int amount,t.balance_after::int balance,a.balance::int current_balance
    from visa_os_preview.wallet_topup_requests r join visa_os_preview.wallet_transactions t
      on r.wallet_transaction_id=t.id and r.agency_id=t.agency_id
    join visa_os_preview.agencies a on t.agency_id=a.id
    where r.id=$1 and t.type='CREDIT'`,[request.id]);
  assert.deepEqual(paid.rows,[{amount:250,balance:1010,current_balance:1010}]);
  const audits=await pool.query("select id from visa_os_preview.audit_logs where action='WALLET_TOPUP_PROCESSED' and entity_id=$1",[request.id]);
  assert.equal(audits.rowCount,1);
  const inbox=await pool.query(`select u.role from visa_os_preview.notifications n join visa_os_preview.users u on n.user_id=u.id
    where n.type='WALLET_TOPUP_DECIDED'`);
  assert.deepEqual(inbox.rows,[{role:"AGENCY_ADMIN"}]);
  assert.deepEqual(faults,[]);
  console.log("Staff MFA and billing, concurrent approvals, one credit, one audit and restricted notification");
}

main().then(()=>console.log("Panorama local browser checks passed")).catch(error=>{
  if(process.env.ESSAFARIA_MAIL_ROUTES==="1"){
    console.error(error.name, error.code||"",error.stack?.split("\n").filter(line=>line.trim().startsWith("at ")&&/(gmail-links|panorama-hardening)\.cjs/.test(line)).slice(0,4).join("\n"));
    process.exitCode=1;
    return;
  }
  console.error(error.name, error.code || "", String(error.message).replace(/postgres(?:ql)?:\/\/[^\s]+/gi,"[database]").slice(0,220),
    error.stack?.split("\n").filter(line=>line.includes("panorama-hardening.cjs")).slice(0,3).join("\n"));
  process.exitCode=1;
});
