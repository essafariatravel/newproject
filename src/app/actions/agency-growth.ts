"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { runAction } from "@/lib/action-helpers";
import { getUiLocale } from "@/lib/ui-i18n";
import { GROWTH_CHANNELS, GROWTH_EVENTS, GROWTH_ROUTE } from "@/lib/agency-growth";
import { growthCopy } from "@/lib/agency-growth-copy";
import { recordGrowthEvent } from "@/lib/agency-growth-data";

const inputSchema = z.object({
  agencyId: z.string().uuid(),
  event: z.enum(GROWTH_EVENTS),
  channel: z.enum(GROWTH_CHANNELS),
});

export async function recordAgencyGrowthAction(formData: FormData): Promise<void> {
  await runAction(GROWTH_ROUTE, async () => {
    const staff = await requireStaff();
    const input = inputSchema.parse({
      agencyId: formData.get("agencyId"), event: formData.get("event"), channel: formData.get("channel"),
    });
    const copy = growthCopy[await getUiLocale()];
    await recordGrowthEvent(staff, input, copy.errors);
    revalidatePath(GROWTH_ROUTE);
    return copy.saved;
  });
}
