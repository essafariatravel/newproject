"use server";
import { createHash } from "node:crypto";
import { requireStaff } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/types";
import { parseCampaignManifest } from "@/lib/agency-growth-v2";
import { reconcileCampaign } from "@/lib/agency-growth-campaign-data";
import { getUiLocale } from "@/lib/ui-i18n";
import { growthV2Copy } from "@/lib/agency-growth-v2-copy";
import { GROWTH_ROUTE } from "@/lib/agency-growth";

export type CampaignImportState = { error?: string; result?: Awaited<ReturnType<typeof reconcileCampaign>>; committed?: boolean };
export async function importGrowthCampaign(_state: CampaignImportState, form: FormData): Promise<CampaignImportState> {
  const c = growthV2Copy[await getUiLocale()];
  try {
    const user = await requireStaff();
    const file = form.get("manifest");
    if (!(file instanceof File) || file.size > 100_000 || file.size === 0) return { error: c.invalid };
    let manifest;
    try { manifest = parseCampaignManifest(await file.text(), new Date()); }
    catch { return { error: c.invalid }; }
    // Fingerprint of the normalized, independently verified 93-row export. No addresses or messages in Git.
    const digest = createHash("sha256").update(JSON.stringify(manifest), "utf8").digest("hex");
    if (digest !== "b774d5bb7157bfe4529260a7ed8cf07e62e4ea2492e4341bfecc74e2a68bbcd2") return { error: c.invalid };
    const write = form.get("operation") === "commit";
    if (write && form.get("confirm") !== "yes") return { error: c.confirmError };
    const result = await reconcileCampaign(user, manifest, write);
    if (write) revalidatePath(GROWTH_ROUTE);
    return { result, committed: write };
  } catch (e) {
    if (e instanceof AppError && e.code === "FORBIDDEN") return { error: c.denied };
    // Never log uploaded addresses, content or identifiers.
    return { error: c.failed };
  }
}
