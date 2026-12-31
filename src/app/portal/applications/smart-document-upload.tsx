"use client";
import {useEffect,useId,useRef,useState} from "react";
import {useFormStatus} from "react-dom";
import {ALLOWED_MIME_TYPES,MAX_UPLOAD_BYTES} from "@/lib/types";
import {fileNameProblem} from "@/lib/filename";
import {compatibleMime} from "@/lib/upload-reliability";
import {needsPreparation,prepareAgencyFiles,preparationMessage,preparingLabel,preparedLabel,uploadLimitLabel} from "@/lib/prepare-agency-upload";
type Locale="fr"|"en"|"ar";
const labels={
 fr:{drop:"Déposez votre document ici",browse:"Parcourir les fichiers",or:"ou sélectionnez un fichier",invalid:"Format non autorisé. Choisissez un fichier compatible.",size:"Le fichier est vide.",single:"Sélectionnez un seul fichier.",fallback:"Sélection impossible. Réessayez avec Parcourir.",kept:"Le fichier précédent reste sélectionné.",paste:"ou collez une image (Ctrl ou ⌘ + V)",change:"Changer le fichier",remove:"Retirer",preview:"Vérifier avant envoi",office:"Aperçu non disponible pour ce format. Vérifiez le fichier avant envoi.",sending:"Transmission en cours…",secure:"Transmission sécurisée à ESSAFARIA",ready:"Fichier prêt à transmettre"},
 en:{drop:"Drop your document here",browse:"Browse files",or:"or select a file",invalid:"Unsupported format. Choose a compatible file.",size:"This file is empty.",single:"Select one file.",fallback:"Could not add the file. Try Browse.",kept:"Your previous file is still selected.",paste:"or paste an image (Ctrl or ⌘ + V)",change:"Change file",remove:"Remove",preview:"Check before sending",office:"Preview unavailable for this format. Check the file before sending.",sending:"Uploading…",secure:"Secure transmission to ESSAFARIA",ready:"File ready to send"},
 ar:{drop:"أفلت وثيقتك هنا",browse:"تصفح الملفات",or:"أو اختر ملفاً",invalid:"صيغة غير مسموح بها. اختر ملفاً متوافقاً.",size:"الملف فارغ.",single:"اختر ملفاً واحداً.",fallback:"تعذّرت الإضافة. جرّب التصفّح.",kept:"الملف السابق لا يزال محدداً.",paste:"أو الصق صورة (Ctrl أو ⌘ + V)",change:"تغيير الملف",remove:"إزالة",preview:"تحقق قبل الإرسال",office:"المعاينة غير متاحة لهذه الصيغة. تحقق من الملف قبل الإرسال.",sending:"جارٍ الإرسال…",secure:"إرسال آمن إلى ESSAFARIA",ready:"الملف جاهز للإرسال"}
};
export function SmartDocumentUpload({locale,label,submitLabel}:{locale:Locale;label:string;submitLabel:string;existingFiles?:{name:string;size:number;sha256?:string|null;label?:string}[]}){
 const t=labels[locale],id=useId(),input=useRef<HTMLInputElement>(null),replacement=useRef<HTMLInputElement>(null),container=useRef<HTMLDivElement>(null),{pending}=useFormStatus();
 const preparing=useRef(false);
 const [optimized,setOptimized]=useState(false),[compressing,setCompressing]=useState(false),[file,setFile]=useState<File|null>(null),[error,setError]=useState(""),[drag,setDrag]=useState(false),[url,setUrl]=useState("");
 const previewable=!!file&&["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type);
 useEffect(()=>{setUrl("");if(!file||!previewable)return;const u=URL.createObjectURL(file);setUrl(u);return()=>URL.revokeObjectURL(u)},[file,previewable]);
 // Block implicit submissions too, including while an old selection is still present.
 useEffect(()=>{
  const field=input.current,form=field?.form;
  if(!field||!form)return;
  function blockIncomplete(event:SubmitEvent){
   const selected=field?.files?.[0];
   if(preparing.current||!selected||selected.size>MAX_UPLOAD_BYTES)event.preventDefault();
  }
  form.addEventListener("submit",blockIncomplete,true);
  return ()=>form.removeEventListener("submit",blockIncomplete,true);
 },[]);
 function clear(){
  if(pending||preparing.current)return;
  if(input.current)input.current.value="";
  setOptimized(false);setFile(null);setError("");
  container.current?.focus({preventScroll:true});
 }
 function reject(message:string){
  if(!file&&input.current)input.current.value="";
  setError(file?message+" "+t.kept:message);
 }
 function select(next:File,external:boolean,optimizedCopy:boolean){
  // The unnamed replacement picker leaves the valid form file intact until success.
  if(external){
   if(!input.current)throw Error();
   const dt=new DataTransfer();
   dt.items.add(next);
   input.current.files=dt.files;
  }
  setFile(next);setOptimized(optimizedCopy);setError("");
  container.current?.focus({preventScroll:true});
 }
 async function accept(list:FileList|null,external=false){
  const field=input.current;
  if(!field||pending||preparing.current)return;
  const selected=list?.[0];
  if(!selected)return;
  if(list?.length!==1){reject(t.single);return}
  const mime=compatibleMime(selected.name,selected.type);
  if(!ALLOWED_MIME_TYPES.includes(mime)||!/\.(pdf|jpe?g|png|webp|docx?)$/i.test(selected.name)||fileNameProblem(selected.name)){reject(t.invalid);return}
  if(!selected.size){reject(t.size);return}
  const next=mime===selected.type?selected:new File([selected],selected.name,{type:mime,lastModified:selected.lastModified});
  if(!needsPreparation([next])){
   try{select(next,external||next!==selected,false)}catch{reject(t.fallback)}
   return;
  }
  // Never let the original, oversized file travel through the parent form.
  if(!external)field.value="";
  preparing.current=true;setCompressing(true);setError("");
  try{
   const [copy]=await prepareAgencyFiles([next]);
   if(input.current!==field)return;
   if(!copy||!copy.size||copy.size>MAX_UPLOAD_BYTES){reject(uploadLimitLabel(locale));return}
   try{select(copy,true,true)}catch{reject(t.fallback)}
  }catch(error){
   if(input.current===field)reject(preparationMessage(error,locale));
  }finally{
   preparing.current=false;
   if(input.current===field)setCompressing(false);
  }
 }
 const problem=compressing?<p role="status" className="r092-secure">{preparingLabel(locale)}</p>
   :error?<p className="r092-upload-error" role="alert">{error}</p>:null;
 return <div className="r092-upload" aria-busy={pending||compressing} ref={container}
  tabIndex={-1} role="group" aria-label={label} aria-keyshortcuts={file?undefined:"Control+V Meta+V"}
  onPaste={e=>{
    if(file||e.defaultPrevented||!e.clipboardData.files.length)return;
    e.preventDefault();
    accept(e.clipboardData.files,true);
  }}>
 <style>{`.r092-upload:focus{outline:2px solid #215777;outline-offset:3px}@media(pointer:coarse){.r092-upload .r092-paste{display:none}}`}</style>
 <input ref={input} id={id} className="r092-native" tabIndex={-1} type="file" name="file" disabled={compressing||pending} accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" aria-labelledby={id+'-requirement'} onChange={e=>accept(e.target.files)}/>
 {!file?<div className="r092-drop" data-drag={drag&&!compressing} onDragOver={e=>{e.preventDefault();if(!pending&&!preparing.current)setDrag(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDrag(false)}} onDrop={e=>{e.preventDefault();setDrag(false);accept(e.dataTransfer.files,true)}}>
 <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6"/></svg><strong id={id+'-requirement'}>{({fr:"Déposer : ",en:"Drop: ",ar:"أفلت: "}[locale])+label}</strong><span>{t.or}<span className="r092-paste"> {t.paste}</span></span><button type="button" className="btn-primary" onClick={()=>input.current?.click()} disabled={pending||compressing}>{t.browse}</button><small>{uploadLimitLabel(locale)}</small></div>:<div className="r092-selected fluid-selected-file">
 <div className="r092-file-line">
   <div role="status"><span id={id+'-requirement'} className="sr-only">{label}</span><strong>{optimized?preparedLabel(locale):t.ready}</strong><p><bdi>{file.name} · {Math.ceil(file.size/1024)} {locale==="fr"?"Ko":locale==="ar"?"ك.ب":"KB"}</bdi></p></div>
   <input ref={replacement} type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
     disabled={pending||compressing} aria-labelledby={id+'-change '+id+'-requirement'}
     onChange={e=>{accept(e.currentTarget.files,true);e.currentTarget.value=""}}/>
   <button type="button" id={id+"-change"} className="btn-secondary btn-sm" disabled={pending||compressing} onClick={()=>replacement.current?.click()}>{t.change}</button>
   <button type="button" className="btn-secondary btn-sm" disabled={pending||compressing} onClick={clear}>{t.remove}</button>
 </div>
 {problem}
 {previewable?(url?<div className="r092-local-preview" aria-label={t.preview}><p>{t.preview}</p>{file.type==="application/pdf"?<iframe title={label} src={url} sandbox=""/>:<img alt={label} src={url}/>}</div>:null):<p>{t.office}</p>}
 <div className="fluid-send-bar"><span className="r092-secure">{t.secure}</span><button type="submit" className="btn-primary" disabled={pending||compressing}>{pending?t.sending:submitLabel}<span aria-hidden="true" className="directional"> →</span></button></div></div>}
 {!file&&problem}
 {!file?<p className="r092-secure">{t.secure}</p>:null}</div>
}
export function DocumentUploadNotice({message}:{message:string}){
 const [show,setShow]=useState(true);
 useEffect(()=>{const timer=window.setTimeout(()=>setShow(false),4500);return()=>window.clearTimeout(timer)},[message]);
 useEffect(()=>{if(show)return;const url=new URL(window.location.href);if(url.searchParams.get("ok")===message){url.searchParams.delete("ok");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash)}},[show,message]);
 return show?<div className="r092-notice" role="status"><span aria-hidden="true">✓</span>{message}<button type="button" aria-label="OK" onClick={()=>setShow(false)}>×</button></div>:null
}
