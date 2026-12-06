import { pickUiLocale } from "@/lib/ui-locale-values";

const registrationDetail = /^\/admin\/registrations\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function legacyActionRecovery(request: Request, deployment: string | null) {
  if (!deployment || request.method !== "POST" || !request.headers.has("next-action")) return null;
  const url = new URL(request.url);
  const route = url.pathname === "/login" ? "/login" : "/admin/registrations";
  if (url.pathname !== route && !registrationDetail.test(url.pathname)) return null;
  const clientDeployment = request.headers.get("x-deployment-id");
  // A missing header is not evidence of version skew. Some clients and
  // deployment adapters omit it even for a current Server Action.
  if (!clientDeployment || clientDeployment === deployment) return null;

  const query = new URLSearchParams({ refresh: "deployment" });
  if (route === "/login") {
    const lang = pickUiLocale(url.searchParams.get("lang"));
    if (lang) query.set("lang", lang);
    if (url.searchParams.get("reason") === "session-expired") query.set("reason", "session-expired");
    if (url.searchParams.get("reset") === "complete") query.set("reset", "complete");
  }

  return {
    route,
    destination: `${url.pathname}?${query}`,
    result: "outdated_client",
  };
}
