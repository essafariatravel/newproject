"use server";
import { appContextFor, postCaseMessage } from "@/lib/case-messages";

/**
 * Communication + notification actions.
 */
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { notifications, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { requirePermission } from "@/lib/rbac";
import { STAFF_ROLES } from "@/lib/types";
import { runAction } from "@/lib/action-helpers";

const idSchema = z.string().uuid("Invalid identifier.");

export async function postMessageAction(formData: FormData): Promise<void> {
  const applicationId = idSchema.parse(formData.get("applicationId"));
  const back = String(formData.get("back") ?? "/portal/communications");
  await runAction(back, async () => {
    const user = await requireUser();
    await postCaseMessage(user, applicationId, formData);
    revalidatePath(back);
    return "Message posted.";
  });
}

export async function markNotificationsReadAction(formData: FormData): Promise<void> {
  const back = String(formData.get("back") ?? "/portal/notifications");
  await runAction(back, async () => {
    const user = await requireUser();
    const notificationId = formData.get("id");
    if (notificationId && notificationId !== "") {
      const id = idSchema.parse(notificationId);
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.id, id), eq(notifications.userId, user.id), isNull(notifications.readAt)));
    } else {
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    }
    revalidatePath(back);
    revalidatePath("/portal", "layout");
    revalidatePath("/admin", "layout");
    return "Notifications marked as read.";
  });
}

export async function openConversationAction(formData: FormData): Promise<void> {
  const user=await requireUser();
  const id=idSchema.parse(formData.get("applicationId"));
  await appContextFor(id,user);
  requirePermission(user,user.agencyId?"communications.post.agency":"communications.view.all");
  await db.update(notifications).set({readAt:new Date()}).where(and(eq(notifications.userId,user.id),eq(notifications.applicationId,id),eq(notifications.type,"MESSAGE_POSTED"),isNull(notifications.readAt)));
  redirect(`${user.agencyId?"/portal":"/admin"}/applications/${id}?tab=communications`);
}

/** Resolve staff directory for assignment dropdowns. */
export async function staffDirectory() {
  const { requireStaff } = await import("@/lib/auth");
  const staff = await requireStaff();
  requirePermission(staff, "applications.assign");
  const { inArray } = await import("drizzle-orm");
  return db
    .select({ id: users.id, name: users.name, role: users.role })
    .from(users)
    .where(and(isNull(users.agencyId), eq(users.status, "ACTIVE"), inArray(users.role, [...STAFF_ROLES])));
}
