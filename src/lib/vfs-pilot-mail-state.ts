import "server-only";
import { and, eq } from "drizzle-orm";
import { applications, vfsChinaMailEvents } from "@/db/schema";
import { db } from "./db";
import { isPassportMrzVerified } from "./passport-ocr-evidence";
import { vfsServiceActor } from "./vfs-integration-auth";
import { activePilot, pilotHash, type Pilot } from "./vfs-pilot-profile";
import { AppError } from "./types";

type MailState = "READY" | "WAITING_FOR_MRZ" | "COMPLETED";

/** The two existing hourly jobs are independent. Do not open even the
 * selected mail until the portal has a current passport or needs a replay. */
export async function pilotMailState(p: Pilot): Promise<MailState> {
  if (activePilot()?.digest !== p.digest || (await vfsServiceActor()).id !== p.actorId)
    throw new AppError("NOT_ENABLED", "Pilot unavailable.");
  if (p.mode === "one-certificate") {
    const [event] = await db.select({
      message: vfsChinaMailEvents.gmailMessageId, status: vfsChinaMailEvents.status,
    }).from(vfsChinaMailEvents)
      .innerJoin(applications, eq(applications.id, vfsChinaMailEvents.applicationId))
      .where(and(eq(applications.id, p.applicationId), eq(applications.agencyId, p.agencyId),
        eq(vfsChinaMailEvents.pdfSha256, p.certificateSha256))).limit(1);
    // A lost response can leave a committed decision with an unfinished lease.
    // Only the exact signed retry can repair that lease.
    if (event && pilotHash(event.message) === p.messageSha256)
      return event.status === "COMPLETED" ? "COMPLETED" : "READY";
  }
  return await isPassportMrzVerified(p.applicationId) ? "READY" : "WAITING_FOR_MRZ";
}
