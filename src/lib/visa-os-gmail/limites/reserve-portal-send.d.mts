import type { Pool } from "pg";
export declare function reservePortalSend(
  pool: Pool,
  eventId: string,
  lease?: string
): Promise<
  | { allowed: true; reason: "reserved" }
  | { allowed: false; reason: "duplicate" | "quota" }
>;
