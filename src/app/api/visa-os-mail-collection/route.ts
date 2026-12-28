import { previewGallery } from "@/lib/visa-os-gmail/preview/gallery.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: Request) { return previewGallery(request); }
