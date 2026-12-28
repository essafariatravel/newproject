// Run in the disposable Vitest cluster with zz-teardown. Only the mail module
// sees a synthetic live configuration. No process-wide Vercel or DB override.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { suiteSetup } from "./helpers/global-state";
import { testConnectionString } from "./helpers/pg";
import { nextIp, registrationData, userByEmail } from "./helpers/fixtures";
import { db, pool } from "@/lib/db";
import { accountAccessTokens, accountRecoveryRequests, agencies, users } from "@/db/schema";
import { readMail } from "@/lib/visa-os-gmail/preview/read-mail.mjs";
import { activateAccount, approveRegistration, submitAgencyRegistration } from "@/lib/registrations";
import {
  issueAccessToken, RECOVERY_ACKNOWLEDGEMENT, RECOVERY_LIMIT_REACHED,
  requestAccountRecovery, resetAccountFromToken, resolveAccessToken,
} from "@/lib/account-recovery";

const sandbox = vi.hoisted(() => {
  vi.resetModules();
  const flags = {
    TRANSACTIONAL_EMAIL_PROVIDER: "gmail-api",
    VISA_OS_GMAIL_ACCESS: "1", VISA_OS_GMAIL_UPDATES: "1",
    VISA_OS_GMAIL_STAFF: "1", VISA_OS_GMAIL_REGISTRATIONS: "1",
  };
  const env = {
    ...flags, VERCEL_ENV: "production", DATABASE_SCHEMA: "visa_os", VERCEL_GIT_COMMIT_REF: "main",
    TRANSACTIONAL_EMAIL_APP_ORIGIN: "https://visa.essafariavoyages.com",
    VISA_OS_GMAIL_MODE: "transactional",
    VISA_OS_GMAIL_CLIENT_ID: "offline-client", VISA_OS_GMAIL_CLIENT_SECRET: "offline-secret",
    VISA_OS_GMAIL_REFRESH_TOKEN: "offline-refresh",
  };
  const state = { flags, env, tasks: [] as Array<() => Promise<void>>, raw: [] as string[], oauth: 0, blocked: 0 };
  // There is deliberately no fallback to the original fetch, even at import time.
  vi.stubGlobal("fetch", async (url: unknown, init?: RequestInit) => {
    if (init?.method === "POST" && init.redirect === "error" && init.cache === "no-store" && init.credentials === "omit") {
      const headers = new Headers(init.headers);
      if (url === "https://oauth2.googleapis.com/token" && init.body instanceof URLSearchParams &&
          init.body.get("client_id") === env.VISA_OS_GMAIL_CLIENT_ID &&
          init.body.get("client_secret") === env.VISA_OS_GMAIL_CLIENT_SECRET &&
          init.body.get("refresh_token") === env.VISA_OS_GMAIL_REFRESH_TOKEN &&
          init.body.get("grant_type") === "refresh_token") {
        state.oauth++;
        return Response.json({ token_type: "Bearer", access_token: "offline-access", expires_in: 3600,
          scope: "https://www.googleapis.com/auth/gmail.send" });
      }
      if (url === "https://gmail.googleapis.com/gmail/v1/users/info%40essafariavoyages.com/messages/send" &&
          headers.get("authorization") === "Bearer offline-access" && typeof init.body === "string") {
        const payload = JSON.parse(init.body);
        if (typeof payload.raw === "string" && Object.keys(payload).length === 1) {
          state.raw.push(payload.raw);
          return Response.json({ id: "offline_" + state.raw.length });
        }
      }
    }
    state.blocked++;
    throw new Error("UNEXPECTED_OFFLINE_REQUEST");
  });
  return state;
});
vi.mock("@/lib/visa-os-gmail/mail-runtime.mjs", () => ({ mailEnvironment: () => sandbox.env }));
vi.mock("next/server", async importOriginal => ({
  ...await importOriginal<typeof import("next/server")>(),
  after: (task: () => Promise<void>) => { sandbox.tasks.push(task); },
}));

if (process.env.DATABASE_URL !== testConnectionString() || process.env.DATABASE_SCHEMA !== "public" ||
    process.env.STORAGE_PROVIDER !== "db" || process.env.VERCEL || process.env.VERCEL_ENV ||
    process.env.ESSAFARIA_LOCAL_TEST_PG === "1") throw Error("DISPOSABLE_MAIL_TEST_ONLY");
suiteSetup();
beforeAll(async () => {
  const { rows } = await pool.query(`select current_database() = 'essafaria_test'
    and inet_server_port() = 5434 and inet_server_addr() in ('127.0.0.1'::inet, '::1'::inet)
    and current_setting('data_directory') like '%essafaria-test-pg-%' as local_only`);
  if (rows[0]?.local_only !== true) throw Error("EXPECTED_EMBEDDED_LOCAL_POSTGRES");
  await pool.query(readFileSync("src/lib/visa-os-gmail/limites/proposition.sql", "utf8"));
  for (const [key, value] of Object.entries(sandbox.flags)) vi.stubEnv(key, value);
});
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock("next/server");
  vi.doUnmock("@/lib/visa-os-gmail/mail-runtime.mjs");
  vi.resetModules();
});

function decode(raw: string) {
  const { headers, text, html, images } = readMail(raw);
  if (!headers || !text || !html || images.length < 2) throw Error("INVALID_MIME");
  expect(headers).toContain("From: ESSAFARIA VISA OS <notifications@essafariavoyages.com>");
  expect(headers).toContain("Reply-To: visa@essafariavoyages.com");
  expect(headers).toContain("Content-Type: multipart/alternative;");
  // The first alternative must still be the UTF-8 plain-text body.
  expect(Buffer.from(raw, "base64url").toString().includes("\r\nContent-Type: text/plain; charset=UTF-8\r\n")).toBe(true);
  expect(headers).not.toMatch(/^(?:Cc|Bcc|Content-Disposition):/im);
  const recipients = [...headers.matchAll(/^To: ([^\r\n]+)/gm)];
  expect(recipients).toHaveLength(1);
  const subject = [...headers.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)]
    .map(match => Buffer.from(match[1]!, "base64").toString()).join("");
  const actions = Array.from(html.matchAll(/\shref="([^"]*)"/gi), match => match[1]!);
  expect(actions).toEqual(text.match(/https?:\/\/\S+/g) ?? []);
  expect(text.endsWith("ESSAFARIA VISA OS")).toBe(true);
  expect(/Offline Sensitive|offline-secret|offline-refresh|offline-access|Preview-Only/.test(text + html)).toBe(false);
  return { to: recipients[0]![1]!, subject, text, html };
}

async function flush(expected: Record<string, string>) {
  // A business transaction must not perform synchronous mail I/O. Replay all
  // scheduled callbacks once to exercise the real PostgreSQL reservation lock.
  expect(sandbox.oauth).toBe(0);
  expect(sandbox.raw.length).toBe(0);
  const callbacks = sandbox.tasks.splice(0);
  await Promise.all(callbacks.flatMap(run => [run(), run()]));
  const messages = sandbox.raw.splice(0).map(decode);
  expect(sandbox.blocked).toBe(0);
  expect(sandbox.oauth).toBe(Object.keys(expected).length);
  sandbox.oauth = 0;
  expect(messages.map(m => m.to).sort()).toEqual(Object.keys(expected).sort());
  for (const message of messages) {
    expect(message.subject).toBe(expected[message.to] + " — ESSAFARIA VISA OS");
    if (!["Activez votre compte", "Réinitialisez votre mot de passe"].includes(expected[message.to]!)) {
      expect(/\/(activate|reset-access)\//.test(message.text + message.html)).toBe(false);
    }
  }
  return messages;
}

function accessToken(text: string, route: "activate" | "reset-access") {
  const links = text.split(/\r?\n/).filter(line => line.startsWith("https://"));
  expect(links.length).toBe(1);
  const prefix = "https://visa.essafariavoyages.com/" + route + "/";
  expect(links[0]!.startsWith(prefix)).toBe(true);
  const token = links[0]!.slice(prefix.length);
  expect(/^[A-Za-z0-9_-]{20,90}$/.test(token)).toBe(true);
  return token;
}

it("delivers registration, activation and recovery through actual committed events, templates and single-use MIME links", async () => {
  const initial = await pool.query("select count(*)::int as n from visa_os_mail.portal_send_reservations");
  const actor = await userByEmail("superadmin@test.example");
  const data = registrationData({ locale: "fr", legalName: "Offline Sensitive Agency" });
  const submit = () => submitAgencyRegistration({ data, files: [], ipAddress: nextIp() });
  const { id } = await submit();
  await flush({
    [data.email]: "Demande d’inscription reçue",
    [actor.email]: "Inscription à examiner", "admin@test.example": "Inscription à examiner",
    "agent@test.example": "Inscription à examiner", "accounting@test.example": "Inscription à examiner",
  });
  await expect(submit()).rejects.toMatchObject({ code: "DUPLICATE" });
  await flush({});

  const approval = await approveRegistration({ registrationId: id, actor });
  const [activation] = await flush({ [data.email]: "Activez votre compte" });
  expect((await approveRegistration({ registrationId: id, actor })).alreadyApproved).toBe(true);
  await flush({});
  const token = accessToken(activation!.text, "activate");
  const account = await activateAccount(token, "Preview-Only-Account-472!");
  expect(account.id).toBe(approval.adminUserId);
  await flush({ [data.email]: "Accès au portail activé" });
  await expect(activateAccount(token, "Preview-Only-Account-492!")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
  await flush({});

  let reset = "";
  for (const email of [data.email, ` ${data.email.toUpperCase()} `, data.email]) {
    const start = Date.now();
    expect(await requestAccountRecovery(email, nextIp())).toBe(RECOVERY_ACKNOWLEDGEMENT);
    const [recovery] = await flush({ [data.email]: "Réinitialisez votre mot de passe" });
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
  await flush({ [data.email]: "Mot de passe modifié" });
  expect(await resolveAccessToken(reset)).toBeNull();
  await expect(resetAccountFromToken(reset, "Preview-Only-Reset-864!")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
  await flush({});
  expect(sandbox.tasks.length).toBe(0);
  const { rows } = await pool.query("select count(*)::int as n from visa_os_mail.portal_send_reservations");
  expect(rows[0]?.n - initial.rows[0]?.n).toBe(11);
}, 30_000);

it("accepts only three concurrent recovery requests and skips superseded links before dispatch", async () => {
  const user = await userByEmail("a-admin@test.example");
  const results = await Promise.all(Array.from({ length: 6 }, (_, i) =>
    requestAccountRecovery(i % 2 ? user.email : user.email.toUpperCase(), nextIp())));
  expect(results.filter(r => r === RECOVERY_ACKNOWLEDGEMENT)).toHaveLength(3);
  expect(results.filter(r => r === RECOVERY_LIMIT_REACHED)).toHaveLength(3);
  // All six requests have completed before the queued Gmail callbacks run.
  // Only the most recent token should still match the account.
  const [message] = await flush({ [user.email]: "Réinitialisez votre mot de passe" });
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
  await flush({ [owner.email]: "Récupération d’accès à valider" });
  const [pending] = await db.select().from(accountRecoveryRequests).where(eq(accountRecoveryRequests.userId, staff.id));
  expect(pending?.status).toBe("PENDING");
  const start = Date.now();
  const issued = await issueAccessToken(owner, staff.id, "PASSWORD_RESET", pending!.id);
  expect(issued.expiresAt.getTime()).toBeGreaterThanOrEqual(start + 2 * 3_600_000);
  expect(issued.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 2 * 3_600_000);
  const [message] = await flush({ [staff.email]: "Réinitialisez votre mot de passe" });
  expect(accessToken(message!.text, "reset-access") === issued.token).toBe(true);
});
