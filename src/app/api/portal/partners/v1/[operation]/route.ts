import { portalFeatureOpen } from "@/lib/portal-feature-access";
import { requireAgencyUser } from "@/lib/auth";
import { actionResultPath } from "@/lib/action-helpers";
import { createPartnerCode, saveInAppPreference } from "@/lib/growth-2027-partners";
import { partnerAuthFailure, partnerEmpty, partnerForm, partnerRedirect } from "@/lib/partner-form-transport";
import { revalidatePath } from "next/cache";
import { withObservabilityContext } from "@/lib/observability";

export async function POST(request: Request, { params }: { params: Promise<{ operation: string }> }) {
  const { operation } = await params;
  if (operation !== "create-code" && operation !== "preference") return partnerEmpty(404);
  const form = await partnerForm(request, operation);
  if (form instanceof Response) return form;
  return withObservabilityContext({ action: "agency_partner_v1" }, async () => {
    let user: Awaited<ReturnType<typeof requireAgencyUser>>;
    try { user = await requireAgencyUser(); } catch (error) { return partnerAuthFailure(error); }
    if (user.role !== "AGENCY_ADMIN") return partnerEmpty(403);
    if (!await portalFeatureOpen("partners")) return partnerEmpty(403);
    return partnerRedirect(await actionResultPath("/portal/partners", async () => {
      if (operation === "create-code") {
        await createPartnerCode(user);
        revalidatePath("/portal/partners");
        return "Referral link created.";
      }
      await saveInAppPreference(user, form);
      revalidatePath("/portal/partners");
      revalidatePath("/portal");
      return "Preference saved.";
    }));
  });
}
