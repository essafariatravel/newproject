import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

const script = readFileSync("scripts/integrations/vfs-china-gmail-apps-script.js", "utf8");
const origin = "https://newproject-git-feature-vfs-c-72c740-essafaria-travel-s-projects.vercel.app";
const route = "/api/integrations/vfs-china/mail";
const readyRoute = route + "/ready";
const identityHeader = "x-vercel-trusted-oidc-idp-token";
const syntheticIdentityToken = "synthetic.identity.fixture";
const syntheticKey = "SYNTHETIC_TEST_KEY_".repeat(4);
const hour = 3600_000;
const baseTime = Date.parse("2026-11-28T10:00:00.000Z");
const headerFixture = [
  "Received: from example.invalid by mx.google.com with ESMTPS;",
  "Authentication-Results: mx.google.com;",
  "  dkim=pass header.d=visaforchina.org;",
  "  dmarc=pass (p=reject) header.from=visaforchina.org",
].join("\r\n");
const pdfFixture = Uint8Array.from(Buffer.from("%PDF-1.4\nSynthetic unit fixture.\n" + " ".repeat(100)));

type Fixture = { id: string; at: number };
type Request = {
  gmailMessageId: string; from: string; recipients: string[]; gmailDmarcVerified: boolean; pdfFilename: string;
  previewDryRun: boolean; subject: string; body: string; certificateText: string; pdfBase64: string;
};
type FetchOptions = {
  method: string;
  payload?: string;
  headers: Record<string, string>;
  followRedirects: boolean;
};
type Stats = {
  processed: number; completed: number; offline: number; review: number;
  matchedDryRun: number; error: number; cleanupError: number;
  transport: string; transportHttpStatus: number | null;
};

function message(id: string, at = baseTime - 60_000) {
  return { id: "testMessage_" + id, at };
}

function harness(options: {
  destination?: string;
  pilot?: boolean;
  threads?: Fixture[][];
  reply?: (request: Request) => string;
  sender?: string;
  recipients?: string;
  subject?: string;
  raw?: string;
  body?: string;
  bytes?: Uint8Array;
  pdfNames?: string[];
  certificateText?: string;
  driveError?: "create" | "read" | "remove";
  metadataDelay?: number;
  conversionDelay?: number;
  locked?: boolean;
  failOutcomeSaveOnce?: boolean;
  identityToken?: string | null;
  identityError?: boolean;
  health?: { status: number; body?: string };
  healthDelay?: number;
  healthError?: boolean;
  postStatus?: number;
  postError?: (request: Request) => { status: number; body: string; contentType: string } | undefined;
} = {}) {
  const properties = new Map<string, string>([
    ["VISA_OS_URL", options.destination ?? origin],
    ["VFS_CHINA_MAIL_HMAC_SECRET", syntheticKey],
  ]);
  const stats: Stats[] = [];
  const logs: string[] = [];
  const sent: Request[] = [];
  const fetches: { url: string; req: FetchOptions }[] = [];
  const events: string[] = [];
  const searches: number[] = [];
  let now = baseTime;
  let conversions = 0;
  let attachmentReads = 0;
  let removals = 0;
  let releases = 0;
  let uuidCalls = 0;
  let failOutcomeSave = options.failOutcomeSaveOnce;
  const settings = {
    getProperty: (key: string) => properties.get(key) ?? null,
    getProperties: () => Object.fromEntries(properties),
    setProperty: (key: string, value: string) => {
      events.push("state");
      if (key.startsWith("vfs:") && failOutcomeSave) {
        failOutcomeSave = false;
        throw new Error("SENSITIVE_PROVIDER_ERROR");
      }
      properties.set(key, value);
    },
    deleteProperty: (key: string) => {
      events.push("state");
      properties.delete(key);
    },
  };
  let threads = options.threads ?? [[message("a")]];
  const makeMessage = (fixture: Fixture) => ({
    getDate: () => {
      now += options.metadataDelay ?? 0;
      return new Date(fixture.at);
    },
    getId: () => fixture.id,
    getFrom: () => options.sender ?? "VFS <service@visaforchina.org>",
    getTo: () => options.recipients ?? "visa@essafariavoyages.com",
    getSubject: () => options.subject ?? "Online review completed / 线上审核完成",
    getRawContent: () => options.raw ?? headerFixture + "\r\n\r\nSynthetic body",
    getPlainBody: () => options.body ?? "Your Application ALG123456789000 has completed the online review",
    getAttachments: () => {
      attachmentReads++;
      return (options.pdfNames ?? ["ALG123456789000.pdf"]).map((name) => ({
        getContentType: () => "application/pdf",
        getName: () => name,
        getSize: () => (options.bytes ?? pdfFixture).length,
        getBytes: () => Array.from(options.bytes ?? pdfFixture),
      }));
    },
  });
  const context = createContext({
    GmailApp: {
      getMessageById: (id: string) => {
        events.push("by-id");
        const found = threads.flat().find(m => m.id === id);
        return found ? makeMessage(found) : null;
      },
      search: (query: string, start: number, limit: number) => {
        expect(limit).toBeGreaterThan(0);
        expect(limit).toBeLessThanOrEqual(25);
        searches.push(start);
        events.push("gmail");
        const after = Number(query.match(/\bafter:(\d+)/)?.[1] ?? 0) * 1000;
        const before = Number(query.match(/\bbefore:(\d+)/)?.[1] ?? Number.MAX_SAFE_INTEGER) * 1000;
        // Gmail returns a conversation if a message matches, and getMessages()
        // returns the whole conversation, including messages outside the window.
        return threads
          .filter((thread) => thread.length === 0 || thread.some((m) => after <= m.at && m.at < before))
          .slice(start, start + limit)
          .map((thread) => ({ getMessages: () => thread.map(makeMessage) }));
      },
    },
    LockService: { getScriptLock: () => ({
      tryLock: () => !options.locked, releaseLock: () => { releases++; },
    }) },
    PropertiesService: { getScriptProperties: () => settings },
    Date: class extends Date { static override now() { return now; } },
    console: { log: (value: string) => {
      logs.push(value);
      if (value.startsWith("VFS China sweep summary ")) {
        stats.push(JSON.parse(value.slice("VFS China sweep summary ".length)) as Stats);
      }
    } },
    ScriptApp: { getIdentityToken: () => {
      events.push("identity");
      if (options.identityError) throw new Error("SENSITIVE_PROVIDER_ERROR");
      return options.identityToken === undefined ? syntheticIdentityToken : options.identityToken;
    } },
    Drive: { Files: {
      create: () => {
        conversions++;
        events.push("drive");
        if (options.driveError === "create") throw new Error("SENSITIVE_PROVIDER_ERROR");
        now += options.conversionDelay ?? 0;
        return { id: "temporary-test-doc" };
      },
      remove: (id: string) => {
        expect(id).toBe("temporary-test-doc");
        removals++;
        if (options.driveError === "remove") throw new Error("SENSITIVE_PROVIDER_ERROR");
      },
    } },
    DocumentApp: { openById: () => {
      if (options.driveError === "read") throw new Error("SENSITIVE_PROVIDER_ERROR");
      return { getBody: () => ({
        getText: () => options.certificateText ?? "SYNTHETIC CERTIFICATE TEXT FOR THE OFFLINE VM FIXTURE",
      }) };
    } },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" },
      computeDigest: (algorithm: string, bytes: number[]) =>
        Array.from(createHash(algorithm).update(Buffer.from(bytes)).digest()),
      getUuid: () => "00000000-0000-4000-8000-" + String(++uuidCalls).padStart(12, "0"),
      base64Encode: (value: number[]) => Buffer.from(value).toString("base64"),
      newBlob: (text: string) => ({ getBytes: () => Array.from(Buffer.from(text)) }),
      computeHmacSha256Signature: (content: string, secret: string) =>
        Array.from(createHmac("sha256", secret).update(content).digest()),
      sleep: (ms: number) => { now += ms; },
    },
    UrlFetchApp: { fetch: (url: string, req: FetchOptions) => {
      fetches.push({ url, req });
      if (options.pilot) {
        expect(req.followRedirects).toBe(false);
        const path = req.method === "get" ? readyRoute : route;
        expect(url).toBe(pilotOrigin + path);
        expect(req.headers.Authorization).toBe("Bearer " + syntheticIdentityToken);
        expect(req.headers).not.toHaveProperty(identityHeader);
        const data = ["vfs-pilot-v1", scopeDigest, req.headers["x-vfs-timestamp"], req.method.toUpperCase(),
          path, Buffer.from(req.payload ?? "").toString("base64")].join("\n");
        expect(req.headers["x-vfs-pilot"]).toBe(scopeDigest);
        expect(req.headers["x-vfs-signature"]).toBe(createHmac("sha256", pilotKey).update(data).digest("hex"));
        events.push(req.method);
        if (req.method === "get") return {
          getResponseCode: () => options.health?.status ?? 200, getContentText: () => options.health?.body,
        };
        const input = JSON.parse(req.payload!) as Request;
        sent.push(input);
        return { getResponseCode: () => options.postStatus ?? 200,
          getContentText: () => JSON.stringify({ outcome: options.reply?.(input) ?? "MATCHED_DRY_RUN" }) };
      }
      if (url === origin + readyRoute) {
        events.push("health");
        if (options.healthError) throw new Error("SENSITIVE_PROVIDER_ERROR");
        now += options.healthDelay ?? 0;
        return {
          getResponseCode: () => options.health?.status ?? 200,
          getContentText: () => options.health?.body ??
            JSON.stringify({ status: "healthy", environment: "preview", automaticDecision: false }),
        };
      }
      events.push("post");
      expect(url).toBe(origin + route);
      expect(req.followRedirects).toBe(false);
      expect(req.method).toBe("post");
      expect(req.headers).not.toHaveProperty("x-vercel-protection-bypass");
      const signed = req.headers["x-vfs-timestamp"] + "\nPOST\n" + route + "\n" +
        Buffer.from(req.payload ?? "").toString("base64");
      expect(req.headers["x-vfs-signature"]).toBe(createHmac("sha256", syntheticKey).update(signed).digest("hex"));
      const input = JSON.parse(req.payload ?? "") as Request;
      sent.push(input);
      const error = options.postError?.(input);
      if (error) return {
        getResponseCode: () => error.status,
        getContentText: () => error.body,
        getHeaders: () => ({ "Content-Type": error.contentType }),
      };
      const outcome = options.reply?.(input) ?? "IGNORED_OFFLINE";
      return { getResponseCode: () => options.postStatus ?? 200, getContentText: () => JSON.stringify({ outcome }) };
    } },
  });
  runInContext(script, context);
  return {
    properties, sent, searches, logs, stats, fetches, events,
    execute: () => runInContext("runVfsChinaSweep()", context),
    preflight: () => runInContext("runVfsChinaPreflight()", context),
    transportCheck: () => runInContext("runVfsChinaTransportCheck()", context),
    hmacProbe: () => runInContext("runVfsChinaMailHmacProbe()", context),
    syntheticAcceptance: () => runInContext("runVfsChinaSyntheticAcceptance()", context),
    postTo: (destination: string, path = route) => {
      const post = runInContext("hmacPost_", context) as (
        path: string, input: object, origin: string, secret: string, identityToken: string,
      ) => unknown;
      return post(path, {}, destination, syntheticKey, syntheticIdentityToken);
    },
    checkFields: () => runInContext("runVfsChinaFieldsCheck()", context),
    advance: (ms: number) => { now += ms; },
    addNewestThread: (id: string) => { threads = [[message(id, now - 1000)], ...threads]; },
    setThreads: (newThreads: Fixture[][]) => { threads = newThreads; },
    metrics: () => ({ conversions, attachmentReads, removals, releases }),
  };
}

describe("VFS China Gmail runner — Preview safety and progress", () => {
  it("requires the authenticated Preview readiness check before touching Gmail, Drive or state", () => {
    const run = harness();
    run.execute();
    expect(run.events).toEqual(["identity", "health", "gmail", "drive", "post", "state", "state"]);
    expect(run.fetches.map((entry) => entry.url)).toEqual([origin + readyRoute, origin + route]);
    const [get, post] = run.fetches;
    expect(get?.req).toMatchObject({ method: "get", followRedirects: false });
    expect(get?.req).not.toHaveProperty("payload");
    expect(get?.req.headers).toEqual({ [identityHeader]: syntheticIdentityToken });
    expect(post?.req).toMatchObject({
      method: "post", followRedirects: false,
      headers: { [identityHeader]: syntheticIdentityToken },
    });
    expect(run.sent.at(-1)?.previewDryRun).toBe(true);
    expect(run.stats.at(-1)).toMatchObject({ transport: "READY", transportHttpStatus: 200 });
    expect(run.logs.join()).not.toContain(syntheticIdentityToken);
  });

  it.each([
    [null, false],
    ["invalid\nheader", false],
    [null, true],
  ] as const)("stops before network and Gmail when no usable script identity is available (%s, %s)", (identityToken, identityError) => {
    const run = harness({ identityToken, identityError });
    expect(run.execute).toThrow(/IDENTITY_UNAVAILABLE/);
    expect(run.events).toEqual(["identity"]);
    expect(run.stats.at(-1)).toMatchObject({ processed: 0, error: 1, transport: "IDENTITY_UNAVAILABLE" });
    expect(run.logs.join()).not.toMatch(/SENSITIVE_PROVIDER_ERROR|invalid/);
  });

  it.each([
    [302, "REDIRECT"],
    [401, "ACCESS_DENIED"],
    [403, "ACCESS_DENIED"],
    [503, "HTTP_ERROR"],
  ] as const)("stops after readiness HTTP %s without processing or updating state", (status, transport) => {
    const run = harness({ health: { status, body: "SENSITIVE_PROVIDER_ERROR" } });
    expect(run.execute).toThrow(transport);
    expect(run.events).toEqual(["identity", "health"]);
    expect(run.stats.at(-1)).toMatchObject({ processed: 0, error: 1, transport, transportHttpStatus: status });
    expect(run.logs.join()).not.toMatch(/SENSITIVE_PROVIDER_ERROR|synthetic\.identity/);
  });

  it.each([
    [{ status: "healthy", environment: "production", automaticDecision: false }, "WRONG_ENVIRONMENT"],
    [{ status: "healthy", automaticDecision: false }, "WRONG_ENVIRONMENT"],
    [{ status: "unavailable", environment: "preview", automaticDecision: false }, "NOT_READY"],
    [{ status: "healthy", environment: "preview", automaticDecision: true }, "NOT_READY"],
    [{ status: "healthy", environment: "preview" }, "NOT_READY"],
    ["SENSITIVE_PROVIDER_ERROR", "INVALID_RESPONSE"],
  ] as const)("requires the expected readiness contract even after HTTP 200 (%j)", (body, transport) => {
    const run = harness({ health: { status: 200, body: typeof body === "string" ? body : JSON.stringify(body) } });
    expect(run.execute).toThrow(transport);
    expect(run.events).toEqual(["identity", "health"]);
    expect(run.stats.at(-1)).toMatchObject({ processed: 0, transport, transportHttpStatus: 200 });
    expect(run.logs.join()).not.toContain("SENSITIVE_PROVIDER_ERROR");
  });

  it("stops after a readiness network error or an exhausted time budget", () => {
    for (const [options, expected] of [
      [{ healthError: true }, "REQUEST_FAILED"],
      [{ healthDelay: 45_000 }, "DEADLINE_EXCEEDED"],
    ] as const) {
      const run = harness(options);
      expect(run.execute).toThrow(expected);
      expect(run.events).toEqual(["identity", "health"]);
      expect(run.stats.at(-1)).toMatchObject({ transport: expected, error: 1 });
      expect(run.logs.join()).not.toContain("SENSITIVE_PROVIDER_ERROR");
    }
  });

  it("keeps the failed POST outcome retryable if transport authorization is denied after readiness", () => {
    const run = harness({ postStatus: 403 });
    expect(run.execute).toThrow("ACCESS_DENIED");
    expect(run.events).toEqual(["identity", "health", "gmail", "drive", "post"]);
    expect(run.stats.at(-1)).toMatchObject({
      processed: 1, completed: 0, error: 1, transport: "ACCESS_DENIED", transportHttpStatus: 403,
    });
  });

  it("continues to the next certificate after a signed POST receives the application validation error", () => {
    const first = message("a");
    const second = message("b");
    const run = harness({
      threads: [[first], [second]],
      postError: (request) => request.gmailMessageId === first.id
        ? { status: 400, body: '{"code":"VALIDATION"}', contentType: "application/json; charset=utf-8" }
        : undefined,
    });
    run.execute();
    expect(run.stats.at(-1)).toMatchObject({ processed: 1, review: 1, error: 0 });
    run.advance(hour);
    run.execute();
    expect(run.sent.map((request) => request.gmailMessageId)).toEqual([first.id, second.id]);
    expect(run.sent.every((request) => request.previewDryRun)).toBe(true);
    expect(run.stats.at(-1)).toMatchObject({ processed: 1, offline: 1, error: 0 });
    expect(run.logs.join()).not.toContain("VALIDATION");
  });

  it.each([
    [400, "text/html", '{"code":"VALIDATION"}'],
    [400, "application/json", '{"code":"UNAVAILABLE"}'],
    [400, "application/json", '{"code":"VALIDATION","detail":"SENSITIVE_PROVIDER_ERROR"}'],
    [400, "application/json", "SENSITIVE_PROVIDER_ERROR"],
    [503, "application/json", '{"code":"VALIDATION"}'],
  ] as const)("keeps other POST failures fail-closed (HTTP %s, %s, fixture %s)", (status, contentType, body) => {
    const run = harness({ postError: () => ({ status, contentType, body }) });
    expect(run.execute).toThrow("HTTP_ERROR");
    expect(run.events).toEqual(["identity", "health", "gmail", "drive", "post"]);
    expect(run.stats.at(-1)).toMatchObject({ review: 0, error: 1, transportHttpStatus: status });
    expect(run.logs.join()).not.toContain("SENSITIVE_PROVIDER_ERROR");
  });

  it("treats an approval reply as a protocol error during a dry run", () => {
    const run = harness({ reply: () => "APPROVED" });
    expect(run.execute).toThrow("UNEXPECTED_DECISION");
    expect(run.events).toEqual(["identity", "health", "gmail", "drive", "post"]);
    expect(run.stats.at(-1)).toMatchObject({ completed: 0, error: 1, transport: "UNEXPECTED_DECISION" });
  });

  it("checks transport manually using just one GET and aggregate output", () => {
    const run = harness();
    run.transportCheck();
    expect(run.events).toEqual(["identity", "health"]);
    expect(run.logs).toEqual(['VFS China transport check {"transport":"READY","transportHttpStatus":200}']);
    const denied = harness({ health: { status: 403, body: "SENSITIVE_PROVIDER_ERROR" } });
    denied.transportCheck();
    expect(denied.events).toEqual(["identity", "health"]);
    expect(denied.logs).toEqual(['VFS China transport check {"transport":"ACCESS_DENIED","transportHttpStatus":403}']);
  });

  it("keeps the manual HMAC probe Preview-only and on the same authenticated transport", () => {
    const run = harness({ reply: () => "REVIEW_REQUIRED" });
    run.hmacProbe();
    expect(run.events).toEqual(["identity", "health", "post"]);
    expect(run.sent.at(-1)?.previewDryRun).toBe(true);
    expect(run.fetches.map(({ req }) => req.headers[identityHeader]))
      .toEqual([syntheticIdentityToken, syntheticIdentityToken]);
    const unexpected = harness({ reply: () => "SENSITIVE_PROVIDER_ERROR" });
    expect(unexpected.hmacProbe).toThrow("Unexpected HMAC test outcome");
    expect(unexpected.logs.join()).not.toContain("SENSITIVE_PROVIDER_ERROR");
  });

  it("qualifies two coherent synthetic fixtures without accessing Gmail, Drive or sweep state", async () => {
    const run = harness({
      reply: (request) => request.pdfFilename === "ALGTEST20261122001.pdf" ? "MATCHED_DRY_RUN" : "IGNORED_OFFLINE",
    });
    run.syntheticAcceptance();
    expect(run.events).toEqual(["identity", "health", "post", "post"]);
    expect(run.properties.size).toBe(2);
    expect(run.fetches.map(({ req }) => req.headers[identityHeader]))
      .toEqual([syntheticIdentityToken, syntheticIdentityToken, syntheticIdentityToken]);
    expect(run.sent).toHaveLength(2);
    expect(new Set(run.sent.map((request) => request.gmailMessageId)).size).toBe(2);
    for (const [index, certificate, form] of [
      [0, "ALGTEST20261122001", "202611220000000001"],
      [1, "ALGTEST20261122002", "202611220000000002"],
    ] as const) {
      const request = run.sent[index]!;
      expect(request).toMatchObject({
        gmailMessageId: expect.stringMatching(/^PREVIEWDRYRUN_[A-Za-z0-9_-]{8,100}$/),
        from: "service@visaforchina.org", recipients: ["visa@essafariavoyages.com"],
        subject: "Online review completed", previewDryRun: true,
        pdfFilename: certificate + ".pdf", gmailDmarcVerified: true,
      });
      expect(request.body).toContain(certificate);
      expect(request.certificateText).toContain("Application Form No. " + form);
      const pdf = Buffer.from(request.pdfBase64, "base64");
      expect(pdf.toString("ascii")).toContain(request.certificateText.replace(/\n/g, ") Tj\n0 -24 Td\n("));
      expect((await PDFDocument.load(pdf, { throwOnInvalidObject: true })).getPageCount()).toBe(1);
    }
    expect(run.logs).toEqual([
      'VFS China synthetic acceptance {"matched":"MATCHED_DRY_RUN","offline":"IGNORED_OFFLINE","status":"PASSED"}',
    ]);
  });

  it("reports only whitelisted synthetic outcomes and fails if the fixture statuses differ", () => {
    const swapped = harness({ reply: () => "IGNORED_OFFLINE" });
    expect(swapped.syntheticAcceptance).toThrow("VFS China synthetic acceptance did not pass");
    expect(swapped.logs).toEqual([
      'VFS China synthetic acceptance {"matched":"IGNORED_OFFLINE","offline":"IGNORED_OFFLINE","status":"FAILED"}',
    ]);
    const unexpected = harness({ reply: () => "SENSITIVE_PROVIDER_ERROR" });
    expect(unexpected.syntheticAcceptance).toThrow("VFS China synthetic acceptance did not pass");
    expect(unexpected.events).toEqual(["identity", "health", "post"]);
    expect(unexpected.logs).toEqual([
      'VFS China synthetic acceptance {"matched":"UNEXPECTED_OUTCOME","offline":"NOT_EXECUTED","status":"FAILED"}',
    ]);
  });

  it("does not post either synthetic fixture on an unapproved origin or failed readiness", () => {
    const wrongDestination = harness({ destination: "https://visa.essafariavoyages.com" });
    expect(wrongDestination.syntheticAcceptance).toThrow("VFS China synthetic acceptance did not pass");
    expect(wrongDestination.events).toHaveLength(0);
    const unauthorized = harness({ health: { status: 403 } });
    expect(unauthorized.syntheticAcceptance).toThrow("VFS China synthetic acceptance did not pass");
    expect(unauthorized.events).toEqual(["identity", "health"]);
    expect(unauthorized.logs).toEqual([
      'VFS China synthetic acceptance {"matched":"NOT_EXECUTED","offline":"NOT_EXECUTED","status":"FAILED"}',
    ]);
  });

  it("never sends the script identity to another origin or an arbitrary path", () => {
    const run = harness();
    expect(() => run.postTo("https://visa.essafariavoyages.com")).toThrow(/approved Preview/);
    expect(() => run.postTo(origin, "@example.invalid")).toThrow(/UNAPPROVED_PATH/);
    expect(run.fetches).toHaveLength(0);
  });

  it.each([1, 10, 25, 26])("reaches every conversation in a %s-thread mailbox", (count) => {
    const fixtures = Array.from({ length: count }, (_, thread) => [message(String(thread))]);
    const run = harness({ threads: fixtures });
    for (let i = 0; i < count * 2; i++) {
      const before = run.metrics().conversions;
      run.execute();
      expect(run.metrics().conversions - before).toBeLessThanOrEqual(1);
      run.advance(hour);
    }
    expect(new Set(run.sent.map((req) => req.gmailMessageId)))
      .toEqual(new Set(fixtures.flat().map((fixture) => fixture.id)));
  });

  it.each([1, 10])("makes progress on all 150 messages across %s conversations", (count) => {
    const fixtures = Array.from({ length: count }, (_, thread) =>
      Array.from({ length: 150 / count }, (_, index) => message(thread + "_" + index)));
    const run = harness({ threads: fixtures });
    for (let i = 0; i < 150; i++) {
      const conversions = run.metrics().conversions;
      run.execute();
      expect(run.metrics().conversions).toBe(conversions + 1);
      expect(run.stats.at(-1)).toMatchObject({ processed: 1, offline: 1 });
      run.advance(hour);
    }
    expect(new Set(run.sent.map((req) => req.gmailMessageId)))
      .toEqual(new Set(fixtures.flat().map((fixture) => fixture.id)));
  });

  it("crosses the first Gmail page despite arrivals and a disappearing conversation", () => {
    const recent = Array.from({ length: 25 }, (_, index) => [message("recent_" + index)]);
    const oldest = message("oldest", baseTime - 10 * hour);
    const run = harness({ threads: [...recent, [oldest]] });
    run.execute();
    run.setThreads([...recent.slice(1), [oldest]]);
    for (let i = 0; i < 4; i++) {
      run.advance(hour);
      // At least a whole page of new mail appears between runs.
      for (let j = 0; j < 25; j++) run.addNewestThread("new_" + i + "_" + j);
      run.execute();
    }
    expect(run.searches.some((offset) => offset > 0)).toBe(true);
    expect(run.sent.map((req) => req.gmailMessageId)).toContain(oldest.id);
  });

  it("never opens Gmail or issues HTTP with an unapproved URL", () => {
    const run = harness({ destination: "https://visa.essafariavoyages.com" });
    expect(run.execute).toThrow(/Preview-only policy/);
    expect(run.searches).toHaveLength(0);
    expect(run.sent).toHaveLength(0);
    expect(run.metrics()).toMatchObject({ attachmentReads: 0, conversions: 0, releases: 1 });
  });

  it("reports configuration as booleans and leaves mailbox, Drive and endpoint untouched in preflight", () => {
    const run = harness({ destination: "https://wrong.example.invalid" });
    run.preflight();
    expect(run.logs.at(-1)).toContain('"previewOriginApproved":false');
    expect(run.logs.at(-1)).toContain('"mailHmacConfigured":true');
    expect(run.logs.at(-1)).not.toMatch(/wrong\.example\.invalid|SYNTHETIC_TEST_KEY_/);
    expect(run.sent).toHaveLength(0);
    expect(run.events).toEqual([]);
    expect(run.metrics()).toMatchObject({ attachmentReads: 0, conversions: 0 });
  });

  it("uses the lock before reading Gmail or persisting progress", () => {
    const run = harness({ locked: true });
    run.execute();
    expect(run.searches).toHaveLength(0);
    expect(run.properties.size).toBe(2);
    expect(run.metrics().releases).toBe(0);
  });

  it("handles an empty conversation and accepts exact addresses with a quoted display name", () => {
    const run = harness({ threads: [[], [message("a")]], recipients: '"Operations, Visa" <visa@essafariavoyages.com>' });
    run.execute();
    expect(run.sent).toHaveLength(1);
    expect(run.sent[0]).toMatchObject({
      from: "service@visaforchina.org", recipients: ["visa@essafariavoyages.com"], gmailDmarcVerified: true,
    });
  });

  it.each([
    { sender: "service@visaforchina.org.example.invalid" },
    { recipients: "different-visa@essafariavoyages.com" },
    { subject: "Online review completed - unrelated" },
    { body: "The e-mail does not contain the official certificate wording." },
  ])("rejects ineligible envelope or body metadata before opening the PDF (%j)", (options) => {
    const run = harness(options);
    run.execute();
    expect(run.metrics().attachmentReads).toBe(0);
    expect(run.sent).toHaveLength(0);
  });

  it.each([
    ["missing transport proof", headerFixture.replace("dkim=pass header.d=visaforchina.org;", "") + "\r\n\r\n"],
    ["bad signing domain", headerFixture.replace("header.d=visaforchina.org", "header.d=example.invalid") + "\r\n\r\n"],
    ["failed DKIM", headerFixture.replace("dkim=pass", "dkim=fail") + "\r\n\r\n"],
    ["contradictory SPF", headerFixture.replace("dkim=pass", "spf=fail smtp.mailfrom=service@visaforchina.org; dkim=pass") + "\r\n\r\n"],
    ["bad transport alignment", headerFixture.replace("dkim=pass header.d=visaforchina.org;", "spf=pass smtp.mailfrom=service@visaforchina.org.invalid;") + "\r\n\r\n"],
    ["body-only", "From: test@example.invalid\r\n\r\n" + headerFixture],
    ["wrong domain", headerFixture.replace("header.from=visaforchina.org", "header.from=example.invalid") + "\r\n\r\n"],
    ["ambiguous results", headerFixture + "\r\nAuthentication-Results: mx.google.com; dmarc=fail\r\n\r\n"],
    ["not Google's receiver result", "Received: by example.invalid;\r\n" + headerFixture.split("\r\n").slice(1).join("\r\n") + "\r\n\r\n"],
    ["different method only", headerFixture.replace("dmarc=pass", "arc=pass") + "\r\n\r\n"],
  ])("requires an unambiguous receiver DMARC result (%s)", (_name, raw) => {
    const run = harness({ raw });
    run.execute();
    expect(run.stats.at(-1)).toMatchObject({ processed: 1, review: 1 });
    expect(run.metrics().attachmentReads).toBe(0);
    expect(run.sent).toHaveLength(0);
  });

  it.each(["dkim=pass header.i=@visaforchina.org header.s=test", "spf=pass smtp.mailfrom=service@visaforchina.org"])(
    "accepts authenticated sender alignment on the Gmail ingress hop (%s)", aligned => {
      const raw = headerFixture.replace("dkim=pass header.d=visaforchina.org", aligned) + "\r\n\r\n";
      const run = harness({ raw });
      run.execute();
      expect(run.sent).toHaveLength(1);
    },
  );

  it("never signs text with a discarded suffix", () => {
    const email = harness({body: "Your Application ALG123456789000 has completed the online review" + " ".repeat(20000) + "refused"});
    email.execute();
    expect(email.sent).toHaveLength(0);
    expect(email.metrics().attachmentReads).toBe(0);
    const doc = harness({certificateText: "A".repeat(80000) + "cancelled"});
    doc.execute();
    expect(doc.sent).toHaveLength(0);
    expect(doc.metrics()).toMatchObject({conversions: 1, removals: 1});
  });

  it("counts dry-run matches separately and retries them on a daily cooldown", () => {
    const run = harness({ reply: () => "MATCHED_DRY_RUN" });
    run.execute();
    expect(run.stats.at(-1)).toMatchObject({ matchedDryRun: 1, completed: 0, review: 0, error: 0 });
    run.advance(6 * hour);
    run.execute();
    expect(run.stats.at(-1)).toMatchObject({ processed: 0, matchedDryRun: 0 });
    run.advance(18 * hour);
    run.execute();
    expect(run.stats.at(-1)).toMatchObject({ matchedDryRun: 1, completed: 0 });
    expect(run.sent).toHaveLength(2);
  });

  it.each([
    ["IGNORED_OFFLINE", 6 * hour],
    ["REVIEW_REQUIRED", hour / 2],
  ])("lets an earlier %s outcome retry after its cooldown", (outcome, cooldown) => {
    const run = harness({ reply: () => outcome });
    run.execute();
    run.advance(cooldown - 1);
    run.execute();
    expect(run.stats.at(-1)?.processed).toBe(0);
    run.advance(1);
    run.execute();
    expect(run.sent).toHaveLength(2);
  });

  it("honors the installed runner's done state and drops its records after retention", () => {
    const run = harness();
    run.properties.set("vfs:" + message("a").id, "done");
    run.properties.set("UNRELATED_SETTING", "leave in place");
    run.execute();
    expect(run.sent).toHaveLength(0);
    run.advance(31 * 24 * hour);
    run.execute();
    expect(run.properties.has("vfs:" + message("a").id)).toBe(false);
    expect(run.properties.get("UNRELATED_SETTING")).toBe("leave in place");
    expect(run.sent).toHaveLength(0);
  });

  it("expires attempted records and never processes an aged message in a still-matching conversation", () => {
    const old = message("old", baseTime - 30 * 24 * hour + 1000);
    const newMessage = message("new", baseTime);
    const run = harness({ threads: [[old]] });
    run.execute();
    expect(run.sent.map((req) => req.gmailMessageId)).toEqual([old.id]);
    run.setThreads([[old, newMessage]]);
    run.advance(2 * hour);
    run.execute();
    expect(run.sent.map((req) => req.gmailMessageId)).toEqual([old.id, newMessage.id]);
    expect(run.properties.has("vfs:" + old.id)).toBe(false);
  });

  it("resumes scanning inside a long conversation after the metadata budget runs out", () => {
    const done = message("already-done");
    const waiting = message("waiting");
    const run = harness({ threads: [[done, waiting]], metadataDelay: 47_000 });
    run.properties.set("vfs:" + done.id, "done");
    run.execute();
    expect(run.sent).toHaveLength(0);
    run.advance(hour);
    run.execute();
    expect(run.sent.map((req) => req.gmailMessageId)).toEqual([waiting.id]);
  });

  it("restarts the conversation when the message at the saved position disappears", () => {
    const done = message("already-done");
    const waiting = message("waiting");
    const run = harness({ threads: [[done, waiting]], metadataDelay: 47_000 });
    run.properties.set("vfs:" + done.id, "done");
    run.execute();
    run.setThreads([[waiting]]);
    run.advance(hour);
    run.execute();
    expect(run.sent.map((req) => req.gmailMessageId)).toEqual([waiting.id]);
  });

  it("does not post after going over the execution budget during conversion", () => {
    const run = harness({ conversionDelay: 61_000 });
    run.execute();
    expect(run.sent).toHaveLength(0);
    expect(run.metrics()).toMatchObject({ conversions: 1, removals: 1 });
    expect(run.stats.at(-1)?.error).toBe(1);
  });

  it("retries a response lost after posting without crossing the one-PDF limit", () => {
    let calls = 0;
    const run = harness({ reply: () => {
      if (++calls === 1) throw new Error("SENSITIVE_PROVIDER_ERROR");
      return "ALREADY_PROCESSED";
    } });
    run.execute();
    expect(run.stats.at(-1)).toMatchObject({ processed: 1, error: 1 });
    run.advance(hour);
    run.execute();
    expect(run.sent.map((req) => req.gmailMessageId)).toEqual([message("a").id, message("a").id]);
    expect(run.stats.at(-1)).toMatchObject({ completed: 1 });
    expect(run.logs.join()).not.toContain("SENSITIVE_PROVIDER_ERROR");
  });

  it("retries the same page when interrupted after the server response and before the outcome is saved", () => {
    const first = message("first", baseTime - hour);
    const otherThreads = Array.from({ length: 25 }, (_, index) => [message("other" + index)]);
    const run = harness({ threads: [[first], ...otherThreads], failOutcomeSaveOnce: true });
    expect(run.execute).toThrow("VFS China sweep could not complete");
    expect(run.stats.at(-1)).toMatchObject({ processed: 1, error: 1 });
    run.advance(hour);
    run.execute();
    expect(run.sent.map((req) => req.gmailMessageId)).toEqual([first.id, first.id]);
    expect(run.searches).toEqual([0, 0]);
    expect(run.logs.join()).not.toContain("SENSITIVE_PROVIDER_ERROR");
  });

  it.each(["create", "read", "remove"] as const)("keeps Drive %s failures out of the API and logs only counts", (driveError) => {
    const run = harness({ driveError });
    run.execute();
    expect(run.stats.at(-1)).toMatchObject({ processed: 1, error: 1, cleanupError: driveError === "remove" ? 1 : 0 });
    expect(run.metrics().removals).toBe(driveError === "create" ? 0 : 1);
    expect(run.sent).toHaveLength(0);
    expect(run.logs.join()).not.toMatch(/SENSITIVE_PROVIDER_ERROR|temporary-test-doc|testMessage_|SYNTHETIC_TEST_KEY_/);
  });

  it("rejects a mislabeled blob before sending it to Google Drive", () => {
    const run = harness({ bytes: new Uint8Array(200) });
    run.execute();
    expect(run.metrics().conversions).toBe(0);
    expect(run.sent).toHaveLength(0);
    expect(run.stats.at(-1)).toMatchObject({ processed: 1, review: 1 });
  });

  it("rejects two PDF attachments even when only one has the certificate filename", () => {
    const run = harness({ pdfNames: ["ALG123456789000.pdf", "unrelated.pdf"] });
    run.execute();
    expect(run.metrics().conversions).toBe(0);
    expect(run.sent).toHaveLength(0);
    expect(run.stats.at(-1)).toMatchObject({ processed: 1, review: 1 });
  });

  it("keeps the normalized reference when the filename has an ordinary duplicate suffix", () => {
    const run = harness({ pdfNames: ["ALG123456789000 (1).pdf"] });
    run.execute();
    expect(run.sent).toHaveLength(1);
    expect(run.sent[0]?.pdfFilename).toBe("ALG123456789000 (1).pdf");
  });

  it("recognizes bilingual certificate fields without printing values", () => {
    const run = harness({
      certificateText: [
        "凭证号码 Certificate No.: ALG123456789000",
        "申请表编号 Application Form No.: 100001000001",
        "护照号码 Passport No.: TEST12345",
      ].join("\n"),
    });
    run.checkFields();
    expect(run.logs.at(-1)).toContain('{"certificateNo":true,"applicationFormNo":true,"passportNo":true}');
    expect(run.logs.at(-1)).not.toMatch(/ALG123456789000|100001000001|TEST12345/);
    expect(run.sent).toHaveLength(0);
    expect(run.metrics()).toMatchObject({ conversions: 1, removals: 1 });
  });
});
const pilotOrigin = "https://visa.essafariavoyages.com";
const hash = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");
const scopeDigest = hash("synthetic-approval");
const pilotKey = hash("synthetic-pilot-mail");
const pilotMessage = "162aa12345678901";
function pilotRun(mode = "dry-run", options: Parameters<typeof harness>[0] = {}, health = {}) {
  const run = harness({
    pilot: true, destination: pilotOrigin, threads: [[{ id: pilotMessage, at: baseTime - 120000 }]],
    health: { status: 200, body: JSON.stringify({
      environment: "production", status: "healthy", mode, mailState: "READY", automaticDecision: mode === "one-certificate",
      pilotDigest: scopeDigest, expiresAt: baseTime / 1000 + 3600,
      mailPin: hash(hash(pilotMessage) + ":" + hash(pdfFixture)), ...health,
    }) }, ...options,
  });
  for (const [k, v] of Object.entries({
    VFS_CHINA_PILOT_APPROVED_SHA256: scopeDigest, VFS_CHINA_PILOT_MODE: mode,
    VFS_CHINA_PILOT_MESSAGE_ID: pilotMessage, VFS_CHINA_PILOT_CERTIFICATE_SHA256: hash(pdfFixture),
    VFS_CHINA_PILOT_MAIL_HMAC_SECRET: pilotKey,
  })) run.properties.set(k, v);
  return run;
}
describe("Gmail connector restricted to one message", () => {
  it.each([["dry-run", "MATCHED_DRY_RUN"], ["one-certificate", "APPROVED"], ["one-certificate", "ALREADY_PROCESSED"]])(
    "authenticates before a single message, cleans, signs %s and deduplicates %s", (mode, result) => {
      const run = pilotRun(mode, { reply: () => result });
      run.transportCheck();
      expect(run.events).toEqual(["identity", "get"]);
      run.execute();
      run.execute();
      expect(run.searches).toEqual([]);
      expect(run.events.filter(x => x === "by-id")).toHaveLength(1);
      expect(run.sent).toHaveLength(1);
      expect(run.sent[0]).toMatchObject({ pilotMode: mode, gmailMessageId: pilotMessage });
      expect(run.sent[0]).not.toHaveProperty("previewDryRun");
      expect(run.metrics()).toMatchObject({ conversions: 1, removals: 1, attachmentReads: 1 });
      expect(run.stats[0]).toMatchObject({ processed: 1, completed: mode === "dry-run" ? 0 : 1,
        matchedDryRun: mode === "dry-run" ? 1 : 0, error: 0 });
      const logs = run.logs.join();
      for (const restricted of [pilotMessage, syntheticIdentityToken, pilotKey, scopeDigest, "visaforchina", "ALG123"]) {
        expect(logs).not.toContain(restricted);
      }
    });
  it.each([{ mode: "one-certificate" }, { automaticDecision: true }, { pilotDigest: "other" },
    { mailPin: "other" }, { expiresAt: baseTime / 1000 }, { environment: "preview" }])(
    "never opens Gmail on a mismatched or expired contract %#", bad => {
      const run = pilotRun("dry-run", {}, bad);
      expect(run.execute).toThrow();
      expect(run.events).toEqual(["identity", "get"]);
      expect(run.searches).toEqual([]);
    });
  it("waits for evidence without opening Gmail, and skips a decision already acknowledged by the server", () => {
    const waiting = pilotRun("dry-run", {}, { mailState: "WAITING_FOR_MRZ" });
    waiting.execute();
    waiting.execute();
    expect(waiting.events).toEqual(["identity", "get", "identity", "get"]);
    expect(waiting.stats[0]?.processed).toBe(0);
    const done = pilotRun("one-certificate", {}, { mailState: "COMPLETED" });
    done.execute();
    done.execute();
    expect(done.events.filter(e => e === "by-id" || e === "post")).toEqual([]);
    expect(done.stats[0]?.processed).toBe(0);
    expect(pilotRun("dry-run", {}, { mailState: "invalid" }).execute).toThrow();
  });
  it("never scans other threads, even when preflight, probes or diagnostics are selected", () => {
    const run = pilotRun();
    for (const diagnostic of [run.preflight, run.checkFields, run.syntheticAcceptance, run.hmacProbe]) expect(diagnostic).toThrow();
    expect(run.events).toEqual([]);
    expect(run.fetches).toEqual([]);
    const mixed = pilotRun("dry-run", { destination: origin });
    expect(mixed.execute).toThrow();
    expect(mixed.events).toEqual([]);
  });
  it("checks the actual PDF before converting or submitting", () => {
    const run = pilotRun("dry-run", { bytes: Buffer.concat([pdfFixture, Buffer.from("changed")]) });
    run.execute();
    expect(run.metrics()).toMatchObject({ conversions: 0, attachmentReads: 1 });
    expect(run.stats[0]?.review).toBe(1);
    expect(run.sent).toEqual([]);
  });
  it("stops after cleanup failure and never accepts a dry-run decision", () => {
    const run = pilotRun("dry-run", { driveError: "remove" });
    expect(run.execute).toThrow();
    expect(run.stats[0]?.cleanupError).toBe(1);
    expect(run.sent).toEqual([]);
    expect(run.execute).toThrow();
    expect(run.metrics().conversions).toBe(1);
    expect(pilotRun("dry-run", { reply: () => "APPROVED" }).execute).toThrow();
  });
});
