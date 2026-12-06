import type { ReactNode } from "react";
import { ReleaseUpdate } from "@/components/release-update";
import { releaseIdentity } from "@/lib/release-identity";
import { getUiLocale } from "@/lib/ui-i18n";

export default async function RegistrationLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ReleaseUpdate deployment={releaseIdentity().deployment} locale={await getUiLocale()} className="text-sm text-slate-600" />
      {children}
    </>
  );
}
