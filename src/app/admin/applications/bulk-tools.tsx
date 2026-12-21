"use client";

import { useEffect, useRef, useState } from "react";
import { bulkAssignAction, bulkPriorityAction } from "@/app/actions/applications";

const copy = {
  fr:{selected:"Dossiers sélectionnés",assign:"Affectation",priority:"Priorité",clear:"Désélectionner",choose:"Choisir",unassign:"Retirer l’affectation",reason:"Motif de la priorité (10 caractères minimum)",applyPriority:"Modifier la priorité",applyOwner:"Appliquer l’affectation",only:"Dossiers ouverts uniquement"},
  en:{selected:"Selected cases",assign:"Assignment",priority:"Priority",clear:"Clear selection",choose:"Choose",unassign:"Remove assignment",reason:"Reason for changing priority (at least 10 characters)",applyPriority:"Change priority",applyOwner:"Apply assignment",only:"Open cases only"},
  ar:{selected:"الطلبات المحددة",assign:"الإسناد",priority:"الأولوية",clear:"إلغاء التحديد",choose:"اختر",unassign:"إلغاء الإسناد",reason:"سبب تغيير الأولوية (10 أحرف على الأقل)",applyPriority:"تغيير الأولوية",applyOwner:"تطبيق الإسناد",only:"الطلبات المفتوحة فقط"},
};

type Option = { id: string; name: string };
type Props = {id:string;locale:keyof typeof copy;officers:Option[]|null;priorities:Option[]|null};
function selection(form: HTMLFormElement) {
  return Array.from(form.elements).filter((el): el is HTMLInputElement =>
    el instanceof HTMLInputElement && el.name==="ids" && el.checked && !el.disabled);
}

export function BulkTools({id,locale,officers,priorities}:Props) {
  const [count,setCount]=useState(0);
  const [mode,setMode]=useState<"officer"|"priority">(officers?"officer":"priority");
  const form=useRef<HTMLFormElement>(null);
  const t=copy[locale];
  const priority = !officers || (!!priorities && mode==="priority");
  useEffect(()=>{
    const node=form.current;
    if(!node) return;
    function refresh() { if(node) setCount(selection(node).length); }
    const change=(event:Event)=>{
      if(event.target instanceof HTMLInputElement && event.target.form===node && event.target.name==="ids") refresh();
    };
    refresh();
    document.addEventListener("change",change);
    window.addEventListener("pageshow",refresh);
    return ()=>{document.removeEventListener("change",change);window.removeEventListener("pageshow",refresh)};
  },[id]);
  const reset=()=>{
    if(form.current) for(const el of selection(form.current)) el.checked=false;
    setCount(0);
  };
  if(!officers && !priorities) return null;
  return <form id={id} ref={form} action={priority?bulkPriorityAction:async (data:FormData)=>{
      if(!data.get("assignedTo")) return;
      if(data.get("assignedTo")==="unassign") data.set("assignedTo","");
      await bulkAssignAction(data);
    }}
    className="ops-bulk" data-testid="bulk-bar" onSubmit={(event)=>{
      if(!selection(event.currentTarget).length) event.preventDefault();
    }}>
    <div className="ops-summary">
      <span role="status">{t.selected} <bdi>{count}</bdi></span>
      {count>0?<button type="button" onClick={reset}>{t.clear}</button>:<span>{t.only}</span>}
    </div>
    {count>0 ? <div className="ops-bulk-fields">
      {officers && priorities ? <div className="ops-toggle" role="group" aria-label={t.selected}>
        <button type="button" aria-pressed={!priority} onClick={()=>setMode("officer")}>{t.assign}</button>
        <button type="button" aria-pressed={priority} onClick={()=>setMode("priority")}>{t.priority}</button>
      </div> : null}
      {priority ? <>
        <label className="label">{t.priority}
          <select key="priority" name="priorityId" className="input" required defaultValue="">
            <option value="" disabled>{t.choose}</option>
            {priorities?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="label ops-reason">{t.reason}
          <input className="input" required minLength={10} maxLength={1000} name="reason"/>
        </label>
      </> : <label className="label">{t.assign}
        <select key="officer" name="assignedTo" className="input" required defaultValue="">
          <option value="" disabled>{t.choose}</option>
          <option value="unassign">{t.unassign}</option>
          {officers?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
      <button type="submit" className="btn-primary">{priority?t.applyPriority:t.applyOwner}</button>
    </div>:null}
  </form>;
}
