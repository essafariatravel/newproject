import { requireAgencyUser } from "@/lib/auth";
import { sessionScope } from "@/lib/agency-workspace-scope";
import { growthWritesAllowed } from "@/lib/agency-growth-access";
import { hasPermission } from "@/lib/rbac";
import { AppError } from "@/lib/types";
import { acceptsSameOriginForm, privateNoStore, readVersionedForm, versionedFormError } from "@/lib/versioned-form";
import { journeyCommand } from "@/lib/agency-journey";
import { executeJourneyCommand } from "@/lib/agency-journey-data";

export const runtime = "nodejs";
function empty(status: number) {
  return new Response(null, { status, headers: privateNoStore });
}

export async function POST(request: Request) {
  if (!growthWritesAllowed()) return empty(404);
  const site = request.headers.get("sec-fetch-site");
  if (!acceptsSameOriginForm(request) || (site && site !== "same-origin")) return empty(403);
  try {
    const user = await requireAgencyUser();
    if (user.role !== "AGENCY_ADMIN" || !user.agencyId || !user.sessionId || user.mustChangePassword ||
        user.mfaPending || user.userStatus !== "ACTIVE" || user.agencyStatus !== "ACTIVE" ||
        !hasPermission(user, "applications.create") ||
        request.headers.get("x-panorama-scope") !== sessionScope(user)) return empty(403);
    const command = journeyCommand(await readVersionedForm(request, 320));
    if (!command) return empty(400);
    const result = await executeJourneyCommand(user, command);
    if (result === null) return empty(409);
    if (command.action === "signal") return empty(204);
    return Response.json(result, { headers: privateNoStore });
  } catch (error) {
    if (error instanceof AppError) {
      if (error.code === "UNAUTHENTICATED") return empty(401);
      if (error.code === "FORBIDDEN" || error.code === "PASSWORD_CHANGE_REQUIRED") return empty(403);
      if (error.code === "RATE_LIMITED") return empty(429);
    }
    return empty(versionedFormError(error));
  }
}
