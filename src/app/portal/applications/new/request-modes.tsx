"use client";

import {Activity, createContext, useContext, useEffect, useRef, useState, type ReactNode} from "react";
import {readDraft,draftCopy,type DraftData} from "./request-drafts";
import {groupCopy} from "@/lib/group-copy";

type Preset = { countryId?: string, visaId?: string };
type Mode = "single" | "group";
type RecentProfile={id:string; name:string; reference:string};
type Workspace = {
  scope:string;
  suggestions:RecentProfile[];
  draft?:DraftData;
  draftId?:string;
  preset?: Preset;
  otherDirty: boolean;
  switchMode: (preset: Preset, dirty: boolean) => void;
};
const ModeContext = createContext<Workspace | null>(null);
export function useRequestMode() {
  return useContext(ModeContext);
}

/** Only the first switch carries over catalogue IDs. Each traveller and every
 * attachment stays in the original mode's component state until navigation. */
export function RequestWorkspace({single,group,initialGroup,scope,suggestions,resume,locale,initialCountryId,initialVisaId,fingerprint}: {
  scope:string;
  suggestions:RecentProfile[];
  locale:"fr"|"en"|"ar";
  resume?:string;
  initialVisaId?:string;
  initialCountryId?:string;
  fingerprint?:string;
  single: ReactNode;
  group: ReactNode;
  initialGroup: boolean;
}) {
  const [active, setActive] = useState<Mode>(initialGroup ? "group" : "single");
  const [presets, setPresets] = useState<Partial<Record<Mode, Preset>>>(() => ({[active]: {}}));
  const [otherDirty, setOtherDirty] = useState(false);
  const [restored,setRestored]=useState<DraftData|null|undefined>(resume?undefined:null);
  useEffect(()=>{
    if(!resume)return;
    const d=readDraft(scope,resume);
    setRestored(d&&d.countryId===initialCountryId&&d.visaId===initialVisaId&&d.fingerprint===fingerprint&&
      d.mode===(initialGroup?"group":"single")?d:null);
  },[scope,resume,initialCountryId,initialVisaId,initialGroup,fingerprint]);
  const root = useRef<HTMLDivElement>(null);
  function switchMode(preset: Preset, dirty: boolean) {
    const target = active === "group" ? "single" : "group";
    if (!group) return;
    setPresets(previous => ({ ...previous, [active]: preset, [target]: previous[target] ?? preset }));
    setOtherDirty(dirty);
    setActive(target);
    const params = new URLSearchParams();
    if (target === "group") params.set("mode", "group");
    const selection = presets[target] ?? preset;
    if (selection.countryId) params.set("destination", selection.countryId);
    if (selection.visaId) params.set("programme", selection.visaId);
    window.history.replaceState(null, "", location.pathname + (params.size ? "?" + params : ""));
    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(
      '[data-request-mode="' + target + '"] button[aria-pressed=true]'
    )?.focus({ preventScroll:true }));
  }
  return <div className="visa-workflow" ref={root}>
    {resume&&restored===null&&<p role="status" className="booking-warning">{draftCopy[locale].absent}</p>}
    {restored!==undefined&&(["single", "group"] as const).map(mode => presets[mode] && (
      <Activity key={mode} mode={active === mode ? "visible" : "hidden"}>
        <ModeContext.Provider value={{scope,suggestions,preset:presets[mode], switchMode, otherDirty,
          draft:restored?.mode===mode?restored:undefined,draftId:restored?.mode===mode?resume:undefined}}>
          <div data-request-mode={mode}>{mode === "group" ? group : single}</div>
        </ModeContext.Provider>
      </Activity>
    ))}
  </div>;
}

type Props = Preset & {
  locale: "fr" | "en" | "ar";
  label: string;
  group: boolean;
  dirty: boolean;
  disabled?: boolean;
};

export function RequestModes({locale,label,group,countryId,visaId,dirty,disabled}: Props) {
  const copy = groupCopy[locale];
  const workspace = useRequestMode();
  return (
    <div className="group-mode-selector" role="group" aria-label={label}>
      {[false,true].map(isGroup => (
        <button type="button" key={isGroup ? "group" : "single"} aria-pressed={isGroup===group} title={isGroup?copy.group:copy.single}
          disabled={disabled} onClick={() => { if (isGroup !== group) workspace?.switchMode({countryId, visaId}, dirty); }}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx={isGroup ? 9 : 12} cy="7" r="3.5"/>
            <path d={isGroup ? "M2 21v-2a7 7 0 0 1 14 0v2M16 4a3.5 3.5 0 0 1 0 7m2 3a6 6 0 0 1 4 5v2" : "M3 21v-2a7 7 0 0 1 14 0v2"}/>
          </svg>
          {isGroup ? {fr:"Groupe",en:"Group",ar:"جماعي"}[locale] : {fr:"Individuel",en:"Individual",ar:"فردي"}[locale]}
          {isGroup!==group&&workspace?.otherDirty&&<small>{({fr:"En préparation",en:"In progress",ar:"قيد التحضير"})[locale]}</small>}
        </button>
      ))}
    </div>
  );
}
