import { AppError } from "@/lib/types";
import { acceptsSameOriginForm, privateNoStore, readVersionedForm, versionedFormError } from "@/lib/versioned-form";

export function partnerEmpty(status: number) {
  return new Response(null, { status, headers: privateNoStore });
}
export function partnerRedirect(path: string) {
  return new Response(null, { status: 303, headers: { ...privateNoStore, Location: path } });
}
export function partnerAuthFailure(error: unknown) {
  if (error instanceof AppError) {
    if (error.code === "UNAUTHENTICATED") return partnerRedirect("/login?reason=session-expired");
    if (error.code === "PASSWORD_CHANGE_REQUIRED") return partnerRedirect("/change-password");
    if (error.code === "FORBIDDEN") return partnerEmpty(403);
  }
  return partnerEmpty(503);
}
export async function partnerForm(request: Request, operation: "create-code" | "preference" | "verify"): Promise<FormData | Response> {
  if (!acceptsSameOriginForm(request)) return partnerEmpty(403);
  let form: FormData;
  try {
    form = await readVersionedForm(request, 4096);
  } catch (error) {
    return partnerEmpty(versionedFormError(error));
  }
  const allowed = operation === "create-code" ? [] : operation === "preference" ? ["enabled", "confirmed"] : ["id", "confirmed"];
  if ([...form.keys()].some(key => !allowed.includes(key))) return partnerEmpty(400);
  if (operation === "preference") {
    const value = form.get("enabled");
    if ((value !== "yes" && value !== "no") || (value === "yes" && form.get("confirmed") !== "on") ||
      (form.has("confirmed") && form.get("confirmed") !== "on")) return partnerEmpty(400);
  }
  if (operation === "verify" && (typeof form.get("id") !== "string" || form.get("confirmed") !== "on")) return partnerEmpty(400);
  return form;
}
