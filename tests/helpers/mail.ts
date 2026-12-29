import {mailTarget} from "@/lib/visa-os-gmail/messages/links.mjs";
// Run in the disposable Vitest cluster with zz-teardown. Only the mail module
// sees a synthetic live configuration. No process-wide Vercel or DB override.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, vi } from "vitest";
import { suiteSetup } from "./global-state";
import { testConnectionString } from "./pg";
import { pool } from "@/lib/db";
import { readMail } from "@/lib/visa-os-gmail/preview/read-mail.mjs";
import { runMailWorker } from "@/lib/visa-os-gmail/worker";
import { randomBytes } from "node:crypto";
import {startMailPages,stopMailPages,verifyMailPages} from "./mail-pages";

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
    VISA_OS_GMAIL_MODE: "transactional", VISA_OS_GMAIL_QUEUE_KEY: "a".repeat(43),
    VISA_OS_GMAIL_CLIENT_ID: "offline-client", VISA_OS_GMAIL_CLIENT_SECRET: "offline-secret",
    VISA_OS_GMAIL_REFRESH_TOKEN: "offline-refresh",
  };
  const state = { flags, env, tasks: [] as Array<() => Promise<void>>, raw: [] as string[], oauth: 0, blocked: 0, mode:"ok", hook:null as null|(()=>Promise<void>) };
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
        if(state.hook){const fn=state.hook;state.hook=null;await fn();}
        if(state.mode==="oauth")throw Error("SIMULATED_OAUTH");
        return Response.json({ token_type: "Bearer", access_token: "offline-access", expires_in: 3600,
          scope: "https://www.googleapis.com/auth/gmail.send" });
      }
      if (url === "https://gmail.googleapis.com/gmail/v1/users/info%40essafariavoyages.com/messages/send" &&
          headers.get("authorization") === "Bearer offline-access" && typeof init.body === "string") {
        const payload = JSON.parse(init.body);
        if (typeof payload.raw === "string" && Object.keys(payload).length === 1) {
          state.raw.push(payload.raw);
          if(state.mode==="lost")throw Error("SIMULATED_LOST_REPLY");
          if(state.mode==="refused")return Response.json({}, {status:400});
          if(state.mode==="limited")return Response.json({}, {status:429});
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
  await pool.query(readFileSync("src/lib/visa-os-gmail/limites/proposition.sql", "utf8"));
  await pool.query("update visa_os_mail.control set hold=false,reminders=true");
  await startMailPages();
  sandbox.env.VISA_OS_GMAIL_QUEUE_KEY=randomBytes(32).toString("base64url");
  for (const [key, value] of Object.entries(sandbox.flags)) vi.stubEnv(key, value);
});
afterAll(async () => {
  await stopMailPages();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock("next/server");
  vi.doUnmock("@/lib/visa-os-gmail/mail-runtime.mjs");
  vi.resetModules();
});

export {sandbox};
export function decode(raw:string) {
  const {headers,text,html,images}=readMail(raw);
  expect(Boolean(text&&html&&images.length>=2)).toBe(true);
  expect(headers.includes("From: ESSAFARIA VISA OS <partenaires@essafariavoyages.com>")).toBe(true);
  expect(headers.includes("Reply-To: visa@essafariavoyages.com")).toBe(true);
  expect(headers.includes("Content-Type: multipart/alternative;")).toBe(true);
  expect(Buffer.from(raw,"base64url").toString().includes("\r\nContent-Type: text/plain; charset=UTF-8\r\n")).toBe(true);
  expect(/^(?:Cc|Bcc|Content-Disposition):/im.test(headers)).toBe(false);
  const dispatch=/^X-ESSAFARIA-Dispatch: ([0-9a-f-]{36})\r?$/m.exec(headers)?.[1];
  expect(Boolean(dispatch)&&!text.includes(dispatch!)&&!html.includes(dispatch!)).toBe(true);
  const recipients=[...headers.matchAll(/^To: ([^\r\n]+)/gm)];
  expect(recipients.length).toBe(1);
  const subject=[...headers.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)].map(m=>Buffer.from(m[1]!,"base64").toString()).join("");
  const url=/\shref="([^"]*)"/i.exec(html)?.[1]?.replaceAll('&amp;','&')??"";
  expect(!url||text.includes(url.replace(/^mailto:/,""))).toBe(true);
  expect(!url||url.startsWith("https://preview.example.invalid/")||url==="mailto:visa@essafariavoyages.com").toBe(true);
  expect(/Offline Sensitive|offline-secret|offline-refresh|offline-access|Preview-Only|PRIVATE_MARKER|visa\.essafariavoyages\.com\/|data:image/.test(text+html+subject)).toBe(false);
  const path=url.startsWith("https://preview.example.invalid/ouvrir/")?new URL(url).pathname:null;
  const resolved=path?mailTarget(path.slice(8)):null;
  if(path)expect(Boolean(resolved)).toBe(true);
  return {dispatch:dispatch!,to:recipients[0]![1]!, subject,text,html,entry:path,url:resolved?"https://preview.example.invalid"+resolved:url,count:images.length};
}

export async function drain(times=2){
  const tasks=sandbox.tasks.splice(0);
  await Promise.all(tasks.flatMap(fn=>Array.from({length:times},()=>fn())));
}

export async function flush(expected:Record<string,string>|[string,string][],oauth?:number){
  expect(sandbox.oauth).toBe(0);
  expect(sandbox.raw.length).toBe(0);
  const wanted=Array.isArray(expected)?expected:Object.entries(expected);
  await drain();
  // A restarted scheduler can claim due jobs even without any callback.
  await runMailWorker(true);
  const messages=sandbox.raw.splice(0).map(decode);
  expect(sandbox.blocked).toBe(0);
  const total=sandbox.oauth;
  sandbox.oauth=0;
  expect(total).toBe(oauth??wanted.length);
  expect(messages.length).toBe(wanted.length);
  const got=messages.map(m=>m.to+"\n"+m.subject).sort();
  expect(JSON.stringify(got)===JSON.stringify(wanted.map(([to,subject])=>to+"\n"+subject).sort())).toBe(true);
  await verifyMailPages(messages);
  return messages;
}
export function accessToken(text:string,route:"activate"|"reset-access"){
  const url=text.match(/https?:\/\/\S+/)?.[0]??"";
  const prefix="https://preview.example.invalid/"+route+"/";
  expect(url.startsWith(prefix)).toBe(true);
  const token=url.slice(prefix.length);
  expect(/^[\w-]{43}$/.test(token)).toBe(true);
  return token;
}
export function containsBoth(m:ReturnType<typeof decode>,...parts:string[]){
  for(const fact of parts)expect(m.text.includes(fact)&&m.html.includes(fact)).toBe(true);
}
