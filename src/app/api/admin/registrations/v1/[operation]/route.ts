import { z } from "zod";
import { generateAccessLinkAction } from "@/app/actions/recovery";
import {
  addRegistrationNoteDecision,
  approveRegistrationDecision,
  issueRegistrationDocumentLink,
  rejectRegistrationDecision,
  requestRegistrationInfoDecision,
  requireRegistrationDecisionMaker,
  startRegistrationReviewDecision,
} from "@/lib/registration-decisions";
import { logEvent, withObservabilityContext } from "@/lib/observability";
import { AppError } from "@/lib/types";
import { acceptsSameOriginForm, privateNoStore, readVersionedForm, versionedFormError } from "@/lib/versioned-form";

const decisions = new Map<string, (form: FormData) => Promise<string>>([
  ["start", startRegistrationReviewDecision],
  ["approve", approveRegistrationDecision],
  ["reject", rejectRegistrationDecision],
  ["note", addRegistrationNoteDecision],
  ["request-info", requestRegistrationInfoDecision],
]);

function empty(status: number) {
  return new Response(null, { status, headers: privateNoStore });
}

function redirectTo(path: string) {
  return new Response(null, { status: 303, headers: { ...privateNoStore, Location: path } });
}

export async function POST(request: Request, { params }: { params: Promise<{ operation: string }> }) {
  if (!acceptsSameOriginForm(request)) return empty(403);
  const { operation } = await params;
  const decision = decisions.get(operation);
  if (!decision && operation !== "document-link" && operation !== "activation") return empty(404);
  return withObservabilityContext({ action: "registration_v1" }, async () => {
    try {
      await requireRegistrationDecisionMaker();
    } catch (error) {
      if (error instanceof AppError && error.code === "UNAUTHENTICATED") {
        return decision ? redirectTo("/login?reason=session-expired") : empty(401);
      }
      if (error instanceof AppError && error.code === "PASSWORD_CHANGE_REQUIRED") {
        return decision ? redirectTo("/change-password") : empty(403);
      }
      if (error instanceof AppError && error.code === "FORBIDDEN") return empty(403);
      logEvent({ eventName: "registration.transport", route: "/admin/registrations", severity: "error", result: "unavailable" });
      return empty(503);
    }

    let form: FormData;
    try {
      form = await readVersionedForm(request, 24_576);
    } catch (error) {
      return empty(versionedFormError(error));
    }
    if (operation === "activation") {
      form.set("purpose", "ACTIVATION");
      form.delete("requestId");
      return Response.json(await generateAccessLinkAction({}, form), { headers: privateNoStore });
    }
    if (!z.string().uuid().safeParse(form.get("id")).success) return empty(400);
    if (decision) return redirectTo(await decision(form));
    return Response.json(await issueRegistrationDocumentLink(form), { headers: privateNoStore });
  });
}
