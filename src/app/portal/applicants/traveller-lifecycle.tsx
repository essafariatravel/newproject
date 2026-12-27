"use client";
import {useRouter} from "next/navigation";
import {useRef,useState} from "react";
import {lifeCopy} from "@/lib/traveller-lifecycle-copy";
type Compare={id:string;name:string;passport:string;expiry:string|null;dob:string|null;version:number;eligible:boolean};
export function TravellerLifecycle({locale,id,version,archived,mergedInto,anchor,candidates}:{locale:"fr"|"en"|"ar";id:string;version:number;archived:boolean;mergedInto:string|null;anchor:Compare;candidates:Compare[]}){
 const t=lifeCopy[locale],router=useRouter(),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const panel=useRef<HTMLDialogElement>(null), [chosen,setChosen]=useState<Compare|null>(null);
 const action=chosen?"merge":archived?"restore":"archive";
 const title=chosen?t.merge:archived?t.restore:t.archive;
 function confirm(source:Compare|null){setChosen(source);setMessage("");panel.current?.showModal()}
 async function act(){
   if(busy||(chosen&&!chosen.eligible))return;
   const source=chosen;
   setBusy(true);setMessage("");try{const r=await fetch("/api/agency/travellers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,id,version,sourceId:source?.id,sourceVersion:source?.version})});if(!r.ok)throw Error("Failed");panel.current?.close();router.refresh()}catch{setMessage(t.error)}finally{setBusy(false)}}
 if(mergedInto)return <p id="traveller-management" className="th-note">{t.archived} · <a className="booking-link" href={"/portal/applicants/"+mergedInto}>{t.merged}</a></p>;
 return <section id="traveller-management" tabIndex={-1} className="th-lifecycle"><button type="button" disabled={busy} className="btn-secondary" aria-haspopup="dialog" onClick={()=>confirm(null)}>{archived?t.restore:t.archive}</button>{archived?<p className="th-note">{t.archived}</p>:null}{!archived&&candidates.length?<details className="th-version-history"><summary>{t.comparison}</summary>{candidates.map(c=><div key={c.id} className="th-merge-compare"><div>{[anchor,c].map(a=><div key={a.id}><strong>{a.name}</strong><small>{t.passport}: <bdi>{a.passport}</bdi></small><small>{t.dob}: <bdi>{a.dob??"—"}</bdi></small><small>{t.expiry}: <bdi>{a.expiry??"—"}</bdi></small></div>)}</div>{c.eligible?<button type="button" className="btn-secondary" disabled={busy} aria-haspopup="dialog" onClick={()=>confirm(c)}>{t.merge}</button>:<p className="th-note">{t.blocked}</p>}</div>)}</details>:null}<dialog aria-label={title} className="p36-panel p36-confirm" ref={panel} onCancel={e=>{if(busy)e.preventDefault()}}>
   <h2>{title}</h2>
   <p>{chosen?t.confirmMerge:archived?t.confirmRestore:t.confirmArchive}</p>
   {chosen&&<small>{{fr:"Fiche conservée",en:"Profile to keep",ar:"الملف الذي سيُحتفظ به"}[locale]}</small>}
   <strong><bdi>{anchor.name} · {anchor.passport}</bdi></strong>
   {chosen&&<><small>{{fr:"Fiche à fusionner",en:"Profile to merge",ar:"الملف المراد دمجه"}[locale]}</small>
   <strong><bdi>{chosen.name} · {chosen.passport}</bdi></strong></>}
   {message?<p role="alert" className="th-note">{message}</p>:null}
   <footer><button type="button" disabled={busy} className="btn-secondary" onClick={()=>panel.current?.close()}>{{fr:"Annuler",en:"Cancel",ar:"إلغاء"}[locale]}</button>
   <button type="button" disabled={busy} className="btn-primary" onClick={()=>void act()}>{busy?"…":title}</button></footer>
 </dialog></section>
}
