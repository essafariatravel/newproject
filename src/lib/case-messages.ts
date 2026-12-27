import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { currentOperationActor } from "@/lib/operation-identity";
import { assertAgencyOperational } from "@/lib/agency-identity";
import { applications, communications } from "@/db/schema";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { AppError, type AuthUser } from "@/lib/types";
import { agencyUserIds, notifyUsers, staffUserIds } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";

// Both entry points share visibility rules, audit logging and rate limits.
export async function appContextFor(applicationId: string, user: AuthUser) {
  const rows = await db
    .select({ id: applications.id, agencyId: applications.agencyId, reference: applications.reference })
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);
  const app = rows[0];
  if (!app) throw new AppError("NOT_FOUND", "Application not found.");
  if (user.agencyId && app.agencyId !== user.agencyId) {
    throw new AppError("NOT_FOUND", "Application not found.");
  }
  return app;
}

export async function postCaseMessage(user:AuthUser, applicationId:string, formData:FormData) {
  const app = await appContextFor(applicationId, user);
  const data = z
    .object({
      body: z.string().trim().min(2, "Write a message first.").max(4000),
      visibility: z.enum(["AGENCY", "INTERNAL"]).optional(),
    })
    .parse({
      body: formData.get("body"),
      visibility: formData.get("visibility") || undefined,
    });

  let visibility: "AGENCY" | "INTERNAL";
  if (user.agencyId) {
    requirePermission(user, "communications.post.agency");
    visibility = "AGENCY"; // agencies always write agency-visible messages
  } else {
    requirePermission(user, "communications.post.staff");
    visibility = data.visibility === "INTERNAL" ? "INTERNAL" : "AGENCY";
  }

  const userAllowed = await consumeAuthRateLimit("message-user-minute", user.id, 20, 60_000);
  const agencyAllowed = user.agencyId ? await consumeAuthRateLimit("message-agency-hour", user.agencyId, 100, 60 * 60_000) : true;
  if (!userAllowed || !agencyAllowed) throw new AppError("RATE_LIMITED", "Too many messages. Please wait before posting again.");

  await db.transaction(async (tx) => {
  await currentOperationActor(tx,user);
  await assertAgencyOperational(tx,app.agencyId,app.id);
  const [message] = await tx.insert(communications).values({
    applicationId: app.id,
    authorId: user.id,
    visibility,
    body: data.body,
  }).returning({ id: communications.id });
  await recordAudit({
    actor: user,
    action: "MESSAGE_POSTED",
    entity: "communication",
    entityId: message!.id,
    agencyId: app.agencyId,
    metadata: { visibility, applicationId: app.id, reference: app.reference },
  }, tx);
  });
  if (visibility === "AGENCY") {
    const recipients = user.agencyId
      ? (await staffUserIds()).concat()
      : await agencyUserIds(app.agencyId);
    await notifyUsers(recipients, {
      type: "MESSAGE_POSTED",
      title: `New message on ${app.reference}`,
      body: data.body.slice(0, 140),
      link: user.agencyId ? `/admin/applications/${app.id}?tab=communications` : `/portal/applications/${app.id}?tab=messages`,
      agencyId: app.agencyId,
      applicationId: app.id,
    });
  }
}
