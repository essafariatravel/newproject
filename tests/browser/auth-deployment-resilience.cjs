// Build both revisions with distinct NEXT_DEPLOYMENT_ID values first.
// Run from the candidate checkout with node --import tsx. Loopback only.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const EmbeddedPostgres = require('embedded-postgres').default;
const { Pool } = require('pg');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { generate, generateSecret } = require('otplib');
const { applyMigrations } = require('../../scripts/lib/migrations.ts');
const { hashPassword } = require('../../src/lib/crypto.ts');
const { encryptMfaSecret } = require('../../src/lib/mfa-crypto.ts');

const baseline = process.env.AUTH_QA_BASELINE_DIR;
const origin = 'http://127.0.0.1:3196';
const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:54438/essafaria_release_qa';
const password = randomBytes(24).toString('hex');
const encryptionKey = randomBytes(32).toString('base64');
const widget = `window.turnstile = {
  render(el, options) { this.options = options; this.reset(); return 'widget'; },
  reset() {
    const opts = this.options;
    setTimeout(() => opts.callback('local-qa.' + btoa(JSON.stringify({
      hostname: location.hostname, action: opts.action, challenge_ts: new Date().toISOString(),
      nonce: crypto.randomUUID(), outcome: 'valid'
    })).replace(/=/g, '')), 25);
  },
  remove() {}
};`;

async function main() {
  assert.ok(baseline && !process.env.VERCEL, 'Provide an isolated baseline checkout. Local execution only.');
  const directory = mkdtempSync(path.join(os.tmpdir(), 'essafaria-release-qa-'));
  const postgres = new EmbeddedPostgres({ databaseDir: directory, port: 54438, user: 'postgres', password: 'postgres', persistent: true });
  const servers = [];
  let pool, browser, edge;
  let upstream = 3194;
  const logs = [];
  const started = () => new Promise(resolve => setTimeout(resolve, 300));
  const env = {
    ...process.env, DATABASE_URL: databaseUrl, DATABASE_SCHEMA: 'public', STORAGE_PROVIDER: 'db',
    TRANSACTIONAL_EMAIL_PROVIDER: 'disabled', MFA_ENCRYPTION_KEY: encryptionKey,
    AUTH_LOGIN_COUNTER_SECRET: randomBytes(32).toString('base64url'),
    TURNSTILE_MODE: 'managed', TURNSTILE_SITE_KEY: 'synthetic_browser_site_key',
    TURNSTILE_SECRET: 'synthetic_browser_secret', TURNSTILE_HOSTNAMES: '127.0.0.1',
    NODE_OPTIONS: `--require "${path.join(__dirname, 'turnstile-siteverify.cjs')}"`,
  };
  try {
    await postgres.initialise();
    await postgres.start();
    await postgres.createDatabase('essafaria_release_qa');
    pool = new Pool({ connectionString: databaseUrl });
    await pool.query('create role anon nologin; create role authenticated nologin');
    await applyMigrations(pool, path.join(process.cwd(), 'migrations'));
    const agencyId = (await pool.query("insert into agencies(legal_name,trading_name,email) values('Synthetic QA','Synthetic QA','agency@example.test') returning id")).rows[0].id;
    const actors = [
      { email: 'owner@example.test', role: 'SUPER_ADMIN', secret: generateSecret() },
      { email: 'staff@example.test', role: 'ADMIN', secret: generateSecret() },
      { email: 'agent@example.test', role: 'AGENCY_USER', agency: agencyId },
    ];
    const hash = await hashPassword(password);
    for (const actor of actors) {
      const user = (await pool.query('insert into users(email,name,role,password_hash,agency_id) values($1,$2,$3,$4,$5) returning id',
        [actor.email, actor.role, actor.role, hash, actor.agency])).rows[0];
      actor.id = user.id;
      if (actor.secret) {
        await pool.query("insert into mfa_credentials(user_id,encrypted_secret,enrollment_expires_at,confirmed_at) values($1,$2,now()+interval '1 hour',now())",
          [actor.id, encryptMfaSecret(actor.secret, actor.id, encryptionKey)]);
      }
    }
    const record = (await pool.query(`insert into agency_registrations(reference,legal_name,phone,email,
      contact_first_name,contact_last_name,contact_email,contact_phone,business_type,terms_accepted,privacy_acknowledged,info_confirmed,legal_consent_versions)
      values('REG-QA','Synthetic Registration','+213555123450','registration@example.test','QA','Synthetic',
      'registration@example.test','+213555123450','TRAVEL_AGENCY',true,true,true,'{}'::jsonb) returning id`)).rows[0].id;

    for (const [cwd, port, deployment] of [[baseline, 3194, 'baseline-local'], [process.cwd(), 3195, 'resilience-local']]) {
      const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
        { cwd, env: { ...env, NEXT_DEPLOYMENT_ID: deployment }, stdio: ['ignore', 'pipe', 'pipe'] });
      servers.push(server);
      for (const stream of [server.stdout, server.stderr]) stream.on('data', chunk => logs.push(chunk.toString()));
      for (let i = 0; i < 60; i++) {
        try { if ((await fetch(`http://127.0.0.1:${port}/login`)).ok) break; } catch {}
        assert.ok(i < 59 && server.exitCode === null, 'Local production build did not become ready');
        await started();
      }
    }

    edge = http.createServer((incoming, outgoing) => {
      const proxy = http.request({
        hostname: '127.0.0.1', port: upstream, path: incoming.url,
        method: incoming.method, headers: { ...incoming.headers, 'x-forwarded-host': incoming.headers.host },
      }, response => {
        outgoing.writeHead(response.statusCode, response.headers);
        response.pipe(outgoing);
      });
      proxy.on('error', () => outgoing.writeHead(502).end());
      incoming.pipe(proxy);
    });
    await new Promise(resolve => edge.listen(3196, '127.0.0.1', resolve));
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || '/usr/bin/chromium' });
    const newPage = async () => {
      const ctx = await browser.newContext();
      await ctx.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.hostname === 'challenges.cloudflare.com') return route.fulfill({ contentType: 'application/javascript', body: widget });
        return url.origin === origin ? route.continue() : route.abort();
      });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15_000);
      page.setDefaultNavigationTimeout(15_000);
      return page;
    };
    async function prepareLogin(page, email) {
      await page.goto(origin + '/login');
      await page.waitForFunction(() => Boolean(document.querySelector('[name="cf-turnstile-response"]')?.value));
      await page.locator('[name="identifier"]').fill(email);
      await page.locator('[name="password"]').fill(password);
    }
    function submitLogin(page) {
      return page.locator('.login-form button[type=submit]').click();
    }
    async function finishMfa(page, actor) {
      await page.waitForURL('**/mfa');
      const blocked = await page.request.get(origin + '/admin/registrations', { maxRedirects: 0 });
      assert.equal(blocked.status(), 307);
      await page.locator('#mfa-code').fill(await generate({ secret: actor.secret }));
      await page.locator('form:has(#mfa-code) button').click();
      await page.waitForURL('**/admin');
    }

    const staleLogin = await newPage();
    await prepareLogin(staleLogin, actors[2].email);
    assert.match(await (await staleLogin.request.get(origin + '/login')).text(), /data-dpl-id="baseline-local"/);

    const oldStaff = await newPage();
    await prepareLogin(oldStaff, actors[1].email);
    await submitLogin(oldStaff);
    await finishMfa(oldStaff, actors[1]);
    await oldStaff.goto(origin + '/admin/registrations');
    const staleDetail = await oldStaff.context().newPage();
    staleDetail.setDefaultTimeout(10_000);
    const oldDetail = await staleDetail.goto(origin + '/admin/registrations/' + record);
    assert.equal(oldDetail.status(), 200, 'Baseline registration detail HTTP');
    await staleDetail.getByRole('heading', { name: 'Synthetic Registration', exact: true }).waitFor();
    const oldDecision = staleDetail.locator('form:has(input[name=id])').filter({ has: staleDetail.getByRole('button', { name: 'Start review' }) });
    await oldDecision.waitFor();
    console.log('QA: baseline login, MFA and registration detail loaded');

    await pool.query('update agency_registrations set legal_consent_versions = null where id=$1', [record]);
    upstream = 3195;
    await submitLogin(staleLogin);
    await staleLogin.waitForURL('**/login?refresh=deployment');
    assert.match(await (await staleLogin.request.get(origin + '/login')).text(), /data-dpl-id="resilience-local"/);
    assert.equal(await staleLogin.locator('[name=password]').inputValue(), '');
    assert.equal((await pool.query('select count(*)::int count from sessions where user_id=$1', [actors[2].id])).rows[0].count, 0);

    await oldStaff.locator('form:has(input[name="locale"][value="fr"])').first().evaluate(form => form.requestSubmit());
    await oldStaff.waitForURL('**/admin/registrations?refresh=deployment');
    await oldStaff.getByText('The page was updated.', { exact: false }).waitFor();
    console.log('QA: legacy login and registration queue recovered');
    await oldDecision.evaluate(form => form.requestSubmit());
    await staleDetail.waitForURL('**/admin/registrations/*?refresh=deployment');
    assert.equal((await pool.query('select status from agency_registrations where id=$1', [record])).rows[0].status, 'PENDING');

    console.log('QA: legacy decision did not mutate the registration');
    const startPath = '/api/admin/registrations/v1/start';
    await staleDetail.locator(`form[action="${startPath}"] button`).click();
    await staleDetail.waitForURL(url => url.searchParams.has('ok'));
    assert.equal((await pool.query('select status from agency_registrations where id=$1', [record])).rows[0].status, 'UNDER_REVIEW');

    await staleDetail.locator('#review-purpose').fill('Please provide the synthetic registration document.');
    await staleDetail.locator('form:has(#review-purpose) input[type=checkbox]').first().check();
    await staleDetail.getByRole('button', { name: 'Generate secure upload link' }).click();
    await staleDetail.locator('code').filter({ hasText: '/agency/verification/' }).waitFor();
    assert.equal((await pool.query('select count(*)::int count from agency_registration_requests where registration_id=$1', [record])).rows[0].count, 1);

    console.log('QA: versioned registration review and document link succeeded');
    const owner = await newPage();
    await prepareLogin(owner, actors[0].email);
    await submitLogin(owner);
    await owner.waitForURL('**/mfa');
    await owner.goto(origin + '/login');
    await finishMfa(owner, actors[0]);
    assert.equal((await owner.goto(origin + '/admin/registrations/' + record)).status(), 200);

    await prepareLogin(staleLogin, actors[2].email);
    await submitLogin(staleLogin);
    await staleLogin.waitForURL('**/portal');
    assert.equal((await staleLogin.request.post(origin + startPath, {
      headers: { Origin: origin }, form: { id: record }, maxRedirects: 0,
    })).status(), 403);

    // A stable v1 form still works across different build identities.
    const version = await staleLogin.request.get(origin + '/api/runtime/version');
    assert.equal((await version.json()).deployment, 'resilience-local');
    const source = await newPage();
    await source.route('**/api/runtime/version', route => route.fulfill({ json: { deployment: 'future-build' } }));
    await source.goto(origin + '/login');
    await source.waitForFunction(() => Boolean(window.turnstile));
    await source.evaluate(() => window.dispatchEvent(new Event('focus')));
    await source.getByRole('button', { name: 'Reload page' }).waitFor();
    assert.ok(logs.join('').includes('"event_name":"deployment.action_recovery"'));
    assert.ok(!logs.join('').includes(password), 'Runtime logs must exclude the synthetic password');
    assert.ok(actors.every(actor => !actor.secret || !logs.join('').includes(actor.secret)), 'Runtime logs must exclude MFA secrets');
    console.log('PASS: old login and registrations tabs recovered without replay, Staff and Super Admin completed MFA, Agency User accessed portal and was denied admin mutation, release probe detected drift.');
  } finally {
    await browser?.close();
    edge?.close();
    await Promise.all(servers.map(server => server.exitCode !== null ? Promise.resolve() : new Promise(resolve => {
      server.once('exit', resolve);
      server.kill('SIGTERM');
    })));
    await pool?.end();
    await postgres.stop().catch(() => {});
    rmSync(directory, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
