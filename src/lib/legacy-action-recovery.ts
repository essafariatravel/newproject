import { pickUiLocale } from "@/lib/ui-locale-values";

const registrationDetail = /^\/admin\/registrations\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function legacyActionRecovery(request: Request, deployment: string | null) {
  const action = request.headers.get("next-action");
  if (request.method !== "POST" || !action) return null;
  const url = new URL(request.url);
  const partnerRoute = url.pathname === "/portal/partners" || url.pathname === "/admin/agency-growth/2027/partners";
  const route = partnerRoute ? url.pathname : url.pathname === "/login" ? "/login" : "/admin/registrations";
  const workspace = /^\/(admin|portal)(?:\/|$)/.test(url.pathname);
  if (!workspace && url.pathname !== route && !registrationDetail.test(url.pathname)) return null;
  const clientDeployment = request.headers.get("x-deployment-id");
  // These exact, retired action identifiers were observed in production.
  // Recover them even when an older client or adapter omits deployment metadata.
  // Never replay their body or infer the account from an unauthenticated request.
  const retiredWorkspaceAction = workspace && action === "0004848060607bfb3dc0ee675ff0d9fc69ff327e05";
  const retiredAction = retiredWorkspaceAction || (route === "/login"
    ? action === "60185488afc3b69aa003f2023dbf4d552d00ffd1d9"
    : route === "/portal/partners"
      ? action === "008b84728daa2a3e50024c4aa1a0152f14695dc310"
      : (url.pathname === "/admin/registrations" || registrationDetail.test(url.pathname)) && action === "00f3ce4b54c3baafd4c678f63c319e1f812022f3e5");
  const versionMismatch = !!deployment && !!clientDeployment && clientDeployment !== deployment;
  // Other actions can still be legitimate (locale switch, sign-out).
  if (!retiredAction && !versionMismatch) return null;

  const query = new URLSearchParams({ refresh: "deployment" });
  if (route === "/login") {
    const lang = pickUiLocale(url.searchParams.get("lang"));
    if (lang) query.set("lang", lang);
    if (url.searchParams.get("reason") === "session-expired") query.set("reason", "session-expired");
    if (url.searchParams.get("reset") === "complete") query.set("reset", "complete");
  }

  return {
    route: partnerRoute || url.pathname === "/admin/registrations" || registrationDetail.test(url.pathname) ? route : workspace ? (url.pathname.startsWith("/admin") ? "/admin" : "/portal") : route,
    destination: `${url.pathname}?${query}`,
    result: versionMismatch ? "outdated_client" : "retired_action",
  };
}
