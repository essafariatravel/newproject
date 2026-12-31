"use client";
import {useRouter} from "next/navigation";
import {useState,useRef,type FormEvent} from "react";
import {DatePicker} from "@/app/portal/agency-calendar";
import {canonicalPersonalCode} from "@/lib/traveller-hub-policy";
import {vaultCopy} from "@/lib/traveller-vault-copy";
import {ALLOWED_MIME_TYPES,MAX_UPLOAD_BYTES} from "@/lib/types";
import {fileNameProblem} from "@/lib/filename";
import {compatibleMime} from "@/lib/upload-reliability";
import {needsPreparation,prepareAgencyFiles,preparationMessage,preparingLabel,preparedLabel,uploadLimitLabel} from "@/lib/prepare-agency-upload";
const fileCopy={
 fr:{choose:"Choisir un fichier",change:"Changer de fichier",invalid:"Choisissez un seul fichier non vide dans un format autorisé.",kept:"Le fichier précédent reste sélectionné."},
 en:{choose:"Choose a file",change:"Change file",invalid:"Choose one non-empty file in an accepted format.",kept:"Your previous file is still selected."},
 ar:{choose:"اختر ملفًا",change:"تغيير الملف",invalid:"اختر ملفًا واحدًا غير فارغ بصيغة مقبولة.",kept:"لا يزال الملف السابق محددًا."}
};
type Type={id:string;code:string;name:string;name_fr:string|null;name_ar:string|null};
type Row={id:string;type_id:string;code:string;label:string;filename:string;size:number;issued_at:string|null;created_at:string;version:number;latest:boolean;reusable:boolean};
export function TravellerVault({locale,id,version,types,typesUnavailable=false,rows,ready,today}:{locale:"fr"|"en"|"ar";id:string;version:number;types:Type[];typesUnavailable?:boolean;rows:Row[];ready:boolean;today:string}){
 const t=vaultCopy[locale],router=useRouter(),[type,setType]=useState(""),[issued,setIssued]=useState(""),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),dialog=useRef<HTMLDialogElement>(null),[revision,setRevision]=useState(0);
 const picker=useRef<HTMLInputElement>(null),active=useRef<symbol|null>(null),saving=useRef(false);
 const [preparing,setPreparing]=useState(false),[optimized,setOptimized]=useState(false),copy=fileCopy[locale];
 const label=(r:Type)=>((locale==="fr"?r.name_fr:locale==="ar"?r.name_ar:null)||r.name);
 const current=types.find(x=>x.id===type);
 function open(typeId=""){if(dialog.current?.open||saving.current)return;active.current=null;setPreparing(false);setOptimized(false);setType(typeId);setIssued("");setFile(null);setMessage("");setRevision(n=>n+1);dialog.current?.showModal()}
 async function choose(files:FileList|null){
  const selected=files?.[0];
  if(!selected||saving.current||active.current||!dialog.current?.open)return;
  const fail=(reason:string)=>setMessage(file?reason+" "+copy.kept:reason);
  const mime=compatibleMime(selected.name,selected.type);
  if(files?.length!==1||!selected.size||!ALLOWED_MIME_TYPES.includes(mime)||!/\.(pdf|jpe?g|png|webp|docx?)$/i.test(selected.name)||fileNameProblem(selected.name)){
   fail(copy.invalid);return;
  }
  const next=mime===selected.type?selected:new File([selected],selected.name,{type:mime,lastModified:selected.lastModified});
  setMessage("");
  if(!needsPreparation([next])){setFile(next);setOptimized(false);return}
  // A closed or reopened drawer must never receive a late result from a different selection.
  const token=Symbol();
  active.current=token;setPreparing(true);
  try{
   const [readyFile]=await prepareAgencyFiles([next]);
   if(active.current!==token||!dialog.current?.open)return;
   if(!readyFile||!readyFile.size||readyFile.size>MAX_UPLOAD_BYTES){fail(uploadLimitLabel(locale));return}
   setFile(readyFile);setOptimized(true);
  }catch(error){
   if(active.current===token&&dialog.current?.open)fail(preparationMessage(error,locale));
  }finally{
   if(active.current===token){active.current=null;setPreparing(false)}
  }
 }
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();if(saving.current||active.current||!file||!file.size||file.size>MAX_UPLOAD_BYTES||!type||!dialog.current?.open)return;if(canonicalPersonalCode(current?.code??"")!=="PASSPORT"&&!issued){setMessage(t.issuedRequired);return;}saving.current=true;setBusy(true);setMessage("");try{
 const params=new URLSearchParams({type,version:String(version)});if(issued)params.set("issued",issued);
 const r=await fetch("/api/agency/travellers/"+id+"/vault?"+params,{method:"POST",headers:{"Content-Type":file.type,"X-File-Name":encodeURIComponent(file.name)},body:file,cache:"no-store"});if(!r.ok){const result=await r.json().catch(()=>null);setMessage(result?.code==="VAULT_CAPACITY"?t.capacity:t.error);return;}
 dialog.current?.close();setMessage(t.saved);router.refresh();
 }catch{setMessage(t.error)}finally{saving.current=false;setBusy(false)}}
 const href=(r:Row)=>"/api/agency/travellers/"+id+"/vault/"+r.id;
 const date=(d:string)=>new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeZone:"UTC",calendar:"gregory"}).format(new Date(d));
 const labelFor=(r:Row)=>{const x=types.find(x=>x.id===r.type_id);return x?label(x):r.label};
 return <section className="th-vault"><header className="th-section-head"><h2>{t.title}</h2>{ready&&types.length?<button type="button" className="btn-secondary" onClick={()=>open()}>+ {t.add}</button>:null}</header><p className="th-note">{t.note}</p>{!ready?<p className="th-note" role="status">{t.identity}</p>:null}{ready&&typesUnavailable?<p className="th-note" role="alert">{t.typesUnavailable}</p>:null}{message&&!dialog.current?.open?<p role="status" className="th-note">{message}</p>:null}
 {rows.length?rows.filter(r=>r.latest).map(r=><article key={r.id} className="th-vault-row"><div><strong>{labelFor(r)}</strong><small className="th-filename"><bdi>{r.filename}</bdi></small><small>{t.current} · V{r.version} · {r.issued_at?date(r.issued_at):date(r.created_at)}</small><small className="th-status" data-state={r.reusable?"valid":"renew"}>{r.reusable?t.available:t.review} · {t.declaration}</small></div><div className="th-row-actions"><a href={href(r)} download className="booking-link">{t.download}</a>{ready&&types.some(x=>x.id===r.type_id)?<button type="button" className="booking-link" onClick={()=>open(r.type_id)}>{t.replace}</button>:null}</div>{rows.some(x=>x.type_id===r.type_id&&!x.latest)?<details className="th-version-history"><summary>{t.history}</summary>{rows.filter(x=>x.type_id===r.type_id&&!x.latest).map(x=><div className="th-old-version" key={x.id}><small>V{x.version} · {date(x.created_at)} · <bdi>{x.filename}</bdi></small><a href={href(x)} download className="booking-link">{t.download}</a></div>)}</details>:null}</article>):<p className="th-note">{t.noFiles}</p>}
 <dialog ref={dialog} className="th-drawer" onClose={()=>{
  if(dialog.current?.open)return;
  active.current=null;setPreparing(false);setFile(null);setOptimized(false);
 }} onCancel={e=>{if(saving.current)e.preventDefault();else setMessage("")}} aria-labelledby="th-vault-title"><header className="th-section-head"><h2 id="th-vault-title">{t.add}</h2><button type="button" className="btn-secondary" disabled={busy} onClick={()=>{if(!saving.current){setMessage("");dialog.current?.close()}}} aria-label={t.close}>×</button></header><form className="th-drawer-form" key={revision} onSubmit={save}><label>{t.type}<select className="input" required disabled={busy||preparing} value={type} onChange={e=>setType(e.target.value)}><option value="">—</option>{types.map(x=><option key={x.id} value={x.id}>{label(x)}</option>)}</select></label><div><label htmlFor="vault-issued">{t.issued}</label><DatePicker ariaLabel={t.issued} id="vault-issued" name="vaultIssued" locale={locale} defaultValue="" min="1900-01-01" max={today} displayDayFirst onValueChange={setIssued}/><small>{t.dateHint}</small></div>
 <div role="group" aria-label={t.file} aria-busy={preparing||busy}
  onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void choose(e.dataTransfer.files)}}
  onPaste={e=>{if(!e.defaultPrevented&&e.clipboardData.files.length){e.preventDefault();void choose(e.clipboardData.files)}}}>
  <input ref={picker} hidden type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" disabled={preparing||busy}
   onChange={e=>{void choose(e.currentTarget.files);e.currentTarget.value=""}}/>
  <button type="button" className="btn-secondary" onClick={()=>picker.current?.click()} disabled={preparing||busy}>{file?copy.change:copy.choose}</button>
  <small>{uploadLimitLabel(locale)}</small>
  <div role="status">{preparing?preparingLabel(locale):file?<><bdi className="th-filename">{file.name}</bdi>{optimized?<small>{preparedLabel(locale)}</small>:null}</>:null}</div>
 </div>
 {message?<p role="alert">{message}</p>:null}<button className="btn-primary" disabled={busy||preparing||!file||!type||Boolean(canonicalPersonalCode(current?.code??"")!=="PASSPORT"&&!issued)}>{busy?"…":t.save}</button></form></dialog></section>
}
