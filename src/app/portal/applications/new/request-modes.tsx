"use client";

import Link from "next/link";
import {groupCopy} from "@/lib/group-copy";

type Props = {
  locale: "fr" | "en" | "ar";
  label: string;
  group: boolean;
  countryId?: string;
  visaId?: string;
};

/** Pass only public catalogue IDs to the other form. Never put personal fields in the URL. */
export function RequestModes({locale,label,group,countryId,visaId}: Props) {
  const copy = groupCopy[locale];
  const params = [
    !group && "mode=group",
    countryId && "destination=" + encodeURIComponent(countryId),
    countryId && visaId && "programme=" + encodeURIComponent(visaId),
  ].filter(Boolean).join("&");
  const href = "/portal/applications/new" + (params ? "?" + params : "");

  return (
    <nav className="group-mode-selector" aria-label={label}>
      {[false,true].map(isGroup => {
        const item = <>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx={isGroup ? 9 : 12} cy="7" r="3.5"/>
            <path d={isGroup ? "M2 21v-2a7 7 0 0 1 14 0v2M16 4a3.5 3.5 0 0 1 0 7m2 3a6 6 0 0 1 4 5v2" : "M5 21v-2a7 7 0 0 1 14 0v2"}/>
          </svg>
          {isGroup ? copy.group : copy.single}
        </>;
        const key = isGroup ? "group" : "single";
        return isGroup === group
          ? <a key={key} aria-current="page">{item}</a>
          : <Link key={key} href={href} prefetch={false}>{item}</Link>;
      })}
    </nav>
  );
}
