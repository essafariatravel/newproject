import review from "../docs/operations/vfs-china-review.json";
import path from "node:path";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { extractVerifiedPassportMrz } from "@/lib/passport-mrz";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { Pool } from "pg";
import { expect, it, vi } from "vitest";
import { applyMigrations } from "../scripts/lib/migrations";
import { digest, mailId, pilotId, pilotProfile, pilotRequest, service, setPilot } from "./helpers/vfs-pilot";
import { fakeIssuers, tokenFor } from "./helpers/vfs-identity";
import type { AuthUser } from "@/lib/types";

vi.mock("server-only", () => ({}));
const reference = "ALGTEST02600000001", form = "000000260000000001";
const passport = "L898902C3"; // ICAO specimen
const text = "P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10";
const certificateText = ["Visa Application Certificate", "SYNTHETIC ONLY",
  "Certificate No. " + reference, "Application Form No. " + form, "Passport No. " + passport].join("\n");
const p = pilotProfile(), staffId = pilotId(11);
const id = p.applicationId, other = pilotId(5), agencyB = pilotId(6), userA = pilotId(7), userB = pilotId(8);

async function pdf(content: string) {
  const doc = await PDFDocument.create();
  if (content === text) {
    const font = await doc.embedFont(StandardFonts.Courier), page = doc.addPage([670, 290]);
    page.drawText("SPECIMEN - TEST ONLY", { font, size: 14, x: 42, y: 245 });
    page.drawText(content, { font, size: 17, x: 42, y: 92, lineHeight: 25.5 });
  } else {
    doc.addPage().drawText(content, { size: 12, x: 30, y: 520 });
  }
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function fixtures(pool: Pool, bytes: Buffer) {
  await pool.query("insert into agencies(id,legal_name,email,status,balance,currency) values($1,'Lab A','a@example.invalid','ACTIVE',0,'DZD'),($2,'Lab B','b@example.invalid','ACTIVE',0,'DZD')", [p.agencyId, agencyB]);
  await pool.query("insert into users(id,email,password_hash,name,role,agency_id,status,must_change_password,activation_pending,username) values " +
    "($1,'a@example.invalid','!','Synthetic A','AGENCY_ADMIN',$2,'ACTIVE',false,false,'fixture_a'), " +
    "($3,'b@example.invalid','!','Synthetic B','AGENCY_ADMIN',$4,'ACTIVE',false,false,'fixture_b'), " +
    "($5,'ocr@example.invalid','!','OCR','VISA_AGENT',null,'ACTIVE',false,false,null), " +
    "($6,'staff@example.invalid','!','Human staff','VISA_AGENT',null,'ACTIVE',false,false,null)",
    [userA, p.agencyId, userB, agencyB, p.actorId, staffId]);
  await pool.query("insert into statuses(code,name,is_terminal,is_draft,active) values('IN_PROCESS','Open',false,false,true),('APPROVED','Approved',true,false,true) on conflict(code) do nothing");
  await pool.query("insert into status_transitions(from_status_id,to_status_id,scope) select f.id,t.id,'STAFF' from statuses f,statuses t where f.code='IN_PROCESS' and t.code='APPROVED' on conflict do nothing");
  await pool.query("insert into document_types(code,name,active,agency_uploadable) values('PASSPORT','Passport',true,true),('DECISION_VISA_APPROVAL','Visa approval',true,false) on conflict(code) do nothing");
  await pool.query("insert into countries(name,iso2,region) values('China','CN','Asia');insert into visa_categories(name,code) values('Lab','QA_TOURIST');insert into priorities(name,code) values('Standard','QA_STANDARD')");
  const t = (await pool.query("insert into visa_types(country_id,category_id,name,code,processing_min_days,processing_max_days,fee,currency,embassy_applicability) select c.id,v.id,'China synthetic','QA_CHINA',1,5,100,'DZD','NOT_APPLICABLE' from countries c,visa_categories v where c.iso2='CN' and v.code='QA_TOURIST' returning id,country_id")).rows[0];
  for (const [app, agency, owner, traveler] of [[id, p.agencyId, userA, pilotId(9)], [other, agencyB, userB, pilotId(10)]]) {
    await pool.query("insert into applications(id,reference,agency_id,country_id,visa_type_id,status_id,priority_id,visa_type_name,visa_type_code,category_name,country_name,fee,currency,processing_min_days,processing_max_days,created_by,submitted_at,created_at,submitted_price,submitted_currency,effective_price) select $1,$2,$3,$4,$5,s.id,pr.id,'China synthetic','QA_CHINA','Lab','China',100,'DZD',1,5,$6,now()-interval '90 minutes',now()-interval '100 minutes',100,'DZD',100 from statuses s,priorities pr where s.code='IN_PROCESS' and pr.code='QA_STANDARD'", [app, app === id ? "LAB-A-01" : "LAB-B-02", agency, t.country_id, t.id, owner]);
    await pool.query("insert into applicants(id,application_id,first_name,last_name,full_name,nationality) values($1,$2,'Synthetic','Sample','Synthetic Sample','UTO')", [traveler, app]);
    await pool.query("insert into application_status_history(application_id,to_status_id,changed_by,reason,created_at) select $1,id,$2,'Synthetic',now()-interval '85 minutes' from statuses where code='IN_PROCESS'", [app, p.actorId]);
  }
  const storage = "visa-documents/" + id + "/" + p.documentId;
  await pool.query("insert into document_blobs(key,mime_type,size_bytes,data) values($1,'application/pdf',$2,$3)", [storage, bytes.length, bytes]);
  await pool.query("insert into documents(id,application_id,applicant_id,document_type_id,original_filename,mime_type,size_bytes,storage_key,status,uploaded_by,sha256) select $1,$2,$3,id,'TEST.pdf','application/pdf',$4,$5,'ACCEPTED',$6,$7 from document_types where code='PASSPORT'", [p.documentId, id, pilotId(9), bytes.length, storage, userA, digest(bytes)]);
}

// Standalone, opt-in, disposable database only. No application URL is accepted.
it.skipIf(!process.env.VFS_LOCAL_NONCE)("exercises the restricted pilot on local PostgreSQL with two synthetic agencies", async ({ annotate }) => {
  const nonce = process.env.VFS_LOCAL_NONCE!, port = Number(process.env.VFS_LOCAL_PORT);
  expect(nonce).toMatch(/^[0-9a-f]{32}$/);
  expect(port).toBeGreaterThan(1024);
  expect([5432, 5434, 6543]).not.toContain(port);
  const pool = new Pool({
    database: "vfs_synthetic", host: "127.0.0.1", port, user: "postgres",
    password: process.env.VFS_LOCAL_DB_KEY, max: 4, options: "-c search_path=pg_catalog,visa_os",
  });
  try {
    const { rows: [guard] } = await pool.query("select current_setting('vfs.lab',true)=$1 and inet_server_addr()='127.0.0.1' and current_database()='vfs_synthetic' and to_regnamespace('visa_os') is null as ok", [nonce]);
    expect(guard.ok).toBe(true);
    await pool.query("create role anon nologin; create role authenticated nologin; create role service_role nologin");
    await applyMigrations(pool, path.resolve("migrations"), "visa_os");
    await applyMigrations(pool, path.resolve("migrations/candidates"), "visa_os");
    expect((await pool.query("select name from schema_migrations order by name")).rows.map(r => r.name)).toEqual(review.registryNames);
    // This schema already exists on the live portal. Install it only in this empty lab.
    await pool.query(readFileSync("src/lib/visa-os-gmail/limites/proposition.sql", "utf8"));
    const outbox = async () => (await pool.query(
      "select kind, source_id, scope_id, agency_id, recipient_id, state, attempts from visa_os_mail.outbox",
    )).rows;
    expect(await applyMigrations(pool, path.resolve("migrations/vfs-china"), "visa_os", { hashes: review.pendingInOrder }))
      .toEqual(Object.keys(review.pendingInOrder));
    expect((await pool.query("select count(*)::int n from schema_migrations")).rows[0].n).toBe(45);
    const specimen = await pdf(text), certificate = await pdf(certificateText);
    await fixtures(pool, specimen);
    vi.resetModules();
    // Exercise the live portal's transactional outbox on the disposable cluster.
    // Only the mail configuration is simulated. No delivery worker can contact Gmail.
    vi.doMock("@/lib/visa-os-gmail/mail-runtime.mjs", async () => {
      const { randomBytes } = await import("node:crypto");
      const config = {
        VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "codex/vfs-china-production-20261228",
        DATABASE_SCHEMA: "visa_os", TRANSACTIONAL_EMAIL_APP_ORIGIN: "https://visa.essafariavoyages.com",
        TRANSACTIONAL_EMAIL_PROVIDER: "gmail-api", VISA_OS_GMAIL_MODE: "transactional",
        VISA_OS_GMAIL_UPDATES: "1", VISA_OS_GMAIL_QUEUE_KEY: randomBytes(32).toString("base64url"),
        VISA_OS_GMAIL_CLIENT_ID: "offline-client", VISA_OS_GMAIL_CLIENT_SECRET: "offline-secret",
        VISA_OS_GMAIL_REFRESH_TOKEN: "offline-refresh",
      };
      return { mailEnvironment: () => config };
    });
    vi.doMock("@/lib/visa-os-gmail/worker", () => ({ runMailWorker: vi.fn() }));
    vi.stubEnv("DATABASE_SCHEMA", "visa_os");
    vi.stubGlobal("__evosPool", pool);
    const data = await import("@/lib/db");
    expect(data.pool).toBe(pool);
    const ocr = await import("@/app/api/integrations/vfs-china/ocr/route");
    const mail = await import("@/app/api/integrations/vfs-china/mail/route");
    const bind = await import("@/lib/vfs-china-bindings");
    const { pilotMailState } = await import("@/lib/vfs-pilot-mail-state");
    const { requirePilotProfile } = await import("@/lib/vfs-pilot-profile");
    const { vfsServiceActor } = await import("@/lib/vfs-integration-auth");
    await fakeIssuers();
    const scope = { ...p, documentSha256: digest(specimen), certificateSha256: digest(certificate) };
    setPilot(scope);
    const ocrToken = await tokenFor("ocr"), mailToken = await tokenFor("mail");
    const queue = () => ocr.GET(pilotRequest(service + "ocr?action=queue", ocrToken));
    const file = (document = p.documentId) => ocr.GET(pilotRequest(service + "ocr?action=file&documentId=" + document, ocrToken));
    let ocrText = text;
    const submit = () => ocr.POST(pilotRequest(service + "ocr", ocrToken, JSON.stringify({
      documentId: p.documentId, ocrText, extractorVersion: "synthetic-v1",
    })));
    const intake = (mode = "dry-run", patch = {}) => mail.POST(pilotRequest(service + "mail", mailToken, JSON.stringify({
      gmailMessageId: mailId, from: "VFS <service@visaforchina.org>", recipients: ["VISA OS <visa@essafariavoyages.com>"],
      subject: "Online review completed / 线上审核完成", body: "Application " + reference + " has completed the online review.",
      pdfFilename: reference + ".pdf", pdfBase64: certificate.toString("base64"), certificateText,
      gmailDmarcVerified: true, pilotMode: mode, ...patch,
    })));
    const count = async (table: string) => (await pool.query("select count(*)::int n from " + table)).rows[0].n;
    // A staff login or a re-enabled password must never become a machine account.
    await pool.query("update users set password_hash='fixture-login' where id=$1", [p.actorId]);
    await expect(vfsServiceActor()).rejects.toMatchObject({code:"NOT_CONFIGURED"});
    await pool.query("update users set password_hash='!', last_login_at=now() where id=$1", [p.actorId]);
    await expect(vfsServiceActor()).rejects.toMatchObject({code:"NOT_CONFIGURED"});
    await pool.query("update users set last_login_at=null where id=$1", [p.actorId]);
    const { createSession } = await import("@/lib/auth");
    const { staffUserIds } = await import("@/lib/notifications");
    await expect(createSession(p.actorId)).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect(await count("sessions")).toBe(0);
    expect(await staffUserIds()).not.toContain(p.actorId);
    await annotate("PILOT_STEP identity_no_interactive_session no_staff_delivery no_password no_previous_login");
    const actor = await vfsServiceActor();
    expect((await queue()).status).toBe(200);
    expect(await (await queue()).json()).toEqual({ documents: [] });
    const staff = { ...actor, id: staffId, name: "Human staff", email: "staff@example.invalid", username: null };
    await expect(bind.saveVfsChinaReference(id, reference, actor)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(bind.saveVfsChinaReference(other, reference, staff)).rejects.toBeDefined();
    await expect(bind.saveVfsChinaReference(id, form, staff)).rejects.toBeDefined();
    await pool.query("insert into vfs_china_bindings(application_id,vfs_reference,saved_by) values($1,$2,$3)", [id, reference, p.actorId]);
    expect(await (await queue()).json()).toEqual({ documents: [] });
    expect((await file()).status).toBe(404);
    await pool.query("delete from vfs_china_bindings where application_id=$1", [id]);
    expect(await bind.saveVfsChinaReference(id, reference, staff)).toBe("CREATED");
    await annotate("PILOT_STEP manual_binding_only machine_binding_refused");
    const agency = (agencyId: string) => ({ agencyId, role: "AGENCY_ADMIN", mustChangePassword: false } as AuthUser);
    expect(await bind.readAgencyVfsChinaReference(id, agency(p.agencyId))).toBe(reference);
    expect(await bind.readAgencyVfsChinaReference(id, agency(agencyB))).toBeNull();
    expect(await bind.readAgencyVfsChinaReference(other, agency(p.agencyId))).toBeNull();
    const { request } = await import("./helpers/request");
    const { readRegisterSection } = await import("@/app/portal/applications/register-actions");
    const { GET: getDocument } = await import("@/app/api/documents/[id]/route");
    const byId = (doc: string) => getDocument(new Request("https://local.invalid/api/documents/" + doc),
      { params: Promise.resolve({ id: doc }) });
    const owner = await createSession(userA);
    const otherAgency = await createSession(userB);
    try {
      request.cookie = "";
      expect((await byId(p.documentId)).status).toBe(401);
      request.cookie = owner.token;
      expect(await readRegisterSection(id, "activity")).toMatchObject({ kind: "activity", vfs: reference });
      expect((await byId(p.documentId)).status).toBe(200);
      request.cookie = otherAgency.token;
      expect(await readRegisterSection(other, "activity")).toMatchObject({ kind: "activity", vfs: null });
      for (const section of ["activity", "documents", "finance", "messages"]) {
        await expect(readRegisterSection(id, section)).rejects.toThrow("Unavailable");
      }
      expect((await byId(p.documentId)).status).toBe(404);
    } finally { request.cookie = ""; }
    await annotate("PILOT_STEP register_ownership four_sections_private docs_anonymous_401 owner_200 non_owner_404");
    expect(await (await queue()).json()).toEqual({ documents: [{ id: p.documentId, mime: "application/pdf" }] });
    expect((await file(pilotId(90))).status).toBe(404);
    for (const change of [{ agencyId: agencyB }, { applicationId: other }, { documentSha256: digest("other") }, { bindingSha256: digest(form) }]) {
      setPilot({ ...scope, ...change });
      expect((await file()).status).toBe(404);
      expect((await submit()).status).toBe(404);
    }
    setPilot(scope);
    const read = await file();
    expect(read.status).toBe(200);
    const downloaded = Buffer.from(await read.arrayBuffer());
    expect(digest(downloaded)).toBe(scope.documentSha256);
    const python = process.env.VFS_NATIVE_TEST_PY;
    if (python) {
      const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
        /^(PATH|TEMP|TMP|TMPDIR|SYSTEMROOT|WINDIR|LANG|TESSDATA_PREFIX|HOME)$/i.test(name)));
      const native = spawnSync(python, ["-I", "-B", "-X", "utf8", "tests/helpers/vfs-native-ocr.py"], {
        env: { ...env, NODE_ENV: "test" }, input: downloaded, encoding: "utf8", windowsHide: true, timeout: 90000, maxBuffer: 400000,
      });
      const nativeError = (native.error as NodeJS.ErrnoException | undefined)?.code;
      expect(native.status, nativeError ?? native.signal ?? "native OCR process").toBe(0);
      ocrText = native.stdout;
      expect(extractVerifiedPassportMrz(ocrText)?.passportNumber === passport).toBe(true);
      await annotate("PILOT_STEP signed_download native_poppler_tesseract mrz_valid");
    }
    expect(await (await submit()).json()).toEqual({ outcome: "VERIFIED_DRY_RUN" });
    expect(await count("passport_mrz_evidence")).toBe(0);
    expect(await pilotMailState(requirePilotProfile())).toBe("WAITING_FOR_MRZ");
    expect((await pool.query("select passport_number from applicants where application_id=$1", [id])).rows[0].passport_number).toBeNull();
    await annotate("PILOT_STEP OCR scoped_queue_200 exact_pdf dry_run_without_identity_write");
    setPilot({ ...scope, ocr: "record" });
    expect(await (await submit()).json()).toEqual({ outcome: "RECORDED" });
    expect(await (await submit()).json()).toEqual({ outcome: "UNCHANGED" });
    expect(await count("passport_mrz_evidence")).toBe(1);
    expect(await pilotMailState(requirePilotProfile())).toBe("READY");
    expect(await (await queue()).json()).toEqual({ documents: [] });
    expect((await file()).status).toBe(404);
    expect(await (await intake()).json()).toEqual({ outcome: "MATCHED_DRY_RUN" });
    expect(await outbox()).toEqual([]);
    expect(await count("vfs_china_mail_events")).toBe(0);
    expect(await count("documents")).toBe(1);
    expect(await count("notifications")).toBe(0);
    await annotate("PILOT_STEP RECORDED UNCHANGED single_mrz MATCHED_DRY_RUN no_event_no_decision");
    const mode = "one-certificate";
    setPilot({ ...scope, mode });
    expect((await file()).status).toBe(404);
    expect((await submit()).status).toBe(404);
    expect(await (await queue()).json()).toEqual({ documents: [] });
    for (const change of [
      { pilotMode: "dry-run" }, { previewDryRun: true }, { gmailMessageId: "another_message" },
      { certificateText: certificateText.replace(passport, "Z2345678") }, { pdfBase64: specimen.toString("base64") },
    ]) expect(await (await intake(mode, change)).json()).toEqual({ outcome: "REVIEW_REQUIRED" });
    await pool.query("insert into vfs_china_bindings(application_id,vfs_reference,saved_by) values($1,$2,$3)", [other, form, p.actorId]);
    expect(await (await intake(mode)).json()).toEqual({ outcome: "REVIEW_REQUIRED" });
    await pool.query("delete from vfs_china_bindings where application_id=$1", [other]);
    expect(await count("vfs_china_mail_events")).toBe(0);
    await annotate("PILOT_STEP mail_drift_rejected cross_agency_reference_collision_refused");
    await pool.query("update users set status='SUSPENDED' where id=$1", [userA]);
    expect(await (await intake(mode)).json()).toEqual({ outcome: "REVIEW_REQUIRED" });
    expect(await count("vfs_china_mail_events")).toBe(0);
    expect(await count("documents")).toBe(1);
    expect(await count("notifications")).toBe(0);
    expect(await outbox()).toEqual([]);
    await pool.query("update users set status='ACTIVE' where id=$1", [userA]);
    await annotate("PILOT_STEP no_eligible_owner_no_approval");
    const send = async () => (await intake(mode)).json();
    const results = (await Promise.all([send(), send()])).map(result => result.outcome);
    expect(results).toContain("APPROVED");
    expect(results.filter(x => x === "APPROVED")).toHaveLength(1);
    expect(["PROCESSING", "ALREADY_PROCESSED", "REVIEW_REQUIRED"]).toContain(results.find(x => x !== "APPROVED"));
    expect(await send()).toEqual({ outcome: "ALREADY_PROCESSED" });
    expect(await pilotMailState(requirePilotProfile())).toBe("COMPLETED");
    const decision = (await pool.query("select code,is_terminal from applications a join statuses s on s.id=a.status_id where a.id=$1", [id])).rows[0];
    expect(decision).toMatchObject({ code: "APPROVED", is_terminal: true });
    const note = (await pool.query("select user_id,agency_id,application_id from notifications where type='APPLICATION_DECISION'")).rows;
    expect(note).toEqual([{ user_id: userA, agency_id: p.agencyId, application_id: id }]);
    expect(await outbox()).toEqual([{
      kind: "APPLICATION_DECISION", source_id: id, scope_id: id, agency_id: p.agencyId,
      recipient_id: userA, state: "ready", attempts: 0,
    }]);
    await annotate("PILOT_STEP dry_run_zero_outbox decision_single_owner_intent duplicate_suppressed no_dispatch");
    expect((await pool.query("select status,attempts,pdf_sha256 from vfs_china_mail_events")).rows)
      .toEqual([{ status: "COMPLETED", attempts: 1, pdf_sha256: scope.certificateSha256 }]);
    expect((await pool.query("select count(*)::int n from documents d join document_blobs b on d.storage_key=b.key where d.application_id=$1 and d.sha256=$2 and b.data=$3", [id, scope.certificateSha256, certificate])).rows[0].n).toBe(1);
    expect(await count("wallet_transactions")).toBe(0);
    expect((await pool.query("select code from applications a join statuses s on s.id=a.status_id where a.id=$1", [other])).rows[0].code).toBe("IN_PROCESS");
    const { processingDuration } = await import("@/app/portal/applications/case-workspace");
    const { rows: [timing] } = await pool.query(
      "select submitted_at, decision_at, completed_at from applications where id=$1", [id],
    );
    const elapsedAt = (now: Date) => processingDuration(timing.submitted_at, timing.decision_at,
      timing.completed_at, decision.is_terminal, now);
    expect(elapsedAt(new Date())).toMatchObject({ terminal: true, minutes: expect.any(Number) });
    expect(elapsedAt(new Date(Date.now() + 86_400_000))).toEqual(elapsedAt(new Date()));
    const { rows: [issued] } = await pool.query("select id from documents where sha256=$1", [scope.certificateSha256]);
    try {
      request.cookie = otherAgency.token;
      expect((await byId(issued.id)).status).toBe(404);
      request.cookie = owner.token;
      const response = await byId(issued.id);
      expect(response.status).toBe(200);
      expect(digest(Buffer.from(await response.arrayBuffer()))).toBe(scope.certificateSha256);
    } finally { request.cookie = ""; }
    await annotate("PILOT_STEP timer_stopped_24h certificate_verified_bytes_owner_200 non_owner_404");
    await annotate("PILOT_STEP sandbox_only one_certificate one_notification duplicate_denied zero_wallet_movements");
  } finally {
    vi.doUnmock("@/lib/visa-os-gmail/mail-runtime.mjs");
    vi.doUnmock("@/lib/visa-os-gmail/worker");
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
    await pool.end();
  }
}, 120_000);
