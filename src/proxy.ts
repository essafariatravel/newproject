import { agencyDocument, experiencePath } from "./app/portal/experience/routing";
import { panoramaPreview, panoramaRoute } from "./app/portal/panorama-03-6/preview";
import { NextResponse, type NextRequest } from "next/server";
import { legacyActionRecovery } from "@/lib/legacy-action-recovery";
import { releaseIdentity } from "@/lib/release-identity";
import { logEvent } from "@/lib/observability";
import { DEFAULT_PUBLIC_LOCALE, seoPublicRouteFromPathname } from "@/lib/seo-manifest";
import { isPublicTokenPath, publicQueryLocale, supportsPublicLanguageQuery } from "@/lib/public-locale";
import { pickUiLocale, UI_LOCALE_COOKIE } from "@/lib/ui-locale-values";

// Canonical marketing URLs and explicit public form languages set the document locale.
export function proxy(request: NextRequest) {
  const recovery = legacyActionRecovery(request, releaseIdentity().deployment);
  if (recovery) {
    logEvent({
      eventName: "deployment.action_recovery",
      severity: "warning",
      classification: "SAFE_PREVENTION",
      route: recovery.route,
      result: recovery.result,
    });
    // A Server Action redirect without Flight data is a document GET in Next.
    // Omit Location so the fetch itself never follows a redirect or resends the POST.
    return new NextResponse(null, {
      status: 303,
      headers: { "Cache-Control": "private, no-store", "x-action-redirect": `${recovery.destination};replace` },
    });
  }

  const pathname = request.nextUrl.pathname;
  // Only the selected agency preview serves the approved interactive document.
  // Keep POSTs, APIs, staff, authentication and public routes on their usual paths.
  if (panoramaPreview() && (request.method === "GET" || request.method === "HEAD")
    && (pathname === "/portal" || pathname.startsWith("/portal/")) && pathname !== panoramaRoute) {
    const destination = request.nextUrl.clone();
    destination.pathname = panoramaRoute;
    destination.search = "";
    return NextResponse.rewrite(destination);
  }

  if (pathname.startsWith("/portal") && agencyDocument(request, request.nextUrl)) {
    const target = request.nextUrl.clone();
    target.pathname = experiencePath;
    return NextResponse.rewrite(target);
  }

  const route = seoPublicRouteFromPathname(pathname);
  const page = route?.page;
  const saved = pickUiLocale(request.cookies.get(UI_LOCALE_COOKIE)?.value);
  // Access forms follow a deliberate language choice. A one-time link can
  // have its own language stored with the token, so leave its fallback alone.
  const effectiveLocale = route?.locale ?? publicQueryLocale(pathname, request.nextUrl.searchParams)
    ?? (supportsPublicLanguageQuery(pathname) && !isPublicTokenPath(pathname) ? saved ?? DEFAULT_PUBLIC_LOCALE : null);
  if (!effectiveLocale) return NextResponse.next();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-essafaria-public-locale", effectiveLocale);
  if (page) requestHeaders.set("x-essafaria-public-page", page);
  else requestHeaders.delete("x-essafaria-public-page");
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  // Remember genuine document visits for existing public links without a
  // language parameter. Speculation and server actions never set a preference.
  const documentVisit = request.method === "GET" && request.headers.get("sec-fetch-dest") === "document"
    && !request.headers.has("next-router-prefetch")
    && ![request.headers.get("purpose"), request.headers.get("sec-purpose")].some(value => value?.includes("prefetch"));
  if (documentVisit && saved !== effectiveLocale) {
    response.cookies.set(UI_LOCALE_COOKIE, effectiveLocale, {
      path: "/", sameSite: "lax", secure: request.nextUrl.protocol === "https:", maxAge: 60 * 60 * 24 * 365,
    });
  }
  return response;
}

export const config = {
  matcher: [
    "/", "/b2b", "/about", "/contact", "/faq", "/resources",
    "/fr/:path*", "/en/:path*", "/ar/:path*",
    "/login", "/admin/:path*", "/portal/:path*", "/forgot-password", "/agency/register", "/agency/register/success",
    "/privacy", "/terms", "/legal/legal-notice", "/legal/cookies", "/legal/commercial",
    "/activate/:token", "/reset-access/:token", "/agency/verification/:token",
  ],
};
