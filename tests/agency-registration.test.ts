import { afterEach, describe, expect, it, vi } from "vitest";
import { suiteSetup } from "./helpers/global-state";

suiteSetup();
afterEach(() => vi.restoreAllMocks());

import { db } from "@/lib/db";
import {
  agencyRegistrationDocuments,
  agencyRegistrationHistory,
  agencyRegistrations,
  agencies,
  auditLogs,
  authRateLimits,
  documentBlobs,
  notifications,
  users,
} from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  assertRegistrationRateLimit,
  fieldErrorsFrom,
  registrationFormSchema,
  submitAgencyRegistration,
  validateRegistrationFile,
  getRegistrationDuplicateCandidates,
} from "@/lib/registrations";
import { registrationCopy } from "@/lib/i18n";
import { submitRegistrationAction } from "@/app/actions/registrations";
import { nextIp, registrationData, registrationPdf, userByEmail } from "./helpers/fixtures";

const schemaEn = registrationFormSchema(registrationCopy("en").errors);

function parseOrThrow(input: unknown) {
  const parsed = schemaEn.safeParse(input);
  if (!parsed.success) throw new Error(`fixture should parse: ${parsed.error.message}`);
  return parsed.data;
}

async function countRegistrations(): Promise<number> {
  const rows = await db.select({ n: sql<number>`count(*)::int` }).from(agencyRegistrations);
  return rows[0]?.n ?? 0;
}

describe("public agency registration — validation", () => {
  it("rejects missing required fields with localized field errors", () => {
    const parsed = schemaEn.safeParse({});
    expect(parsed.success).toBe(false);
    const fieldErrors = fieldErrorsFrom(parsed.error!);
    for (const key of [
      "legalName", "phone", "email", "contactFirstName", "contactEmail", "contactPhone",
      "terms", "privacy", "accuracy",
    ]) {
      expect(fieldErrors[key], `missing error for ${key}`).toBeTruthy();
    }
    const schemaFr = registrationFormSchema(registrationCopy("fr").errors);
    const fr = schemaFr.safeParse({});
    const frErrors = fieldErrorsFrom(fr.error!);
    expect(frErrors.legalName).toBe("Ce champ est obligatoire.");
    const schemaAr = registrationFormSchema(registrationCopy("ar").errors);
    const ar = schemaAr.safeParse({});
    const arErrors = fieldErrorsFrom(ar.error!);
    expect(arErrors.legalName).toBe("هذا الحقل إلزامي.");
  });

  it("rejects invalid emails and normalizes valid ones", () => {
    const bad = schemaEn.safeParse({ ...registrationData(), contactEmail: "not-an-email" });
    expect(bad.success).toBe(false);
    expect(fieldErrorsFrom(bad.error!).contactEmail).toBeTruthy();

    const good = parseOrThrow({
      ...registrationData(),
      email: "  MixedCase@TestVoyages.example ",
      contactEmail: "Amine.Benali@TestVoyages.example",
    });
    expect(good.email).toBe("mixedcase@testvoyages.example");
    expect(good.contactEmail).toBe("amine.benali@testvoyages.example");
  });

  it("rejects invalid websites", () => {
    const bad = schemaEn.safeParse({ ...registrationData(), website: "https://!!! invalid url" });
    expect(bad.success).toBe(false);
    expect(fieldErrorsFrom(bad.error!).website).toBeTruthy();
  });

  it("strips control characters and caps oversized values (malicious input)", () => {
    const probe = "Best<script>alert(1)</script>" + String.fromCharCode(7) + " Voyages";
    const clean = parseOrThrow({
      ...registrationData(),
      legalName: probe,
      message: "line one\nline two",
    });
    expect(clean.legalName).not.toBe(probe);
    expect(clean.legalName).not.toMatch(/[\u0000-\u001F]/);
    expect(clean.message).toBe("line one\nline two"); // legitimate newlines survive
    expect(clean.legalName).toContain("<script>"); // stored as inert text; React escapes on render

    const huge = schemaEn.safeParse({ ...registrationData(), legalName: "x".repeat(5000) });
    expect(huge.success).toBe(false);
    expect(fieldErrorsFrom(huge.error!).legalName).toBeTruthy();
  });

  it("mass-assignment: privileged keys are stripped from the public input model", () => {
    const parsed = parseOrThrow({
      ...registrationData(),
      role: "SUPER_ADMIN",
      permissions: "all",
      agencyId: "11111111-1111-1111-1111-111111111111",
      status: "APPROVED",
      balance: "999999",
      credit: "5000",
      internalNotes: "hacked",
      reviewedBy: "22222222-2222-2222-2222-222222222222",
    });
    for (const forbidden of ["role", "permissions", "agencyId", "status", "balance", "credit", "internalNotes", "reviewedBy"]) {
      expect(forbidden in parsed, `${forbidden} must not survive parsing`).toBe(false);
    }
  });
});

describe("public agency registration — document safety", () => {
  it("rejects oversized files", () => {
    expect(() =>
      validateRegistrationFile({
        category: "OTHER",
        name: "big.pdf",
        type: "application/pdf",
        size: 10 * 1024 * 1024 + 1,
        data: Buffer.alloc(11),
      }),
    ).toThrowError(expect.objectContaining({ code: "FILE_TOO_LARGE" }) as Error);
  });

  it("rejects unsupported MIME types", () => {
    expect(() =>
      validateRegistrationFile({
        category: "OTHER",
        name: "page.html",
        type: "text/html",
        size: 11,
        data: Buffer.from("<script></script>"),
      }),
    ).toThrowError(expect.objectContaining({ code: "FILE_TYPE" }) as Error);
  });

  it("rejects content that does not match the declared type (magic bytes)", () => {
    const fakePdf = {
      category: "COMMERCIAL_REGISTRATION" as const,
      name: "fake.pdf",
      type: "application/pdf",
      size: 24,
      data: Buffer.from("this is plain text, not a pdf"),
    };
    expect(() => validateRegistrationFile(fakePdf)).toThrowError(
      expect.objectContaining({ code: "FILE_CONTENT" }) as Error,
    );
  });

  it("rejects path-like file names", () => {
    expect(() =>
      validateRegistrationFile({ ...registrationPdf(), name: "../../etc/passwd" }),
    ).toThrowError(expect.objectContaining({ code: "FILE_NAME" }) as Error);
  });

  it("accepts a real PDF upload through the service and stores it privately", async () => {
    const before = await countRegistrations();
    const data = registrationData({ locale: "fr" });
    const files = [registrationPdf("COMMERCIAL_REGISTRATION"), registrationPdf("AGENCY_LICENCE", "licence-agence.pdf")];
    const ip = nextIp();
    const result = await submitAgencyRegistration({ data, files, ipAddress: ip });
    expect(result.reference).toMatch(/^AGR-\d{4}-[A-Z0-9]{6}$/);
    expect(await countRegistrations()).toBe(before + 1);

    const reg = (await db.select().from(agencyRegistrations).where(eq(agencyRegistrations.id, result.id)))[0]!;
    expect(reg.status).toBe("PENDING");
    expect(reg.locale).toBe("fr");
    expect(reg.termsAccepted && reg.privacyAcknowledged && reg.infoConfirmed).toBe(true);
    expect(reg.consentedAt).not.toBeNull();
    // nothing privileged was created
    expect(reg.agencyId).toBeNull();
    expect(reg.adminUserId).toBeNull();
    expect(reg.internalNotes).toBeNull();
    expect(reg.rejectionReason).toBeNull();
    expect(reg.ipAddress).toBeNull();

    const docs = await db
      .select()
      .from(agencyRegistrationDocuments)
      .where(eq(agencyRegistrationDocuments.registrationId, result.id));
    expect(docs).toHaveLength(2);
    const blobs = await db.select().from(documentBlobs).where(eq(documentBlobs.key, docs[0]!.storageKey));
    expect(blobs).toHaveLength(1);
    expect(blobs[0]!.data.subarray(0, 4).toString("latin1")).toBe("%PDF");

    const history = await db
      .select()
      .from(agencyRegistrationHistory)
      .where(eq(agencyRegistrationHistory.registrationId, result.id));
    expect(history).toHaveLength(1);
    expect(history[0]!.toStatus).toBe("PENDING");
    expect(history[0]!.actorId).toBeNull();

    // staff were notified through the existing notification mechanism
    const notifs = await db
      .select()
      .from(notifications)
      .innerJoin(users, eq(notifications.userId, users.id))
      .where(eq(notifications.type, "REGISTRATION_SUBMITTED"));
    const roles = new Set(notifs.map((n) => n.users.role));
    expect(roles.has("SUPER_ADMIN")).toBe(true);
    expect(roles.has("ADMIN")).toBe(true);
    expect(roles.has("ACCOUNTING")).toBe(true);
    expect(roles.has("VISA_AGENT")).toBe(true);

    const audit = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, "AGENCY_REGISTRATION_SUBMITTED"));
    const submittedAudit = audit.find((a) => a.entityId === result.id && a.actorId === null);
    expect(submittedAudit).toBeDefined();
    expect(submittedAudit!.ipAddress).toBeNull();

    // no agency, no user, no wallet activity was created by a public submission
    const createdAgencies = await db
      .select()
      .from(agencies)
      .where(sql`lower(${agencies.legalName}) = lower(${data.legalName})`);
    expect(createdAgencies).toHaveLength(0);
    const createdUsers = await db.select().from(users).where(eq(users.email, data.contactEmail));
    expect(createdUsers).toHaveLength(0);
  });
});

describe("public agency registration — duplicates & rate limiting", () => {
  it("rejects a second registration for the same email, independent of name or casing", async () => {
    const data = registrationData();
    const initial = await submitAgencyRegistration({ data, files: [], ipAddress: nextIp() });
    const before = await countRegistrations();
    const staffBefore = (await db.select().from(notifications).where(eq(notifications.type, "REGISTRATION_SUBMITTED"))).length;
    await expect(submitAgencyRegistration({
      data: { ...registrationData(), email: "  " + data.email.toUpperCase() + "  ", legalName: "Different Name Voyages" },
      files: [], ipAddress: nextIp(),
    })).rejects.toMatchObject({ code: "DUPLICATE" });
    expect(await countRegistrations()).toBe(before);
    expect((await db.select().from(notifications).where(eq(notifications.type, "REGISTRATION_SUBMITTED")))).toHaveLength(staffBefore);
    expect((await db.select().from(agencyRegistrations).where(eq(agencyRegistrations.id, initial.id)))).toHaveLength(1);
    for (const locale of ["en", "fr", "ar"] as const) {
      expect(registrationCopy(locale).errors.duplicate.length).toBeGreaterThan(30);
    }
  });
  it("preserves duplicate detection for Staff when company names match but email differs", async () => {
    const data = registrationData();
    const first = await submitAgencyRegistration({ data, files: [], ipAddress: nextIp() });
    const second = await submitAgencyRegistration({
      data: { ...registrationData(), legalName: data.legalName },
      files: [], ipAddress: nextIp(),
    });
    const matches = await getRegistrationDuplicateCandidates(second.id, await userByEmail("admin@test.example"));
    expect(matches.some((match) => match.id === first.id && match.signals.includes("name"))).toBe(true);
  });
  it("rejects resubmissions after refusal without changing historical status", async () => {
    const data = registrationData();
    const first = await submitAgencyRegistration({ data, files: [], ipAddress: nextIp() });
    await db.update(agencyRegistrations).set({ status: "REJECTED" }).where(eq(agencyRegistrations.id, first.id));
    await expect(submitAgencyRegistration({ data, files: [], ipAddress: nextIp() })).rejects.toMatchObject({ code: "DUPLICATE" });
    expect((await db.select().from(agencyRegistrations).where(eq(agencyRegistrations.id, first.id)))[0]!.status).toBe("REJECTED");
  });
  it("serializes concurrent submissions with the same email", async () => {
    const data = registrationData();
    const attempts = await Promise.allSettled([
      submitAgencyRegistration({ data, files: [], ipAddress: nextIp() }),
      submitAgencyRegistration({ data: { ...registrationData(), email: data.email }, files: [], ipAddress: nextIp() }),
    ]);
    expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = attempts.find((r) => r.status === "rejected");
    expect(rejected).toBeDefined();
    if (rejected?.status === "rejected") expect(rejected.reason).toMatchObject({ code: "DUPLICATE" });
    expect((await db.select().from(agencyRegistrations)
      .where(sql`lower(btrim(${agencyRegistrations.email})) = ${data.email}`))).toHaveLength(1);
  });
  it("database rejects direct duplicate writes without deleting existing applications", async () => {
    const data = registrationData();
    const first = await submitAgencyRegistration({ data, files: [], ipAddress: nextIp() });
    let directInsertError: unknown;
    try {
      await db.insert(agencyRegistrations).values({
        reference: "AGR-2099-DBDUP1",
        legalName: "Duplicated Via SQL",
        email: data.email,
        phone: data.phone,
        contactFirstName: "Other",
        contactLastName: "User",
        contactEmail: data.email,
        contactPhone: data.phone,
        businessType: "TRAVEL_AGENCY",
        termsAccepted: true,
        privacyAcknowledged: true,
        infoConfirmed: true,
      });
    } catch (error) { directInsertError = error; }
    expect(directInsertError).toBeDefined();
    const pgError = ((directInsertError as { cause?: unknown })?.cause ?? directInsertError) as
      { code?: string; constraint?: string };
    expect(pgError).toMatchObject({ code: "23505", constraint: "agency_registration_email_once" });
    expect((await db.select().from(agencyRegistrations).where(eq(agencyRegistrations.id, first.id)))).toHaveLength(1);
  });
  it("runs the email guard only through the scoped trigger after 0042", async () => {
    const { rows } = await db.execute(sql`
      select t.tgenabled as enabled, p.proname as handler,
        p.proconfig @> array['search_path=pg_catalog, ' || n.nspname]::text[] as pinned,
        has_function_privilege('anon',p.oid,'EXECUTE') as anonymous,
        has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated,
        exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
               where acl.grantee=0 and acl.privilege_type='EXECUTE') as public_execute
      from pg_trigger t
      join pg_class c on c.oid=t.tgrelid
      join pg_namespace n on n.oid=c.relnamespace
      join pg_proc p on p.oid=t.tgfoid and p.pronamespace=n.oid
      where t.tgrelid='agency_registrations'::regclass and t.tgname='agency_registration_email_once'
        and not t.tgisinternal
    `);
    expect(rows).toEqual([{
      enabled: "O", handler: "agency_registration_email_once_guard", pinned: true,
      anonymous: false, authenticated: false, public_execute: false,
    }]);
  });

  it("accepts a shared mailbox already used by a platform user", async () => {
    await expect(submitAgencyRegistration({ data: registrationData({contactEmail:"a-admin@test.example"}), files:[], ipAddress:nextIp() })).resolves.toHaveProperty("reference");
  });
  it("assists Staff with an existing partner name match", async () => {
    const submitted=await submitAgencyRegistration({data:registrationData({legalName:"Agency A Ltd"}),files:[],ipAddress:nextIp()});
    const matches=await getRegistrationDuplicateCandidates(submitted.id,await userByEmail("admin@test.example"));
    expect(matches.some((match)=>match.kind==="agency" && match.signals.includes("name"))).toBe(true);
  });
  it("rate limits abusive velocity from one source IP without persisting the raw IP", async () => {
    const ip = nextIp();
    const beforeCounters = (await db.select().from(authRateLimits)).length;
    for (let i = 0; i < 5; i += 1) {
      await submitAgencyRegistration({ data: registrationData(), files: [], ipAddress: ip });
    }
    await expect(
      submitAgencyRegistration({ data: registrationData(), files: [], ipAddress: ip }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await expect(assertRegistrationRateLimit(ip)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    const counters = await db.select().from(authRateLimits);
    expect(counters.length).toBeGreaterThanOrEqual(beforeCounters + 2);
    expect(counters.some((row) => row.key === ip)).toBe(false);
    const persisted = await db.select().from(agencyRegistrations).where(eq(agencyRegistrations.ipAddress, ip));
    expect(persisted).toHaveLength(0);
  });
});

describe("public registration action — anti-automation & safe errors", () => {
  function actionFormData(overrides: Record<string, string> = {}) {
    const data = registrationData();
    const form = new FormData();
    for (const [k, v] of Object.entries({
      ...data,
      contactLastName: "Benali",
      phoneCountry: "DZ",
      phone: "550123456",
      locale: "en",
      renderedAt: String(Date.now() - 10_000),
      termsVersion: "1",
      privacyVersion: "1",
      ...overrides,
    })) {
      if (typeof v === "string") form.set(k, v);
    }
    form.delete("locale"); // explicit below
    form.set("locale", overrides.locale ?? "en");
    return form;
  }

  it("silently discards honeypot submissions (bots learn nothing)", async () => {
    const before = await countRegistrations();
    await expect(submitRegistrationAction({}, actionFormData({ fax: "0049-555-123" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(await countRegistrations()).toBe(before);
    const spam = await db.select().from(auditLogs).where(eq(auditLogs.action, "AGENCY_REGISTRATION_SPAM"));
    expect(spam.length).toBeGreaterThan(0);
  });

  it("rejects inhuman submission speed", async () => {
    const form = actionFormData();
    form.set("renderedAt", String(Date.now()));
    const result = await submitRegistrationAction({}, form);
    expect(result.error).toBe(registrationCopy("en").errors.tooFast);
  });

  it("returns localized field errors (French) without creating a record", async () => {
    const before = await countRegistrations();
    const form = actionFormData({ locale: "fr", legalName: "", email: "bad" });
    form.delete("legalName");
    const result = await submitRegistrationAction({}, form);
    expect(result.fieldErrors?.legalName).toBe("Ce champ est obligatoire.");
    expect(result.fieldErrors?.email).toBeTruthy();
    expect(await countRegistrations()).toBe(before);
  });

  it("requires a family name and nine national digits on a new public request", async () => {
    const before = await countRegistrations();
    const result = await submitRegistrationAction({}, actionFormData({ locale: "fr", contactLastName: "", phone: "55012345" }));
    expect(result.fieldErrors?.contactLastName).toBe("Ce champ est obligatoire.");
    expect(result.fieldErrors?.phone).toBe("Vérifiez le numéro de téléphone.");
    expect(await countRegistrations()).toBe(before);
  });

  it("rejects invalid contact names and phone length before persisting a public request", async () => {
    const before = await countRegistrations();
    const result = await submitRegistrationAction({}, actionFormData({
      locale: "fr", contactFirstName: "123", contactLastName: "Benali!", phone: "5501234567",
    }));
    expect(result.fieldErrors).toMatchObject({
      contactFirstName: "Utilisez des lettres pour ce nom.",
      contactLastName: "Utilisez des lettres pour ce nom.",
      phone: "Vérifiez le numéro de téléphone.",
    });
    expect(await countRegistrations()).toBe(before);
  });

  it("enforces consent at the database level as a final backstop", async () => {
    await expect(
      db.insert(agencyRegistrations).values({
        reference: "AGR-2099-TSTCON",
        legalName: "Constraint Probe SARL",
        country: "Algeria",
        city: "Algiers",
        addressLine: "/dev/null",
        phone: "+213",
        email: "probe@example.com",
        commercialRegistrationNumber: "RC-X",
        contactFirstName: "A",
        contactLastName: "B",
        contactPosition: "C",
        contactEmail: "probe@example.com",
        contactPhone: "+213",
        businessType: "OTHER",
        termsAccepted: false,
        privacyAcknowledged: true,
        infoConfirmed: true,
      }),
    ).rejects.toThrow();
  });
});
