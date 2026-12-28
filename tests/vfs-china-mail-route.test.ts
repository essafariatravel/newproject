import { createHash, createHmac } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { getTableColumns, type Table } from "drizzle-orm";
import { applications, statuses, priorities, statusTransitions, documentTypes } from "@/db/schema";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db, pool } from "@/lib/db";
import { applicationElapsedMs } from "@/lib/time-in-status";
import type { AuthUser } from "@/lib/types";
import { MAX_UPLOAD_BYTES } from "@/lib/types";

const route = "/api/integrations/vfs-china/mail";
const mailKey = "synthetic-mail-test-key-never-used-outside-vitest";
const ocrKey = "synthetic-ocr-test-key-never-used-outside-vitest";
const reference = "ALGTEST02600000001";
const form = "000000260000000001";
const passport = "FICTIF001";
const certificateText = [
  "Visa Application Certificate",
  "SYNTHETIC TEST ONLY",
  `Certificate No. ${reference}`,
  `Application Form No. ${form}`,
  `Passport No. ${passport}`,
].join("\n");

const dossier = {
  id: "00000000-0000-4000-a000-000000000001",
  agencyId: "00000000-0000-4000-a000-000000000002",
  applicantId: "00000000-0000-4000-a000-000000000003",
  country: "CN",
  status: "IN_PROCESS",
  isTerminal: false,
  hasApplicant: true,
  binding: reference,
  passport,
  evidenceDocumentId: "00000000-0000-4000-a000-000000000004",
  latestPassport: {
    id: "00000000-0000-4000-a000-000000000004",
    status: "ACCEPTED",
    applicantId: "00000000-0000-4000-a000-000000000003",
  },
};

type Candidate = Omit<typeof dossier, "passport" | "evidenceDocumentId"> & {
  passport: string | null;
  evidenceDocumentId: string | null;
};
type Query = { text: string };
type Ledger = {
  id: string; reference: string; hash: string; applicationId: string; status: string;
  attempt?: number;
  leasedUntil?: string;
};

let post: typeof import("@/app/api/integrations/vfs-china/mail/route").POST;
let auth: typeof import("@/lib/vfs-integration-auth");
let decisions: typeof import("@/lib/applications");
let bindings: typeof import("@/lib/vfs-china-bindings");
let passportEvidence: typeof import("@/lib/passport-ocr-evidence");
let pdf: Uint8Array;
let candidates: Candidate[];
let ledger: Ledger[];
let wrote: string[];
let reads: string[];
let completedDocument: boolean;

function currentPassportVerified(row: Candidate) {
  return row.evidenceDocumentId === row.latestPassport.id &&
    ["UPLOADED", "ACCEPTED", "UNDER_REVIEW"].includes(row.latestPassport.status) &&
    row.latestPassport.applicantId === row.applicantId;
}

function mailInput() {
  return {
    gmailMessageId: "synthetic_message_001",
    from: "VFS <service@visaforchina.org>",
    recipients: ["VISA OS <visa@essafariavoyages.com>"],
    subject: "Online review completed / 线上审核完成",
    body: `Application ${reference} has completed the online review. SYNTHETIC TEST ONLY.`,
    pdfFilename: `${reference}.pdf`,
    pdfBase64: Buffer.from(pdf).toString("base64"),
    certificateText,
    gmailDmarcVerified: true,
  };
}

function signedRequest(input: ReturnType<typeof mailInput> & { previewDryRun?: true }, options: {
  key?: string;
  timestamp?: number;
  path?: string;
  signedPath?: string;
  signedMethod?: string;
  signedBody?: string;
} = {}): Request {
  const body = JSON.stringify(input);
  const timestamp = String(options.timestamp ?? Date.now());
  const path = options.path ?? route;
  const signature = createHmac("sha256", options.key ?? mailKey).update(
    `${timestamp}\n${options.signedMethod ?? "POST"}\n${options.signedPath ?? path}\n` +
    Buffer.from(options.signedBody ?? body).toString("base64"),
  ).digest("hex");
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "x-vfs-timestamp": timestamp, "x-vfs-signature": signature },
    body,
  });
}

async function expectOutcome(request: Request, outcome: string) {
  const response = await post(request);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ outcome });
}

function simulateDormantDecisionPath() {
  // Keep the runtime flag off and replace the decision workflow with an inert double.
  vi.spyOn(auth, "vfsMailDecisionEnabled").mockReturnValue(true);
  vi.spyOn(auth, "vfsServiceActor").mockResolvedValue({ id: "synthetic-staff" } as AuthUser);
  const result = { documentId: "synthetic-decision", statusCode: "APPROVED" };
  const decision = vi.spyOn(decisions, "recordApplicationDecision").mockResolvedValue(result);
  vi.spyOn(db, "transaction").mockImplementation(async (work) => work(db as never));
  const readQuery = vi.mocked(pool.query).getMockImplementation() as unknown as (
    query: Query, values: unknown[],
  ) => Promise<{ rows: unknown[][] }>;
  vi.mocked(pool.query).mockImplementation((async (query: Query, values: unknown[]) => {
    const { text } = query;
    if (text.startsWith("select pg_advisory_xact_lock")) return { rows: [] };
    if (text.includes('from "vfs_china_mail_events"')) {
      const now = new Date().toISOString();
      const attempt = /"attempts" = \$(\d+)/.exec(text);
      const leaseCutoff = /"leased_until" > \$(\d+)/.exec(text);
      const matches = ledger.filter((event) => (
        values.includes(event.id) ||
        (text.includes('"certificate_reference" =') && values.includes(event.reference)) ||
        (text.includes('"application_id" =') && values.includes(event.applicationId)) ||
        (text.includes('"pdf_sha256" =') && values.includes(event.hash))
      ) && (!attempt || values[Number(attempt[1]) - 1] === event.attempt) &&
        (!leaseCutoff || !event.leasedUntil || event.leasedUntil > String(values[Number(leaseCutoff[1]) - 1])));
      if (text.startsWith('select "gmail_message_id" from')) {
        return { rows: matches.map((event) => [event.id]) };
      }
      return { rows: matches.map((event) => [
        event.id, event.reference, event.hash, event.applicationId, event.status, null,
        event.attempt, event.leasedUntil ?? new Date(Date.now() + 60_000).toISOString(), null, null, now, now,
      ]) };
    }
    if (text.startsWith('insert into "vfs_china_mail_events"')) {
      const [id, reference, hash, applicationId] = values as string[];
      ledger.push({ id: id!, reference: reference!, hash: hash!, applicationId: applicationId!, status: "PROCESSING", attempt: 1 });
      return { rows: [[id]] };
    }
    if (text.startsWith('update "vfs_china_mail_events"')) {
      const [set, where] = text.split(" where ");
      const setAttempt = /"attempts" = \$(\d+)/.exec(set ?? "");
      const setExpiry = /"leased_until" = \$(\d+)/.exec(set ?? "");
      const matchAttempt = /"attempts" = \$(\d+)/.exec(where ?? "");
      const event = ledger.find((event) => values.includes(event.id));
      if (event && (!matchAttempt || values[Number(matchAttempt[1]) - 1] === event.attempt)) {
        event.status = values[0] as string;
        if (setAttempt) event.attempt = Number(values[Number(setAttempt[1]) - 1]);
        if (setExpiry) event.leasedUntil = String(values[Number(setExpiry[1]) - 1]);
      }
      return { rows: [] };
    }
    return readQuery(query, values);
  }) as typeof pool.query);
  return { decision, result };
}

// Exercise the real decision code. Intercept the external ports and SQL only.
// The feature flag remains false and pool.connect is forbidden for the whole suite.
async function simulateCanonicalDecision(embassyRequired = false, pendingCancellation = false) {
  const { decision } = simulateDormantDecisionPath();
  decision.mockRestore();
  const staff: AuthUser = {
    id: "synthetic-staff", name: "Test", email: "fixture@example.invalid", role: "VISA_AGENT",
    agencyId: null, userStatus: "ACTIVE", agencyStatus: null, agencyName: null,
  };
  vi.mocked(auth.vfsServiceActor).mockResolvedValue(staff);
  const identity = await import("@/lib/operation-identity");
  vi.spyOn(identity, "currentOperationActor").mockResolvedValue(staff);
  const storage = await import("@/lib/storage");
  const put = vi.fn(async (_key: string, _data: Buffer, _mime: string) => {});
  const remove = vi.fn(async (_key: string) => {});
  vi.spyOn(storage, "storageProvider").mockReturnValue({ put, delete: remove, get: vi.fn() });
  const captured: { text: string; values: unknown[] }[] = [];
  const original = vi.mocked(pool.query).getMockImplementation() as unknown as (
    query: Query, values: unknown[],
  ) => Promise<{ rows: unknown[][] }>;
  function row(table: Table, fields: Record<string, unknown>) {
    return Object.keys(getTableColumns(table)).map(key => fields[key] ?? null);
  }
  const app = row(applications, {
    id: dossier.id, agencyId: dossier.agencyId, reference: "SYNTHETIC", statusId: "processing", visaTypeId: "visa",
  });
  const from = row(statuses, { id: "processing", code: "IN_PROCESS", name: "Processing" });
  const to = row(statuses, { id: "approved", code: "APPROVED", name: "Approved", isTerminal: true });
  vi.mocked(pool.query).mockImplementation((async (query: Query, values: unknown[]) => {
    const { text } = query;
    if (text.includes('from "applications"') && text.includes('join "priorities"')) {
      return { rows: [[...app, ...from, ...row(priorities, {}), "ACTIVE", "Test agency"]] };
    }
    if (text.includes('from "applications"') && text.endsWith("for update")) return { rows: [app] };
    if (text.includes('from "statuses"')) return { rows: [values.includes("APPROVED") ? to : from] };
    if (text.includes('"application_cancellation_requests"') && text.includes("status='PENDING'") &&
        values.length === 1 && values[0] === dossier.id) {
      return { rows: pendingCancellation ? [[1]] : [] };
    }
    if (text.includes('from "visa_types"')) return { rows: [[embassyRequired ? "APPLICABLE" : "NOT_APPLICABLE"]] };
    if (text.includes('from "status_transitions"')) return { rows: [row(statusTransitions, { scope: "STAFF" })] };
    if (text.includes('from "document_types"') && values.includes("DECISION_VISA_APPROVAL")) {
      return { rows: [row(documentTypes, { id: "certificate-type" })] };
    }
    if (text.includes('from "users"')) {
      captured.push({ text, values });
      return { rows: [["owner-admin"], ["owner-user"]] };
    }
    if (/^(?:insert into|update) "(?:documents|applications|document_requests|application_status_history|audit_logs|notifications)"/.test(text)) {
      captured.push({ text, values });
      return { rows: [] };
    }
    return original(query, values);
  }) as typeof pool.query);
  return { put, remove, captured };
}

describe("VFS China signed mail handler with an offline database double", () => {
  beforeAll(async () => {
    // Next handles this import marker at compile time. No data or auth module is replaced.
    vi.doMock("server-only", () => ({}));
    ({ POST: post } = await import("@/app/api/integrations/vfs-china/mail/route"));
    auth = await import("@/lib/vfs-integration-auth");
    decisions = await import("@/lib/applications");
    bindings = await import("@/lib/vfs-china-bindings");
    passportEvidence = await import("@/lib/passport-ocr-evidence");
    const document = await PDFDocument.create();
    const page = document.addPage();
    page.drawText(certificateText, { x: 40, y: 700, size: 12, lineHeight: 20 });
    pdf = await document.save();
  });

  beforeEach(() => {
    candidates = [structuredClone(dossier)];
    wrote = [];
    reads = [];
    ledger = [];
    completedDocument = false;
    vi.stubEnv("VFS_CHINA_INTEGRATION_ENABLED", "true");
    vi.stubEnv("VFS_CHINA_AUTO_DECISION_ENABLED", "false");
    vi.stubEnv("VFS_CHINA_MAIL_HMAC_SECRET", mailKey);
    vi.stubEnv("VFS_CHINA_OCR_HMAC_SECRET", ocrKey);
    vi.spyOn(pool, "connect").mockImplementation(() => {
      wrote.push("transaction");
      throw new Error("The signed dry-run must never start a transaction or open a database connection");
    });
    vi.spyOn(pool, "query").mockImplementation((async ({ text }: Query, values: unknown[]) => {
      if (!text.startsWith("select ")) {
        wrote.push(text.split(/\s/, 1)[0]!);
        throw new Error("The dry-run must never write to the database");
      }
      reads.push(text);
      const now = new Date().toISOString();
      if (text.includes('from "vfs_china_mail_events"')) {
        return { rows: ledger.filter((row) => row.id === values[0]).map((row) => [
          row.id, row.reference, row.hash, row.applicationId, row.status, null, 1, now, null, null, now, now,
        ]) };
      }
      if (text.includes('from "passport_mrz_evidence"')) {
        return { rows: candidates.filter((row) => row.evidenceDocumentId && values.includes(row.id))
          .map((row) => [row.id]) };
      }
      if (text.includes('from "applications"') && text.includes("join lateral")) {
        return { rows: candidates.filter((row) => row.evidenceDocumentId && row.hasApplicant && values.includes(row.id))
          .map((row) => [row.passport, currentPassportVerified(row)]) };
      }
      if (text.includes('from "vfs_china_bindings"')) {
        if (text.startsWith('select "vfs_china_bindings"."vfs_reference"')) {
          const agency = /"applications"\."agency_id" = \$(\d+)/.exec(text);
          const application = /"vfs_china_bindings"\."application_id" = \$(\d+)/.exec(text);
          return { rows: candidates.filter((row) =>
            (!agency || values[Number(agency[1]) - 1] === row.agencyId) &&
            (!application || values[Number(application[1]) - 1] === row.id) &&
            (!text.includes('"countries"."iso2" =') || row.country === "CN"),
          ).map((row) => [row.binding]) };
        }
        return { rows: candidates.filter((row) => values.includes(row.binding) &&
          (row.hasApplicant || text.includes('left join "applicants"'))).map((row) => (
          text.includes("join lateral")
            ? [row.id, row.agencyId, row.country, row.status, row.isTerminal, row.binding, row.passport,
              currentPassportVerified(row)]
            : [row.id, row.agencyId, row.country, row.status, row.binding, row.passport,
              row.evidenceDocumentId ? row.id : null, row.evidenceDocumentId]
        )) };
      }
      if (text.includes('from "documents"')) {
        if (text.includes('"sha256"')) {
          return { rows: completedDocument ? [[dossier.latestPassport.id]] : [] };
        }
        return { rows: candidates.filter((row) => row.id === values[0]).map((row) => [row.latestPassport.id]) };
      }
      throw new Error("Unexpected database read in VFS China mail test");
    }) as typeof pool.query);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    expect(wrote).toEqual([]);
  });

  afterAll(() => vi.doUnmock("server-only"));

  it.each([
    ["origin", ""], ["origin", "null"], ["origin", "https://untrusted.invalid"],
    ["origin", "local"], ["sec-fetch-site", "same-origin"], ["sec-fetch-site", "cross-site"],
  ])("rejects browser mail metadata %s=%s before consuming a signed request", async (name, value) => {
    const request = signedRequest(mailInput());
    request.headers.set(name, value === "local" ? new URL(request.url).origin : value);
    const response = await post(request);
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(request.bodyUsed).toBe(false);
    expect(reads).toEqual([]);
  });

  describe("Preview worker contract", () => {
    beforeEach(() => {
      vi.stubEnv("VERCEL_ENV", "preview");
      vi.stubEnv("VERCEL_GIT_COMMIT_REF", "feature/vfs-china-email-import-20261119");
      vi.stubEnv("DATABASE_SCHEMA", "visa_os_preview");
      // Readiness validates this fixture URI without opening a connection.
      vi.stubEnv("DATABASE_URL", "postgresql://db.xgetzgixalrsmuvfthpf.supabase.co/essafaria");
    });

    it("answers readiness without starting a database query", async () => {
      const { GET } = await import("@/app/api/integrations/vfs-china/mail/ready/route");
      const response = await GET(new Request("https://vfs-preview.invalid" + route + "/ready"));
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({ status: "healthy", environment: "preview", automaticDecision: false });
      expect(reads).toEqual([]);
    });

    it.each([
      ["VERCEL_ENV", "production", 404],
      ["VERCEL_GIT_COMMIT_REF", "other-preview-branch", 404],
      ["DATABASE_SCHEMA", "visa_os", 404],
      ["DATABASE_URL", undefined, 503],
      ["VFS_CHINA_INTEGRATION_ENABLED", "false", 503],
      ["VFS_CHINA_AUTO_DECISION_ENABLED", "true", 503],
      ["VFS_CHINA_AUTO_DECISION_ENABLED", undefined, 503],
      ["VFS_CHINA_MAIL_HMAC_SECRET", "short", 503],
      ["VFS_CHINA_OCR_HMAC_SECRET", mailKey, 503],
    ] as const)("withholds readiness when %s is not configured for this pilot", async (name, value, status) => {
      vi.stubEnv(name, value);
      const { GET } = await import("@/app/api/integrations/vfs-china/mail/ready/route");
      const response = await GET(new Request("https://vfs-preview.invalid" + route + "/ready"));
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ status: "unavailable" });
      expect(reads).toEqual([]);
    });

    it("honors signed dry-run intent even if the automatic decision flag changes", async () => {
      vi.stubEnv("VFS_CHINA_AUTO_DECISION_ENABLED", "true");
      const decision = vi.spyOn(decisions, "recordApplicationDecision").mockRejectedValue(new Error("Unexpected decision"));
      await expectOutcome(signedRequest({ ...mailInput(), previewDryRun: true }), "MATCHED_DRY_RUN");
      expect(candidates[0]!.status).toBe("IN_PROCESS");
      expect(ledger).toEqual([]);
      expect(decision).not.toHaveBeenCalled();
    });

    it("allows the title-free synthetic probe only on the intended Preview with automatic decisions off", async () => {
      const fieldsOnly = certificateText.slice(certificateText.indexOf("Certificate No."));
      const probe = { ...mailInput(), gmailMessageId: "PREVIEWDRYRUN_test_0001", certificateText: fieldsOnly };
      await expectOutcome(signedRequest({ ...mailInput(), certificateText: fieldsOnly }), "REVIEW_REQUIRED");
      vi.stubEnv("VERCEL_GIT_COMMIT_REF", "other-preview-branch");
      await expectOutcome(signedRequest(probe), "REVIEW_REQUIRED");
      vi.stubEnv("VERCEL_GIT_COMMIT_REF", "feature/vfs-china-email-import-20261119");
      vi.stubEnv("VFS_CHINA_AUTO_DECISION_ENABLED", undefined);
      await expectOutcome(signedRequest(probe), "REVIEW_REQUIRED");
      expect(reads).toEqual([]);
      vi.stubEnv("VFS_CHINA_AUTO_DECISION_ENABLED", "false");
      await expectOutcome(signedRequest(probe), "MATCHED_DRY_RUN");
      candidates = [];
      await expectOutcome(signedRequest(probe), "IGNORED_OFFLINE");
      expect(ledger).toEqual([]);
    });

    it.each([
      ["VERCEL_ENV", "production"],
      ["VERCEL_GIT_COMMIT_REF", "other-preview-branch"],
      ["DATABASE_SCHEMA", "visa_os"],
    ] as const)("refuses signed Preview mail outside the intended %s", async (name, value) => {
      vi.stubEnv(name, value);
      const request = signedRequest({ ...mailInput(), previewDryRun: true });
      if (name === "VERCEL_GIT_COMMIT_REF") await expectOutcome(request, "REVIEW_REQUIRED");
      else expect((await post(request)).status).toBe(404);
      expect(reads).toEqual([]);
    });
  });

  it.each([["T01 ALG", reference], ["T02 numeric form", form]])(
    "%s returns MATCHED_DRY_RUN and leaves dossier status and event ledger unchanged",
    async (_case, binding) => {
      candidates[0]!.binding = binding;
      const before = structuredClone(candidates);
      await expectOutcome(signedRequest(mailInput()), "MATCHED_DRY_RUN");
      expect(candidates).toEqual(before);
      expect(ledger).toEqual([]);
    },
  );

  it("T03 returns IGNORED_OFFLINE without creating a dossier or an event", async () => {
    candidates = [];
    await expectOutcome(signedRequest(mailInput()), "IGNORED_OFFLINE");
    expect(candidates).toEqual([]);
    expect(ledger).toEqual([]);
  });

  it.each([
    ["T04 different MRZ-verified passport", { passport: "FICTIF002" }],
    ["T05 absent evidence", { evidenceDocumentId: null }],
    ["T05 replaced passport", { latestPassport: { ...dossier.latestPassport, id: "replaced-document" } }],
    ["T05 resubmission requested", { latestPassport: { ...dossier.latestPassport, status: "RESUBMISSION_REQUIRED" } }],
    ["T05 passport assigned to a different traveller", { latestPassport: { ...dossier.latestPassport, applicantId: "other-traveller" } }],
    ["T05 binding with no traveller", { hasApplicant: false, passport: null }],
    ["T07 terminal dossier", { status: "APPROVED" }],
    ["T07 terminal status configuration", { isTerminal: true }],
    ["T07 other destination", { country: "TR" }],
  ] as const)("%s returns REVIEW_REQUIRED", async (_case, changes) => {
    candidates[0] = { ...dossier, ...changes };
    await expectOutcome(signedRequest(mailInput()), "REVIEW_REQUIRED");
  });

  it("T06–T07 rejects an ALG/form collision across two owning agencies", async () => {
    candidates.push({ ...dossier, id: "second-dossier", agencyId: "other-agency", binding: form });
    await expectOutcome(signedRequest(mailInput()), "REVIEW_REQUIRED");
  });

  it("T07 exposes an application binding only to its owning agency", async () => {
    vi.stubEnv("VFS_CHINA_STAFF_BINDING_ENABLED", "true");
    const owner = { role: "AGENCY_USER", agencyId: dossier.agencyId } as AuthUser;
    const otherAgency = { ...owner, agencyId: "00000000-0000-4000-a000-000000000099" };
    await expect(bindings.readAgencyVfsChinaReference(dossier.id, owner)).resolves.toBe(reference);
    await expect(bindings.readAgencyVfsChinaReference(dossier.id, otherAgency)).resolves.toBeNull();
    await expect(bindings.readAgencyVfsChinaReference(dossier.id, {
      ...owner, mustChangePassword: true,
    })).resolves.toBeNull();
  });

  it.each([
    ["current", {}, true],
    ["absent", { evidenceDocumentId: null }, false],
    ["replaced", { latestPassport: { ...dossier.latestPassport, id: "replaced-document" } }, false],
    ["resubmission requested", { latestPassport: { ...dossier.latestPassport, status: "RESUBMISSION_REQUIRED" } }, false],
  ] as const)("the Staff badge checks for %s passport evidence", async (_case, change, verified) => {
    vi.stubEnv("VFS_CHINA_STAFF_BINDING_ENABLED", "true");
    candidates[0] = { ...dossier, ...change };
    await expect(passportEvidence.isPassportMrzVerified(dossier.id)).resolves.toBe(verified);
  });

  it.each([
    ["sender", { from: "someone@example.test" }],
    ["sender list", { from: "VFS <service@visaforchina.org>, someone@example.test" }],
    ["alias", { recipients: ["other@example.test"] }],
    ["subject", { subject: "Online review completed — different template" }],
    ["filename", { pdfFilename: "ALGTEST02600000002.pdf" }],
    ["body reference", { body: "Application ALGTEST02600000002 has completed the online review." }],
  ])("T08 rejects mismatched %s before querying data", async (_case, changes) => {
    await expectOutcome(signedRequest({ ...mailInput(), ...changes }), "REVIEW_REQUIRED");
    expect(reads).toEqual([]);
  });

  it("T08 rejects missing Gmail DMARC verification before querying data", async () => {
    const response = await post(signedRequest({ ...mailInput(), gmailDmarcVerified: false }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: "VALIDATION" });
    expect(reads).toEqual([]);
  });

  it.each([
    ["negative completion", { body: `Application ${reference} has not completed the online review.` }],
    ["preliminary notice", { body: `Application ${reference} has completed the online review. Preliminary validation only.` }],
    ["provisional PDF", { certificateText: certificateText.replace("Visa Application Certificate", "Preliminary review only") }],
  ])("returns %s to manual review before any lookup", async (_reason, override) => {
    await expectOutcome(signedRequest({ ...mailInput(), ...override }), "REVIEW_REQUIRED");
    expect(reads).toEqual([]);
  });

  it.each([
    ["non-PDF", () => Buffer.alloc(240, 0x58).toString("base64")],
    ["malformed PDF with a valid header", () => Buffer.from("%PDF-1.7\n" + "X".repeat(200)).toString("base64")],
    ["malformed PDF with an end marker", () => Buffer.from("%PDF-1.7\n" + "X".repeat(200) + "\n%%EOF").toString("base64")],
    ["non-canonical base64", () => Buffer.from(pdf).toString("base64") + "A"],
    ["oversized PDF", () => Buffer.alloc(MAX_UPLOAD_BYTES + 4).toString("base64")],
  ])("T09 rejects %s without querying data", async (_case, pdfBase64) => {
    const response = await post(signedRequest({ ...mailInput(), pdfBase64: pdfBase64() }));
    expect([200, 400]).toContain(response.status);
    const result = await response.json();
    expect(result).toEqual(response.status === 200 ? { outcome: "REVIEW_REQUIRED" } : { code: "VALIDATION" });
    expect(reads).toEqual([]);
  });

  it.each([
    certificateText + "\nPassport No. DIFFERENT",
    certificateText + "\nPassport No. ?",
    certificateText.replace(passport, `${passport}-EXT`),
    certificateText.replace(form, form + "12345678"),
  ])("T09 rejects contradictory or malformed certificate identifiers", async (certificateText) => {
    await expectOutcome(signedRequest({ ...mailInput(), certificateText }), "REVIEW_REQUIRED");
    expect(reads).toEqual([]);
  });

  it.each([
    ["OCR key", { key: ocrKey }],
    ["stale timestamp", { timestamp: Date.now() - 10 * 60_000 }],
    ["future timestamp", { timestamp: Date.now() + 10 * 60_000 }],
    ["different method", { signedMethod: "GET" }],
    ["different route", { signedPath: "/api/integrations/vfs-china/ocr" }],
    ["different query", { path: route + "?test=1", signedPath: route }],
    ["different body", { signedBody: "{}" }],
  ])("T10 rejects authentication for %s", async (_case, options) => {
    const response = await post(signedRequest(mailInput(), options));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ code: "UNAUTHENTICATED" });
    expect(reads).toEqual([]);
  });

  it("T10 rejects a configuration sharing one key between Gmail and OCR", async () => {
    vi.stubEnv("VFS_CHINA_OCR_HMAC_SECRET", mailKey);
    const response = await post(signedRequest(mailInput()));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "NOT_CONFIGURED" });
    expect(reads).toEqual([]);
  });

  it("T10–T13 concurrent copies and retries converge on the same read-only dry-run outcome", async () => {
    await Promise.all(Array.from({ length: 3 }, () => expectOutcome(signedRequest(mailInput()), "MATCHED_DRY_RUN")));
    await expectOutcome(signedRequest(mailInput()), "MATCHED_DRY_RUN");
    expect(ledger).toEqual([]);
    expect(candidates[0]!.status).toBe("IN_PROCESS");
  });

  it("T10 reads a prior decision after a crash without repairing the ledger in dry-run mode", async () => {
    ledger = [{
      id: mailInput().gmailMessageId,
      reference,
      hash: createHash("sha256").update(pdf).digest("hex"),
      applicationId: dossier.id,
      status: "PROCESSING",
    }];
    completedDocument = true;
    candidates[0]!.status = "APPROVED";
    await expectOutcome(signedRequest(mailInput()), "ALREADY_PROCESSED");
    expect(ledger[0]!.status).toBe("PROCESSING");
    expect(candidates[0]!.status).toBe("APPROVED");
  });

  it("T10 a distinct Gmail ID for the same certificate waits for the existing claim", async () => {
    const { decision } = simulateDormantDecisionPath();
    ledger = [{
      id: mailInput().gmailMessageId,
      reference,
      hash: createHash("sha256").update(pdf).digest("hex"),
      applicationId: dossier.id,
      status: "PROCESSING",
      attempt: 1,
    }];
    await expectOutcome(signedRequest({ ...mailInput(), gmailMessageId: "synthetic_message_002" }), "PROCESSING");
    expect(ledger).toHaveLength(1);
    expect(decision).not.toHaveBeenCalled();
  });

  it("simulates the full decision once, closes processing and notifies the owning agency only", async () => {
    const { put, remove, captured } = await simulateCanonicalDecision();
    expect(process.env.VFS_CHINA_AUTO_DECISION_ENABLED).toBe("false");
    await expectOutcome(signedRequest(mailInput()), "APPROVED");
    await expectOutcome(signedRequest(mailInput()), "ALREADY_PROCESSED");
    expect(put).toHaveBeenCalledExactlyOnceWith(expect.any(String), Buffer.from(pdf), "application/pdf");
    expect(remove).not.toHaveBeenCalled();
    const queryFor = (part: string) => captured.find(({ text }) => text.includes(part));
    expect(queryFor('insert into "documents"')?.values).toEqual(expect.arrayContaining([
      dossier.id, "certificate-type", "ACCEPTED", createHash("sha256").update(pdf).digest("hex"),
    ]));
    const closing = queryFor('update "applications"');
    expect(closing?.text).toContain('"decision_at" =');
    expect(closing?.values).toEqual(expect.arrayContaining([dossier.id, "approved", expect.stringMatching(/^\d{4}-/)]));
    const at = /"decision_at" = \$(\d+)/.exec(closing!.text);
    const decisionAt = new Date(closing!.values[Number(at![1]) - 1] as string);
    const submittedAt = new Date(decisionAt.getTime() - 3_600_000);
    const elapsed = { submittedAt, decisionAt, statusSince: decisionAt, isTerminal: true };
    expect(applicationElapsedMs(elapsed, decisionAt)).toBe(3_600_000);
    expect(applicationElapsedMs(elapsed, new Date(decisionAt.getTime() + 86_400_000))).toBe(3_600_000);
    expect(queryFor('update "document_requests"')?.values).toContain("CANCELLED");
    expect(queryFor('insert into "application_status_history"')?.values).toEqual(expect.arrayContaining(["processing", "approved"]));
    expect(queryFor('insert into "audit_logs"')?.values).toContain("APPLICATION_DECISION_RECORDED");
    const recipients = queryFor('from "users"');
    expect(recipients?.text).toMatch(/"agency_id" = .* and .*"status" = .* and .*"role" in /);
    expect(recipients?.text).toMatch(/"activation_pending" = .* and .*"must_change_password" = /);
    expect(recipients?.values).toEqual([dossier.agencyId, "ACTIVE", false, false, "AGENCY_ADMIN", "AGENCY_USER"]);
    const notices = captured.filter(q => q.text.startsWith('insert into "notifications"'));
    expect(notices).toHaveLength(1);
    expect(notices[0]!.values.filter(x => x === "APPLICATION_DECISION")).toHaveLength(2);
    expect(notices[0]!.values.filter(x => x === dossier.agencyId)).toHaveLength(2);
    expect(notices[0]!.values).toEqual(expect.arrayContaining(["owner-admin", "owner-user", dossier.id]));
    expect(ledger).toMatchObject([{ status: "COMPLETED" }]);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("blocks a pending cancellation under the dossier lock and removes the staged certificate", async () => {
    const { put, remove, captured } = await simulateCanonicalDecision(false, true);
    const attempt = vi.spyOn(decisions, "recordApplicationDecision");
    await expectOutcome(signedRequest(mailInput()), "REVIEW_REQUIRED");
    await expect(attempt.mock.results[0]!.value).rejects.toMatchObject({ code: "BAD_STATE" });
    expect(put).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledExactlyOnceWith(put.mock.calls[0]![0]);
    expect(captured).toEqual([]);
    expect(ledger).toMatchObject([{ status: "REVIEW_REQUIRED" }]);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("simulates removal of the staged PDF when a mandatory embassy step is missing", async () => {
    const { put, remove, captured } = await simulateCanonicalDecision(true);
    const attempt = vi.spyOn(decisions, "recordApplicationDecision");
    await expectOutcome(signedRequest(mailInput()), "REVIEW_REQUIRED");
    await expect(attempt.mock.results[0]!.value).rejects.toMatchObject({ code: "EMBASSY_REQUIRED" });
    expect(put).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledExactlyOnceWith(put.mock.calls[0]![0]);
    expect(captured).toEqual([]);
    expect(ledger).toMatchObject([{ status: "REVIEW_REQUIRED" }]);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("requires the certificate heading before a business decision even with all three identifiers", async () => {
    const { decision } = simulateDormantDecisionPath();
    const fieldsOnly = certificateText.slice(certificateText.indexOf("Certificate No."));
    await expectOutcome(signedRequest({ ...mailInput(), certificateText: fieldsOnly }), "REVIEW_REQUIRED");
    expect(decision).not.toHaveBeenCalled();
    expect(ledger).toEqual([]);
    expect(reads).toEqual([]);
  });

  it("T10 reclaims an expired certificate lease without creating a second ledger entry", async () => {
    const { decision, result } = simulateDormantDecisionPath();
    decision.mockImplementationOnce(async (input) => {
      await input.assertEligibility?.(db as never, dossier);
      return result;
    });
    ledger = [{
      id: mailInput().gmailMessageId,
      reference,
      hash: createHash("sha256").update(pdf).digest("hex"),
      applicationId: dossier.id,
      status: "PROCESSING",
      attempt: 1,
      leasedUntil: new Date(Date.now() - 60_000).toISOString(),
    }];
    await expectOutcome(signedRequest({ ...mailInput(), gmailMessageId: "synthetic_message_002" }), "APPROVED");
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ attempt: 2, status: "COMPLETED" });
  });

  it("T10 revalidates VFS passport evidence in the canonical decision transaction", async () => {
    const { decision, result } = simulateDormantDecisionPath();
    decision.mockImplementationOnce(async (input) => {
      candidates[0]!.evidenceDocumentId = null;
      await input.assertEligibility?.(db as never, dossier);
      return result;
    });
    await expectOutcome(signedRequest(mailInput()), "REVIEW_REQUIRED");
    expect(ledger[0]!.status).toBe("REVIEW_REQUIRED");
    expect(reads.filter((query) => query.includes("join lateral")).map((query) => query.includes("for share")))
      .toEqual([false, true]);
  });

  it("T10 late completion cannot update a newer ledger lease", async () => {
    const { decision, result } = simulateDormantDecisionPath();
    decision.mockImplementationOnce(async (input) => {
      await input.assertEligibility?.(db as never, dossier);
      ledger[0]!.attempt = 2;
      return result;
    });
    await expectOutcome(signedRequest(mailInput()), "APPROVED");
    expect(ledger[0]).toMatchObject({ attempt: 2, status: "PROCESSING" });
  });
});
