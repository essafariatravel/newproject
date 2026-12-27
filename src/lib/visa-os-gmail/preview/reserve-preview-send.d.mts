import type { Pool } from "pg";
export declare function reservePreviewSend(
  pool: Pool,
  eventId: string
): Promise<
  | { allowed: true; reason: "reserved" }
  | { allowed: false; reason: "duplicate" | "quota" }
>;
