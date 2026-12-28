import { pilotMailState } from "@/lib/vfs-pilot-mail-state";
import { AppError } from "@/lib/types";
import { pilotHash, requiresProductionPilot } from "@/lib/vfs-pilot-profile";
import { checkReadiness } from "@/lib/health";
import {
  hasVfsChinaMailSigningKey, isVfsChinaPreviewTarget, vfsIntegrationEnabled, requireSignedVfsRequest,
} from "@/lib/vfs-integration-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

/** Check the VFS pilot configuration before the runner opens Gmail or any attachment. */
export async function GET(request: Request) {
  if (requiresProductionPilot()) {
    try {
      const pilot = await requireSignedVfsRequest(request, new Uint8Array(), "mail");
      if (!pilot || checkReadiness() !== "healthy")
        return Response.json({ status: "unavailable" }, { status: 503, headers });
      return Response.json({
        status: "healthy", environment: "production", automaticDecision: pilot.mode === "one-certificate",
        mailState: await pilotMailState(pilot),
        mailPin: pilotHash(pilot.messageSha256 + ":" + pilot.certificateSha256),
        pilotDigest: pilot.digest, mode: pilot.mode, expiresAt: pilot.expiresAt,
      }, { headers });
    } catch (err) {
      const status = err instanceof AppError ? (err.code === "UNAUTHENTICATED" ? 401 : 404) : 503;
      return Response.json({ status: "unavailable" }, { status, headers });
    }
  }
  if (!isVfsChinaPreviewTarget()) {
    return Response.json({ status: "unavailable" }, { status: 404, headers });
  }
  if (!vfsIntegrationEnabled() || process.env.VFS_CHINA_AUTO_DECISION_ENABLED !== "false" ||
      !hasVfsChinaMailSigningKey() || checkReadiness() !== "healthy") {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
  return Response.json({ status: "healthy", environment: "preview", automaticDecision: false }, { headers });
}
