import { releaseIdentity } from "@/lib/release-identity";
import { privateNoStore } from "@/lib/versioned-form";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(releaseIdentity(), { headers: privateNoStore });
}
