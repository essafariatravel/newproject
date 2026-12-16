import { NextResponse } from "next/server";
import { releaseIdentity } from "@/lib/release-identity";
export const dynamic = "force-dynamic";
export function GET() {
  const { deployment, commit } = releaseIdentity();
  return NextResponse.json({ version: deployment ?? commit }, { headers: { "Cache-Control": "private, no-store" } });
}
