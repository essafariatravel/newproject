import { pool } from "@/lib/db";
import { handleServerMail } from "@/lib/visa-os-gmail/preview/authorize.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleServerMail(request, pool);
}

export async function POST(request: Request) {
  return handleServerMail(request, pool);
}
