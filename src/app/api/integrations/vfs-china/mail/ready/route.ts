import { checkReadiness } from "@/lib/health";
import {
  hasVfsChinaMailSigningKey, isVfsChinaMailPreviewTarget, vfsIntegrationEnabled,
} from "@/lib/vfs-integration-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

/** Check the VFS pilot configuration before the runner opens Gmail or any attachment. */
export function GET() {
  if (!isVfsChinaMailPreviewTarget()) {
    return Response.json({ status: "unavailable" }, { status: 404, headers });
  }
  if (!vfsIntegrationEnabled() || process.env.VFS_CHINA_AUTO_DECISION_ENABLED !== "false" ||
      !hasVfsChinaMailSigningKey() || checkReadiness() !== "healthy") {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
  return Response.json({ status: "healthy", environment: "preview", automaticDecision: false }, { headers });
}
