"use client";
import {useEffect,useId,useRef,useState} from "react";
import {useFormStatus} from "react-dom";
import {ALLOWED_MIME_TYPES,MAX_UPLOAD_BYTES} from "@/lib/types";
import {fileNameProblem} from "@/lib/filename";
type Locale="fr"|"en"|"ar";
const labels={
 fr:{drop:"Déposez votre document ici",browse:"Parcourir les fichiers",or:"ou sélectionnez un fichier",formats:"PDF, JPEG, PNG, WEBP, DOC, DOCX · 2 Mo max.",invalid:"Format non autorisé. Choisissez un fichier compatible.",size:"Le fichier doit contenir des données et ne pas dépasser 2 Mo.",single:"Sélectionnez un seul fichier.",fallback:"Sélection impossible. Réessayez avec Parcourir.",kept:"Le fichier précédent reste sélectionné.",paste:"ou collez une image (Ctrl ou ⌘ + V)",change:"Changer le fichier",remove:"Retirer",preview:"Vérifier avant envoi",office:"Aperçu non disponible pour ce format. Vérifiez le fichier avant envoi.",sending:"Transmission en cours…",secure:"Transmission sécurisée à ESSAFARIA",ready:"Fichier prêt à transmettre"},
 en:{drop:"Drop your document here",browse:"Browse files",or:"or select a file",formats:"PDF, JPEG, PNG, WEBP, DOC, DOCX · 2 MB max.",invalid:"Unsupported format. Choose a compatible file.",size:"The file must not be empty or exceed 2 MB.",single:"Select one file.",fallback:"Could not add the file. Try Browse.",kept:"Your previous file is still selected.",paste:"or paste an image (Ctrl or ⌘ + V)",change:"Change file",remove:"Remove",preview:"Check before sending",office:"Preview unavailable for this format. Check the file before sending.",sending:"Uploading…",secure:"Secure transmission to ESSAFARIA",ready:"File ready to send"},
 ar:{drop:"أفلت وثيقتك هنا",browse:"تصفح الملفات",or:"أو اختر ملفاً",formats:"PDF, JPEG, PNG, WEBP, DOC, DOCX · 2 MB",invalid:"صيغة غير مسموح بها. اختر ملفاً متوافقاً.",size:"يجب ألا يكون الملف فارغاً أو يتجاوز 2 ميغابايت.",single:"اختر ملفاً واحداً.",fallback:"تعذّرت الإضافة. جرّب التصفّح.",kept:"الملف السابق لا يزال محدداً.",paste:"أو الصق صورة (Ctrl أو ⌘ + V)",change:"تغيير الملف",remove:"إزالة",preview:"تحقق قبل الإرسال",office:"المعاينة غير متاحة لهذه الصيغة. تحقق من الملف قبل الإرسال.",sending:"جارٍ الإرسال…",secure:"إرسال آمن إلى ESSAFARIA",ready:"الملف جاهز للإرسال"}
};
export function SmartDocumentUpload({locale,label,submitLabel}:{locale:Locale;label:string;submitLabel:string;existingFiles?:{name:string;size:number;sha256?:string|null;label?:string}[]}){
 const t=labels[locale],id=useId(),input=useRef<HTMLInputElement>(null),replacement=useRef<HTMLInputElement>(null),container=useRef<HTMLDivElement>(null),{pending}=useFormStatus();
 const [large,setLarge]=useState<File|null>(null),[compressing,setCompressing]=useState(false),[file,setFile]=useState<File|null>(null),[error,setError]=useState(""),[drag,setDrag]=useState(false),[url,setUrl]=useState("");
 const previewable=!!file&&["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type);
 useEffect(()=>{setUrl("");if(!file||!previewable)return;const u=URL.createObjectURL(file);setUrl(u);return()=>URL.revokeObjectURL(u)},[file,previewable]);
 function clear(){
  if(input.current)input.current.value="";
  setLarge(null);setFile(null);setError("");
  container.current?.focus({preventScroll:true});
 }
 function reject(message:string){
  if(!file&&input.current)input.current.value="";
  setLarge(null);
  setError(file?message+" "+t.kept:message);
 }
 function select(next:File,external=false){
  // A separate, unnamed replacement input keeps the valid form file intact on failure.
  if(external){
   if(!input.current)throw Error();
   const dt=new DataTransfer();
   dt.items.add(next);
   input.current.files=dt.files;
  }
  setFile(next);setLarge(null);setError("");
  container.current?.focus({preventScroll:true});
 }
 function accept(list:FileList|null,external=false){
  if(pending||compressing)return;
  const next=list?.[0];
  if(!next)return;
  if(list?.length!==1){reject(t.single);return}
  if(!ALLOWED_MIME_TYPES.includes(next.type)||!/\.(pdf|jpe?g|png|webp|docx?)$/i.test(next.name)||fileNameProblem(next.name)){reject(t.invalid);return}
  if(next.size===0){reject(t.size);return}
  if(next.size>MAX_UPLOAD_BYTES){
   reject(t.size);
   if(["image/jpeg","image/png","image/webp"].includes(next.type)&&next.size<=20*1024*1024)setLarge(next);
   return;
  }
  try{select(next,external)}catch{reject(t.fallback)}
 }
 async function compress(){if(!large||compressing||pending)return;setCompressing(true);try{const bitmap=await createImageBitmap(large);try{if(bitmap.width*bitmap.height>50_000_000)throw Error("dimensions");const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error();ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);let blob:Blob|null=null;for(const quality of [.92,.85,.78,.7]){blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));if(blob&&blob.size<=MAX_UPLOAD_BYTES)break}if(!blob||!blob.size||blob.size>MAX_UPLOAD_BYTES)throw Error();const next=new File([blob],large.name.replace(/\.[^.]+$/,"")+"-compressed.jpg",{type:"image/jpeg"});select(next,true)}finally{bitmap.close()}}catch{setError(file?t.size+" "+t.kept:t.size)}finally{setCompressing(false)}}
 const problem=<> {error?<p className="r092-upload-error" role="alert">{error}</p>:null}{large?<div className="adaptive-upload-warning"><p>{({fr:"Créer une copie JPEG plus légère sur cet appareil. Le fichier original reste inchangé.",en:"Create a smaller JPEG copy on this device. The original stays unchanged.",ar:"إنشاء نسخة JPEG أصغر على جهازك. يبقى الملف الأصلي دون تغيير."}[locale])}</p><button type="button" className="btn-secondary btn-sm" disabled={compressing||pending} onClick={()=>void compress()}>{compressing?({fr:"Optimisation…",en:"Optimizing…",ar:"جارٍ التحسين…"}[locale]):({fr:"Optimiser la copie",en:"Optimize copy",ar:"تحسين النسخة"}[locale])}</button></div>:null}
</>;
 return <div className="r092-upload" aria-busy={pending||compressing} ref={container}
  tabIndex={-1} role="group" aria-label={label} aria-keyshortcuts={file?undefined:"Control+V Meta+V"}
  onPaste={e=>{
    if(file||e.defaultPrevented||!e.clipboardData.files.length)return;
    e.preventDefault();
    accept(e.clipboardData.files,true);
  }}>
 <style>{`.r092-upload:focus{outline:2px solid #215777;outline-offset:3px}@media(pointer:coarse){.r092-upload .r092-paste{display:none}}`}</style>
 <input ref={input} id={id} className="r092-native" tabIndex={-1} type="file" name="file" disabled={compressing||pending} accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" aria-labelledby={id+'-requirement'} onChange={e=>accept(e.target.files)}/>
 {!file?<div className="r092-drop" data-drag={drag&&!compressing} onDragOver={e=>{e.preventDefault();if(!pending)setDrag(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDrag(false)}} onDrop={e=>{e.preventDefault();setDrag(false);accept(e.dataTransfer.files,true)}}>
 <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6"/></svg><strong id={id+'-requirement'}>{({fr:"Déposer : ",en:"Drop: ",ar:"أفلت: "}[locale])+label}</strong><span>{t.or}<span className="r092-paste"> {t.paste}</span></span><button type="button" className="btn-primary" onClick={()=>input.current?.click()} disabled={pending||compressing}>{t.browse}</button><small><bdi>{t.formats}</bdi></small></div>:<div className="r092-selected fluid-selected-file">
 <div className="r092-file-line">
   <div role="status"><span id={id+'-requirement'} className="sr-only">{label}</span><strong>{t.ready}</strong><p><bdi>{file.name} · {Math.ceil(file.size/1024)} {locale==="fr"?"Ko":locale==="ar"?"ك.ب":"KB"}</bdi></p></div>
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
