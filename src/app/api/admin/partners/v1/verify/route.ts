import { requireStaff } from "@/lib/auth";
import { actionResultPath } from "@/lib/action-helpers";
import { verifyReferral } from "@/lib/growth-2027-partners";
import { partnerAuthFailure, partnerEmpty, partnerForm, partnerRedirect } from "@/lib/partner-form-transport";
import { revalidatePath } from "next/cache";
import { withObservabilityContext } from "@/lib/observability";

export async function POST(request: Request) {
  const form = await partnerForm(request, "verify");
  if (form instanceof Response) return form;
  return withObservabilityContext({ action: "admin_partner_v1" }, async () => {
    let user: Awaited<ReturnType<typeof requireStaff>>;
    try { user = await requireStaff(); } catch (error) { return partnerAuthFailure(error); }
    if (user.role !== "SUPER_ADMIN") return partnerEmpty(403);
    return partnerRedirect(await actionResultPath("/admin/agency-growth/2027/partners", async () => {
      await verifyReferral(user, form);
      revalidatePath("/admin/agency-growth/2027/partners");
      return "Referral verified; no financial reward granted.";
    }));
  });
}
