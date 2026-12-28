import { messageNoticeId, recordMail } from "@/lib/visa-os-gmail/portal-gmail";
import "server-only";
import { and, eq } from "drizzle-orm";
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
      attempt: z.string().uuid().transform(value=>value.toLowerCase()).optional(),
      body: z.string().trim().min(2, "Write a message first.").max(4000),
      visibility: z.enum(["AGENCY", "INTERNAL"]).optional(),
    })
    .parse({
      attempt: formData.get("attempt") ?? undefined,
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

  // The message and its audit row have one commit point across workers.
  // A collision is a receipt only for this exact author, case and content.
  const saved = await db.transaction(async (tx) => {
    await currentOperationActor(tx,user);
    await assertAgencyOperational(tx,app.agencyId,app.id);
    const [message] = await tx.insert(communications).values({
      id: data.attempt, applicationId: app.id, authorId: user.id, visibility, body: data.body,
    }).onConflictDoNothing({target: communications.id}).returning({ id: communications.id });
    if (!message) {
      if (!data.attempt) throw new AppError("INTERNAL","Message unavailable");
      const [match] = await tx.select({id:communications.id}).from(communications).where(and(
        eq(communications.id,data.attempt),eq(communications.authorId,user.id),
        eq(communications.applicationId,app.id),eq(communications.visibility,visibility),
        eq(communications.body,data.body),
      )).limit(1);
      if (!match) throw new AppError("ATTEMPT_CHANGED","Message unavailable");
      return {id:match.id,reused:true};
    }
    await recordAudit({
      actor: user,
      action: "MESSAGE_POSTED",
      entity: "communication",
      entityId: message.id,
      agencyId: app.agencyId,
      metadata: { visibility, applicationId: app.id, reference: app.reference },
    }, tx);
    if (!user.agencyId && visibility==="AGENCY") await recordMail(tx,{kind:"MESSAGE_POSTED",agencyId:app.agencyId,sourceId:message.id,applicationId:app.id});
    return {id:message.id,reused:false};
  });
  if (saved.reused) return saved.id;
  if (visibility === "AGENCY") {
    const recipients = user.agencyId
      ? (await staffUserIds()).concat()
      : await agencyUserIds(app.agencyId);
    await notifyUsers(recipients, {
      type: "MESSAGE_POSTED",
      messageNoticeId:user.agencyId?undefined:(recipientId)=>messageNoticeId(saved.id,recipientId),
      title: `New message on ${app.reference}`,
      body: data.body.slice(0, 140),
      link: user.agencyId ? `/admin/applications/${app.id}?tab=communications` : `/portal/applications/${app.id}?tab=messages`,
      agencyId: app.agencyId,
      applicationId: app.id,
    });
  }
  return saved.id;
}
