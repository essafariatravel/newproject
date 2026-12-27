import { consolidatedProductionEnabled, panoramaAgencyPreview } from "@/lib/traveller-hub-policy";

// Only documents in the agency workspace use the signed-off, single-document UI.
// Leave Flight, server actions, special programmes and the other deployments alone.
const pages = new Set([
  "/portal", "/portal/applications", "/portal/applications/new", "/portal/applicants",
  "/portal/wallet", "/portal/notifications", "/portal/communications",
  "/portal/profile", "/portal/profile/marketing", "/portal/documents", "/portal/catalogue-updates",
]);
const detail = /^\/portal\/(applications|applicants)\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export const experiencePath = "/portal/experience";

export function experienceEnabled() {
  return consolidatedProductionEnabled() || (panoramaAgencyPreview() &&
    (!process.env.VERCEL_ENV || process.env.VERCEL_GIT_COMMIT_REF === "codex/isolated-clean-preview-visa-os-public-agence-20261223"));
}

export function agencyDocument(request: Request, url: URL) {
  return (request.method === "GET" || request.method === "HEAD") &&
    (pages.has(url.pathname) || detail.test(url.pathname)) &&
    !request.headers.has("rsc") && !url.searchParams.has("_rsc") &&
    experienceEnabled();
}
