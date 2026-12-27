import { previewReport } from "@/lib/visa-os-gmail/preview/certify.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return previewReport(request); }
