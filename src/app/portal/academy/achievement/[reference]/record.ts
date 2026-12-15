import "server-only";
import { academyAchievement } from "@/lib/academy-lms";
import { portalPageUser } from "@/lib/page-auth";
import { getUiLocale } from "@/lib/ui-i18n";
import { certificate, specimen } from "@/lib/academy-certificate";

export async function getCertificate(reference:string) {
  const user = await portalPageUser();
  const locale = await getUiLocale();
  if (reference === "sample") return specimen(locale);
  const record = await academyAchievement(user, reference);
  return record ? certificate(user, record, locale) : null;
}
