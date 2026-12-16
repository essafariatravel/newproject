"use client";
import { useEffect, useState } from "react";
import type { UiLocale } from "@/lib/ui-locale-values";
const copy = {
  fr: ["Une nouvelle version est disponible. Terminez ou sauvegardez votre travail avant d’actualiser. Vérifiez le résultat des opérations déjà envoyées.", "Actualiser"],
  en: ["A new version is available. Finish or save your work before refreshing. Check the outcome of any previously submitted operations.", "Refresh"],
  ar: ["يتوفر إصدار جديد. أكمل عملك أو احفظه قبل التحديث. تحقق من نتيجة العمليات المرسلة سابقًا.", "تحديث"],
};
export function WorkspaceReleaseNotice({ version, locale }: { version: string | null; locale: UiLocale }) {
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    if (!version) return;
    let disposed = false;
    let checking = false;
    const controller = new AbortController();
    async function check() {
      if (disposed || checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const response = await fetch("/api/workspace-release", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (!disposed && typeof data.version === "string" && data.version && data.version !== version) setChanged(true);
      } catch { /* Network failure is not a release change. */ }
      finally { checking = false; }
    }
    const timer = window.setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    void check();
    return () => { disposed = true; controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, [version]);
  if (!changed) return null;
  return <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-white px-4 py-3 text-sm text-navy-900" dir={locale === "ar" ? "rtl" : "ltr"}>
    <span>{copy[locale][0]}</span>
    <button type="button" className="btn-secondary" onClick={() => { if (window.confirm(copy[locale][0])) window.location.reload(); }}>{copy[locale][1]}</button>
  </div>;
}
