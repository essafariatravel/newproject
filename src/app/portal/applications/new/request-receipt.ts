"use server";

import {and, eq} from "drizzle-orm";
import {requireAgencyUser} from "@/lib/auth";
import {hasPermission} from "@/lib/rbac";
import {db} from "@/lib/db";
import {applications} from "@/db/schema";
import {uuid} from "@/lib/traveller-hub-policy";

/** A lost confirmation may already be committed. Never use an approximate
 * match by name or visa, and never initiate a payment during this lookup. */
export async function requestReceipt(attempt: string): Promise<string | null> {
  const actor = await requireAgencyUser();
  if (!hasPermission(actor,"applications.create") || !uuid(attempt)) throw new Error("Invalid attempt");
  const [row] = await db.select({id:applications.id}).from(applications)
    .where(and(
      eq(applications.agencyId,actor.agencyId),
      eq(applications.createdBy,actor.id),
      eq(applications.idempotencyKey,attempt)
    )).limit(1);
  return row?.id ?? null;
}
