"use client";

import { useState } from "react";
import { corrections, selectedCorrections } from "@/lib/replacement-options.mjs";

type Props = {
  locale: string;
  disabled?: boolean;
  value?: string;
  onChange?: (value: string) => void;
};

export function ReplacementReason({ locale, disabled, value, onChange }: Props) {
  const [text, setText] = useState("");
  const reason = value ?? text;
  const setReason = onChange ?? setText;
  const language = locale === "ar" ? 2 : locale === "en" ? 1 : 0;
  const t = (fr: string, en: string, ar: string) => [fr, en, ar][language];
  const selected = selectedCorrections(reason);
  const custom = !!reason.trim() && !selected.length;
  return (
    <div className="grid min-w-0 gap-2 text-sm">
      <fieldset disabled={disabled || custom} className="min-w-0 disabled:opacity-70">
        <legend className="mb-1 font-medium text-slate-800">{t("Corrections à demander", "Corrections needed", "التصحيحات المطلوبة")}</legend>
        <div className="grid min-w-0 gap-x-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(13rem, 100%), 1fr))" }}>
          {corrections.map(item => (
            <label key={item.label[0]} className="cursor-pointer" style={{ flexDirection: "row", display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
              <input type="checkbox" className="size-[18px] shrink-0 accent-[#153a5c]" checked={selected.includes(item)}
                onChange={e => {
                  const options = e.target.checked ? [...selected, item] : selected.filter(v => v !== item);
                  setReason(options.map(v => v.guidance[language]).join("\n"));
                }} />
              {item.label[language]}
            </label>
          ))}
        </div>
      </fieldset>
      {custom && <p role="status">{t("Videz la consigne pour réutiliser les choix.", "Clear the instructions to use the options again.", "امسح التعليمات لاستخدام الخيارات مجددًا.")}</p>}
      <label className="grid gap-1 font-medium">
        {t("Consigne visible par l’agence", "Instructions visible to the agency", "التعليمات التي ستظهر للوكالة")}
        <textarea name="reason" value={reason} onChange={e => setReason(e.target.value)}
          placeholder={t("Indiquez ce que l’agence doit corriger.", "Explain what needs correcting.", "حدّد ما يجب على الوكالة تصحيحه.")}
          dir="auto" className="input min-h-28 max-h-80 w-full resize-y text-base font-normal [field-sizing:content]"
          rows={Math.min(10,Math.max(4,selected.length*3))}
          minLength={5} maxLength={1000} required disabled={disabled} />
      </label>
    </div>
  );
}
