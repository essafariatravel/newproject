"use client";
import { useActionState, useState } from "react";
import { importGrowthCampaign, type CampaignImportState } from "@/app/actions/agency-growth-campaign";
import type { growthV2Copy } from "@/lib/agency-growth-v2-copy";

export function CampaignImport({ copy: c, writable }: { copy: (typeof growthV2Copy)[keyof typeof growthV2Copy]; writable: boolean }) {
  const [state, action, pending] = useActionState(importGrowthCampaign, {} as CampaignImportState);
  const [checked, setChecked] = useState(false);
  const [changed, setChanged] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  return <details className="mt-4 border-t border-line pt-4">
    <summary className="cursor-pointer text-sm font-semibold text-navy-900">{c.importTitle}</summary>
    <p className="my-3 max-w-3xl text-sm text-slate-600">{c.importHelp}</p>
    {!writable && <p className="mb-3 text-xs text-slate-600">{c.preview}</p>}
    <form action={fd => { if (file) fd.set("manifest", file); setChanged(false); action(fd); }} className="space-y-3">
      <input type="file" name="manifest" accept=".json,application/json" className="block max-w-full text-sm" disabled={pending} onChange={e => { setFile(e.target.files?.[0] ?? null); setChanged(true); setChecked(false); }} />
      {file && <p className="text-xs text-slate-600 break-all">{file.name}</p>}
      {writable && <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" checked={checked} onChange={e => setChecked(e.target.checked)} />{c.confirm}</label>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" name="operation" value="check" disabled={pending || !file}>{c.dryRun}</button>
        {writable && <button className="btn-primary" name="operation" value="commit" disabled={pending || !file || !checked || changed || !!state.error || !state.result || state.committed === true}>{c.commit}</button>}
      </div>
    </form>
    <div aria-live="polite" className="mt-3">
      {state.error && !changed && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.result && !changed && <><p className="mb-3 text-sm font-semibold">{state.committed ? c.done : c.checked}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(state.result).map(([key, value]) => <div key={key}><span className="text-xs text-slate-600">{c[key as keyof typeof state.result]}</span><p className="text-lg font-semibold tabular-nums">{value}</p></div>)}
        </div></>}
    </div>
  </details>;
}
