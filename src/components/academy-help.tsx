import { portalFeatureOpen } from "@/lib/portal-feature-access";
import Link from "next/link";
import type {Locale,ModuleId} from "@/app/portal/academy/curriculum";
export async function AcademyHelp({locale,module}:{locale:Locale;module:ModuleId}){if(!await portalFeatureOpen("academy"))return null;const label={fr:"Guide Academy",en:"Academy guide",ar:"دليل الأكاديمية"}[locale];return <Link href={"/portal/academy?module="+module} className="inline-flex items-center gap-2 min-h-11 text-sm font-medium underline underline-offset-4"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 6v15M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2z"/></svg>{label}</Link>}
