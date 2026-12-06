import { botProtectionCopy } from "@/lib/bot-protection-copy";
import { passwordLogin } from "@/lib/password-login";
import { getUiLocale } from "@/lib/ui-i18n";
import { logEvent, withObservabilityContext } from "@/lib/observability";
import { acceptsSameOriginForm, privateNoStore, readVersionedForm, versionedFormError } from "@/lib/versioned-form";

export async function POST(request: Request) {
  return withObservabilityContext({ action: "password_login_v1" }, async () => {
    if (!acceptsSameOriginForm(request)) return new Response(null, { status: 403, headers: privateNoStore });
    let form: FormData;
    try {
      form = await readVersionedForm(request, 16_384);
    } catch (error) {
      const status = versionedFormError(error);
      logEvent({ eventName: "auth.password_transport", route: "/login", result: status === 503 ? "unavailable" : "invalid_form" });
      return new Response(null, { status, headers: privateNoStore });
    }
    const locale = await getUiLocale({ lang: form.get("locale") });
    try {
      const result = await passwordLogin(form, locale);
      return "destination" in result
        ? Response.json({ destination: result.destination }, { headers: privateNoStore })
        : Response.json(result.state, { status: result.unavailable ? 503 : 200, headers: privateNoStore });
    } catch {
      logEvent({ eventName: "auth.password_transport", route: "/login", severity: "error", result: "unavailable" });
      return Response.json({ error: botProtectionCopy(locale).unavailable }, { status: 503, headers: privateNoStore });
    }
  });
}
