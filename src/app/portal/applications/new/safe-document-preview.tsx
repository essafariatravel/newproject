"use client";
import {Component,useEffect,useState,type ReactNode} from "react";
import {compatibleMime} from "@/lib/upload-reliability";
import {reportUploadFailure} from "@/lib/upload-recovery-browser";
import {reportClientUploadError} from "@/lib/client-upload-errors";
type Locale="fr"|"en"|"ar";
const copy={fr:{fallback:"Aperçu indisponible. Le fichier reste sélectionné.",open:"Ouvrir le PDF local",download:"Télécharger le fichier local",retry:"Réessayer l’aperçu",loading:"Chargement de l’aperçu…",pdf:"Document PDF sélectionné. Ouvrez-le pour vérifier son contenu.",analysis:"Analyse visuelle indisponible. Les fichiers restent sélectionnés."},en:{fallback:"Preview unavailable. The file remains selected.",open:"Open local PDF",download:"Download local file",retry:"Retry preview",loading:"Loading preview…",pdf:"PDF selected. Open it to verify its content.",analysis:"Visual analysis unavailable. Files remain selected."},ar:{fallback:"المعاينة غير متاحة. يبقى الملف محدداً.",open:"فتح ملف PDF محلياً",download:"تنزيل الملف المحلي",retry:"إعادة المعاينة",loading:"جارٍ تحميل المعاينة…",pdf:"تم تحديد ملف PDF. افتحوه للتحقق من محتواه.",analysis:"التحليل المرئي غير متاح. تبقى الملفات محددة."}} as const;
export class DocumentCrashBoundary extends Component<{children:ReactNode;locale:Locale;fallback?:ReactNode},{failed:boolean}>{
 override state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 override componentDidCatch(error:Error){reportClientUploadError(error)}
 override render(){return this.state.failed?<div role="status" className="booking-muted"><span>{this.props.fallback??copy[this.props.locale].analysis}</span> <button type="button" className="booking-link" onClick={()=>this.setState({failed:false})}>{copy[this.props.locale].retry}</button></div>:this.props.children}
}
export function useSafeObjectUrl(file:File|null|undefined,active=true){
 const [entry,setEntry]=useState<{file:File;url:string;failed:boolean}|null>(null);
 useEffect(()=>{
  if(!file||!active){setEntry(null);return}
  let url:string|undefined;
  try{url=URL.createObjectURL(file);setEntry({file,url,failed:false})}
  catch{setEntry({file,url:"",failed:true});reportUploadFailure("preview","PREVIEW_UNAVAILABLE",file)}
  return()=>{if(url)try{URL.revokeObjectURL(url)}catch{}};
 },[file,active]);
 return entry?.file===file&&active?entry:null;
}
export function SafeDocumentPreview({file,locale,onExpand}:{file:File;locale:Locale;onExpand?:()=>void}){
 const t=copy[locale],entry=useSafeObjectUrl(file),mime=compatibleMime(file.name,file.type);
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[file]);
 if(!entry)return <p role="status">{t.loading}</p>;
 if(entry.failed||!entry.url)return <p role="status">{t.fallback}</p>;
 const links=<span className="flex flex-wrap items-center justify-center gap-3 p-2"><a className="booking-link" href={entry.url} download={file.name}>{t.download}</a></span>;
 if(/^image\/(jpeg|png|webp)$/.test(mime)&&!failed){
  const image=<img src={entry.url} alt={file.name} decoding="async" onError={()=>{setFailed(true);reportUploadFailure("preview","PREVIEW_UNAVAILABLE",file)}}/>;
  return onExpand?<button type="button" className="booking-preview-image" onClick={onExpand}>{image}</button>:image;
 }
 // Do not mount the browser PDF plug-in automatically; it is independent of form state.
 if(mime==="application/pdf"&&!failed)return <div className="p-4 text-center"><p>{t.pdf}</p><a className="booking-link" href={entry.url} target="_blank" rel="noopener noreferrer">{t.open} ↗</a>{links}</div>;
 return <div className="p-4 text-center"><p role="status">{t.fallback}</p>{links}</div>;
}
