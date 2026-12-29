import "server-only";
import { after } from "next/server";
import type { IntegrityReport } from "@/lib/integrity";
import { logEvent } from "@/lib/observability";

const severity = { healthy: "info", degraded: "warning", violation: "critical", unavailable: "error" } as const;

function record(result: IntegrityReport["status"], start: number) {
  try {
    logEvent({
      eventName: "integrity.scheduled",
      action: "integrity_check",
      severity: severity[result],
      result,
      durationMs: Date.now() - start,
    });
  } catch {
    // A broken log sink must never change the mail response or cause a retry.
  }
}

/** Only called after the authenticated production worker has finished. */
export function scheduleIntegrityCheck() {
  if (process.env.VERCEL_ENV !== "production" || process.env.DATABASE_SCHEMA !== "visa_os" ||
      Buffer.byteLength(process.env.HEALTHCHECK_TOKEN ?? "", "utf8") < 32) return;

  try {
    after(async () => {
      const start = Date.now();
      try {
        const { runIntegrityChecks } = await import("@/lib/integrity");
        const { status } = await runIntegrityChecks();
        record(status, start);
      } catch {
        record("unavailable", start);
      }
    });
  } catch {
    record("unavailable", Date.now());
  }
}
