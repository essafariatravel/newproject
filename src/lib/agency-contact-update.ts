import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { currentAccountActor, lockIdentityState, recordIdentityAudit } from "@/lib/account-security";
import { agencies } from "@/db/schema";
import { db } from "@/lib/db";
import { AppError, type AuthUser } from "@/lib/types";

export async function updateAgencyContact(user:AuthUser, formData:FormData) {
  if (user.role !== "AGENCY_ADMIN" || !user.agencyId) throw new AppError("FORBIDDEN", "Only the agency administrator can update contact details.");
  const data = z.object({ phone: z.string().trim().max(40), addressLine: z.string().trim().max(300), city: z.string().trim().max(80) }).parse(Object.fromEntries(formData));
  await db.transaction(async (tx) => {
    await lockIdentityState(tx);
    const current = await currentAccountActor(tx, user);
    if (current.role !== "AGENCY_ADMIN" || !current.agencyId) throw new AppError("FORBIDDEN", "Only the agency administrator can update contact details.");
    await tx.update(agencies).set({ ...data, updatedAt: new Date() }).where(eq(agencies.id, current.agencyId));
    await recordIdentityAudit(tx, { actor: current, action: "AGENCY_CONTACT_UPDATED", entity: "agency", entityId: current.agencyId, agencyId: current.agencyId, metadata: data });
  });
}
