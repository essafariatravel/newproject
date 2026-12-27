// Exercise the actual service, storage and PostgreSQL transactions, stopping
// only at the server's mail boundary. No Gmail credentials or real addresses.
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import { suiteSetup } from "./helpers/global-state";
import { testConnectionString } from "./helpers/pg";
import { documentTypeIdByCode, nextIp, registrationData, registrationPdf, userByEmail } from "./helpers/fixtures";
import { paymentProof } from "./helpers/payment-proof";
import { db } from "@/lib/db";
import {
  accountRecoveryRequests, agencyRegistrations, applicants, applications,
  checklistItems, notifications, users, visaTypes,
} from "@/db/schema";
import {
  activateAccount, approveRegistration, rejectRegistration, requestMoreInformation,
  startRegistrationReview, submitAgencyRegistration,
} from "@/lib/registrations";
import {
  createRegistrationFollowup, resolveRegistrationFollowup, uploadRegistrationFollowup,
} from "@/lib/registration-followup";
import {
  issueAccessToken, requestAccountRecovery, resetAccountFromToken, resolveAccessToken,
} from "@/lib/account-recovery";
import { changeApplicationStatus, createDraftApplication, recordApplicationDecision, submitApplication } from "@/lib/applications";
import { requestAdditionalDocument } from "@/lib/document-requests";
import { uploadDocument } from "@/lib/documents";
import { adjustWallet } from "@/lib/wallet";
import { createTopupRequest, processTopupRequest } from "@/lib/topup";
import { applyPriceAdjustment } from "@/lib/price-adjustments";
import { decideApplicationCancellation, requestApplicationCancellation } from "@/lib/application-cancellations";

const mail = vi.hoisted(() => {
  // The repository shares a module registry between Vitest files.
  vi.resetModules();
  return {
    canSendActivation: vi.fn(() => false),
    queueGmailAccess: vi.fn<(input: { type: string; token: string; userId: string | null;
      agencyId: string | null; issuedTo: string }) => void>(),
    queueGmailUpdates: vi.fn<(ids: string[]) => void>(),
    queueRegistrationNotice: vi.fn(),
    queueAccountNotice: vi.fn(),
    queueStaffNotice: vi.fn(),
    queueRegistrationFollowup: vi.fn(),
    queuePriceChange: vi.fn(),
  };
});
vi.mock("@/lib/visa-os-gmail/portal-gmail", () => mail);

if (process.env.DATABASE_URL !== testConnectionString() || process.env.DATABASE_SCHEMA !== "public" ||
    process.env.STORAGE_PROVIDER !== "db" || process.env.VERCEL || process.env.VERCEL_ENV ||
    process.env.ESSAFARIA_LOCAL_TEST_PG === "1") throw Error("DISPOSABLE_MAIL_TEST_ONLY");
suiteSetup();

beforeEach(() => {
  vi.stubEnv("TRANSACTIONAL_EMAIL_PROVIDER", "gmail-api");
  vi.stubEnv("VISA_OS_GMAIL_ACCESS", "1");
  vi.stubEnv("VISA_OS_GMAIL_UPDATES", "1");
  vi.stubEnv("VISA_OS_GMAIL_STAFF", "1");
  vi.stubEnv("VISA_OS_GMAIL_REGISTRATIONS", "1");
  mail.canSendActivation.mockReturnValue(false);
});
afterEach(() => {
  vi.unstubAllEnvs();
  for (const fn of Object.values(mail)) fn.mockClear();
});
afterAll(() => {
  vi.doUnmock("@/lib/visa-os-gmail/portal-gmail");
  vi.resetModules();
});

const owner = () => userByEmail("superadmin@test.example");
const staff = () => userByEmail("admin@test.example");
const register = (data = registrationData()) =>
  submitAgencyRegistration({ data, files: [], ipAddress: nextIp() });

function expectNoMail() {
  for (const [key, fn] of Object.entries(mail)) if (key !== "canSendActivation") expect(fn).not.toHaveBeenCalled();
}

// Resolve only persisted IDs. Compare the exact audience rather than trusting
// the number of times an implementation happened to split a recipient batch.
async function expectEvents(kind: string, recipients: string[], applicationId?: string) {
  const ids = mail.queueGmailUpdates.mock.calls.flatMap(([batch]) => batch);
  expect(ids).toHaveLength(recipients.length);
  expect(new Set(ids).size).toBe(ids.length);
  const events = await db.select({ type: notifications.type, to: users.email, dossier: notifications.applicationId })
    .from(notifications).innerJoin(users, eq(notifications.userId, users.id)).where(inArray(notifications.id, ids));
  expect(events.map(row => row.to).sort()).toEqual([...recipients].sort());
  for (const event of events) {
    expect(event.type).toBe(kind);
    if (applicationId) expect(event.dossier).toBe(applicationId);
  }
  mail.queueGmailUpdates.mockClear();
}

const team = ["superadmin@test.example", "admin@test.example", "agent@test.example", "accounting@test.example"];
const agencyB = ["b-admin@test.example", "b-user@test.example"];

// Queueing inside the transaction would be observable even on this late
// failure. The deferred trigger runs after the business writes, at COMMIT.
async function abortCommit(table: "agency_registration_history" | "notifications", attempt: () => Promise<unknown>) {
  await db.execute(sql`create function public.fail_test_mail_commit() returns trigger language plpgsql
    as $$ begin raise exception 'synthetic mail commit failure'; end $$`);
  try {
    await db.execute(sql.raw(`create constraint trigger fail_test_mail_commit after insert on public.${table}
      deferrable initially deferred for each row execute function public.fail_test_mail_commit()`));
    try {
      await expect(attempt()).rejects.toThrow();
    } finally {
      await db.execute(sql.raw(`drop trigger fail_test_mail_commit on public.${table}`));
    }
  } finally {
    await db.execute(sql`drop function public.fail_test_mail_commit()`);
  }
}

describe("Gmail Preview · registration and account events", () => {
  it("does not queue on a failed commit, then issues one receipt and one staff event per recipient on retry", async () => {
    const data = registrationData({ locale: "ar" });
    await abortCommit("agency_registration_history", () => register(data));
    expectNoMail();
    expect(await db.select({ id: agencyRegistrations.id }).from(agencyRegistrations)
      .where(eq(agencyRegistrations.email, data.email))).toHaveLength(0);
    const { id } = await register(data);
    expect(mail.queueRegistrationNotice.mock.calls).toEqual([[id, "REGISTRATION_RECEIVED"]]);
    await expectEvents("REGISTRATION_SUBMITTED", team);
    await expect(register(data)).rejects.toMatchObject({ code: "DUPLICATE" });
    expect(mail.queueRegistrationNotice).toHaveBeenCalledTimes(1);
    expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
  });

  it("routes an information request and rejection by ID, without emitting internal notes or an access link", async () => {
    const { id } = await register();
    const actor = await staff();
    await requestMoreInformation(id, actor, "Confirm the office contact details.");
    await rejectRegistration(id, actor, "Unable to validate the supplied credentials.");
    await expect(rejectRegistration(id, actor, "A duplicate decision must not be sent.")).rejects.toMatchObject({ code: "INVALID_STATE" });
    expect(mail.queueRegistrationNotice.mock.calls).toEqual([
      [id, "REGISTRATION_RECEIVED"], [id, "REGISTRATION_INFORMATION"], [id, "REGISTRATION_DECLINED"],
    ]);
    expect(mail.queueGmailAccess).not.toHaveBeenCalled();
  });

  it("issues the administrative upload link and alerts staff exactly once when the final slot is filled", async () => {
    const { id } = await register();
    const actor = await staff();
    await startRegistrationReview(id, actor);
    const { token } = await createRegistrationFollowup({
      registrationId: id, actor, note: "Send both registration documents.",
      slots: [{ category: "COMMERCIAL_REGISTRATION", label: "Company record" }, { category: "OTHER", label: "Certificate" }],
    });
    expect(mail.queueRegistrationFollowup).toHaveBeenCalledTimes(1);
    expect(mail.queueRegistrationFollowup.mock.calls[0]?.[0]).toBe(id);
    expect(mail.queueRegistrationFollowup.mock.calls[0]?.[1] === token).toBe(true);
    const slots = (await resolveRegistrationFollowup(token))!.slots;
    expect(slots).toHaveLength(2);
    const send = (index: number) => uploadRegistrationFollowup({ token, slotId: slots[index]!.id, file: registrationPdf() });
    await send(0);
    expect(mail.queueStaffNotice).not.toHaveBeenCalled();
    await send(1);
    await expect(send(1)).rejects.toMatchObject({ code: "INVALID_LINK" });
    expect(mail.queueStaffNotice.mock.calls).toEqual([[id, "REGISTRATION_FILES_RECEIVED"]]);
  });

  it("keeps the ordinary staff approval notice when the secure automatic activation is disabled", async () => {
    const { id } = await register();
    mail.queueGmailUpdates.mockClear();
    const actor = await staff();
    const approval = await approveRegistration({ registrationId: id, actor });
    await expectEvents("REGISTRATION_APPROVED", [approval.contactEmail]);
    expect(mail.queueGmailAccess).not.toHaveBeenCalled();
    expect((await approveRegistration({ registrationId: id, actor })).alreadyApproved).toBe(true);
    expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
  });

  it("after owner approval, activates via one link sent only to the new administrator, even on replay", async () => {
    const data = registrationData();
    const { id } = await register(data);
    mail.canSendActivation.mockReturnValue(true);
    mail.queueGmailUpdates.mockClear();
    const actor = await owner();
    const approval = await approveRegistration({ registrationId: id, actor });
    expect((await approveRegistration({ registrationId: id, actor })).alreadyApproved).toBe(true);
    expect(mail.queueGmailAccess).toHaveBeenCalledTimes(1);
    expect(mail.queueGmailUpdates.mock.calls.flatMap(([batch]) => batch)).toEqual([]);
    const access = mail.queueGmailAccess.mock.calls[0]![0];
    expect(access.type).toBe("REGISTRATION_ACTIVATION");
    expect(access.issuedTo).toBe(data.email);
    expect(access.issuedTo).not.toBe(data.contactEmail);
    expect(access.userId).toBe(approval.adminUserId);
    expect(access.agencyId).toBe(approval.agencyId);
    const active = await activateAccount(access.token, "Preview-Only-Account-472!");
    await expect(activateAccount(access.token, "Preview-Only-Account-492!")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    expect(mail.queueAccountNotice.mock.calls).toEqual([[active.id, active.credentialVersion, "ACCOUNT_READY"]]);
  });

  it("keeps public recovery neutral, alerts the owner once, and confirms a single credential change", async () => {
    const user = await userByEmail("a-admin@test.example");
    const unknown = await requestAccountRecovery("unknown-person@test.example", nextIp());
    expectNoMail();
    expect(await requestAccountRecovery(user.email, nextIp())).toBe(unknown);
    expect(await requestAccountRecovery(user.email.toUpperCase(), nextIp())).toBe(unknown);
    const [pending] = await db.select().from(accountRecoveryRequests).where(eq(accountRecoveryRequests.userId, user.id));
    expect(pending?.status).toBe("PENDING");
    expect(mail.queueStaffNotice.mock.calls).toEqual([[pending!.id, "RECOVERY_REQUESTED"]]);
    await expect(issueAccessToken(await staff(), user.id, "PASSWORD_RESET", pending!.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mail.queueGmailAccess).not.toHaveBeenCalled();
    const reset = await issueAccessToken(await owner(), user.id, "PASSWORD_RESET", pending!.id);
    expect(mail.queueGmailAccess).toHaveBeenCalledTimes(1);
    const access = mail.queueGmailAccess.mock.calls[0]![0];
    expect(access.issuedTo).toBe(user.email);
    expect(access.type).toBe("PASSWORD_RESET");
    expect(access.token === reset.token).toBe(true);
    await resetAccountFromToken(reset.token, "Preview-Only-Reset-863!");
    expect(await resolveAccessToken(reset.token)).toBeNull();
    await expect(resetAccountFromToken(reset.token, "Preview-Only-Reset-679!")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    const [current] = await db.select({ version: users.credentialVersion }).from(users).where(eq(users.id, user.id));
    expect(mail.queueAccountNotice.mock.calls).toEqual([[user.id, current!.version, "PASSWORD_CHANGED"]]);
  });
});

async function submittedCase(passport: string) {
  const actor = await userByEmail(agencyB[0]!);
  const agencyId = actor.agencyId!;
  await adjustWallet({ agencyId, actor: await owner(), amount: 500, reason: "Preview wallet funding" });
  await expectEvents("WALLET_ADJUSTED", agencyB);
  const [visa] = await db.select({ id: visaTypes.id }).from(visaTypes).where(eq(visaTypes.code, "JP-BUS"));
  const app = await createDraftApplication({ agencyId, visaTypeId: visa!.id, createdBy: actor });
  const applicationId = app.id;
  await db.insert(applicants).values({
    applicationId, firstName: "Preview", lastName: "Fixture", dateOfBirth: "1990-01-01",
    nationality: "Japanese", passportNumber: passport, passportExpiryDate: "2036-01-01",
  });
  const items = await db.select().from(checklistItems)
    .where(and(eq(checklistItems.applicationId, applicationId), eq(checklistItems.required, true)));
  expect(items.length).toBeGreaterThan(0);
  for (const item of items) {
    await uploadDocument({ applicationId, actor, file: registrationPdf(), checklistItemId: item.id });
  }
  mail.queueGmailUpdates.mockClear();
  await submitApplication({ applicationId, actor });
  await expectEvents("APPLICATION_SUBMITTED", [...team, ...agencyB], applicationId);
  await expect(submitApplication({ applicationId, actor })).rejects.toMatchObject({ code: "ALREADY_SUBMITTED" });
  expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
  return { applicationId, actor };
}

describe("Gmail Preview · live business transactions on fixtures", () => {
  it("queues one set of recharge events, ignores an idempotent retry and only notifies the owning agency on decision", async () => {
    const actor = await userByEmail(agencyB[0]!);
    const input = { actor, agencyId: actor.agencyId!, idempotencyKey: randomUUID(), amount: 700, proof: paymentProof() };
    const request = await createTopupRequest(input);
    await expectEvents("TOPUP_REQUESTED", team);
    expect((await createTopupRequest(input)).id).toBe(request.id);
    expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
    const decision = { requestId: request.id, actor: await owner(), decision: "CREDIT" as const };
    await processTopupRequest(decision);
    await expectEvents("WALLET_TOPUP_DECIDED", agencyB);
    await expect(processTopupRequest(decision)).rejects.toThrow();
    expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
  });

  it("queues a single adjustment, separates cancellation audiences and ignores a repeated request", async () => {
    const { applicationId, actor } = await submittedCase("PX900001");
    const adjustment = { applicationId, actor: await owner(), type: "DISCOUNT" as const, amount: 5,
      reason: "Preview discount fixture", idempotencyKey: randomUUID() };
    const applied = await applyPriceAdjustment(adjustment);
    expect((await applyPriceAdjustment(adjustment)).replayed).toBe(true);
    expect(mail.queuePriceChange.mock.calls).toEqual([[applied.adjustmentId]]);
    const reason = "Synthetic cancellation request";
    const requestId = await requestApplicationCancellation({ applicationId, actor, reason });
    await expectEvents("CANCELLATION_REQUESTED", team, applicationId);
    await expect(requestApplicationCancellation({ applicationId, actor, reason })).rejects.toMatchObject({ code: "DUPLICATE" });
    expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
    const reviewer = await staff();
    await decideApplicationCancellation({ applicationId, requestId, actor: reviewer, reason, decision: "REFUSED" });
    await expectEvents("CANCELLATION_REFUSED", agencyB, applicationId);
    const second = await requestApplicationCancellation({ applicationId, actor, reason });
    await expectEvents("CANCELLATION_REQUESTED", team, applicationId);
    await decideApplicationCancellation({ applicationId, requestId: second, actor: reviewer, reason, decision: "APPROVED", refundAmount: "10" });
    await expectEvents("CANCELLATION_APPROVED", agencyB, applicationId);
    expect(mail.queuePriceChange).toHaveBeenCalledTimes(1);
  });

  it("routes an additional document and its fulfilment, skips duplicate status mail, and only queues the committed decision", async () => {
    const { applicationId, actor } = await submittedCase("PX900002");
    const reviewer = await staff();
    const change = (toStatusCode: string) => changeApplicationStatus({ actor: reviewer, applicationId, toStatusCode });
    await change("DOCUMENTS_CHECKING");
    await expectEvents("STATUS_CHANGED", agencyB, applicationId);
    await change("DOCUMENTS_REQUESTED");
    await expectEvents("DOCUMENTS_REQUIRED", agencyB, applicationId);
    const request = await requestAdditionalDocument({ applicationId, actor: reviewer,
      documentTypeId: await documentTypeIdByCode("BANK_STATEMENT"), reason: "Synthetic document check" });
    await expectEvents("DOCUMENT_REQUESTED", agencyB, applicationId);
    const upload = { applicationId, actor, checklistItemId: request.checklistItemId, file: registrationPdf() };
    await uploadDocument(upload);
    await expectEvents("DOCUMENT_REQUEST_FULFILLED", team, applicationId);
    await expect(uploadDocument(upload)).rejects.toMatchObject({ code: "UPLOAD_NOT_ALLOWED" });
    expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
    for (const status of ["DOCUMENTS_CHECKING", "IN_PROCESS"]) {
      await change(status);
      await expectEvents("STATUS_CHANGED", agencyB, applicationId);
    }
    const decide = () => recordApplicationDecision({
      applicationId, actor: reviewer, outcome: "APPROVED", file: registrationPdf(),
    });
    await abortCommit("notifications", decide);
    expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
    const [app] = await db.select({ decisionAt: applications.decisionAt }).from(applications).where(eq(applications.id, applicationId));
    expect(app!.decisionAt).toBeNull();
    await decide();
    await expectEvents("APPLICATION_DECISION", agencyB, applicationId);
    await expect(decide()).rejects.toMatchObject({ code: "BAD_STATE" });
    expect(mail.queueGmailUpdates).not.toHaveBeenCalled();
  });
});
