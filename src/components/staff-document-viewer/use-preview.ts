"use client";
import { useEffect,useState } from "react";
import { staffPreviewUrl,staffPreviewBlob,supportsPreviewMime,previewError,PreviewError,type PreviewFailure } from "./preview-policy";
import type { StaffPreviewFile } from "./workspace-policy";
export function hrefFor(file:StaffPreviewFile){return file.href??"/api/documents/"+encodeURIComponent(file.id)}
export function usePreview(file:StaffPreviewFile|undefined,attempt:number){
  const path=file?hrefFor(file):"",mime=file?.mime??null,key=file?path+":"+attempt:"";
  const supported=Boolean(file&&staffPreviewUrl(path)&&(mime===null?path.startsWith("/api/topups/"):supportsPreviewMime(mime)));
  const [state,setState]=useState<{key:string;blob?:Blob;error?:PreviewFailure}>({key:""});
  useEffect(()=>{
    if(!key||!supported)return;
    const controller=new AbortController();
    const timer=setTimeout(()=>{controller.abort();setState({key,error:"timeout"})},30000);
    void(async()=>{
      try{
        const r=await fetch(path,{cache:"no-store",credentials:"same-origin",redirect:"error",signal:controller.signal,headers:{"X-Document-Intent":"preview"}});
        const blob=await staffPreviewBlob(r,mime);
        if(!controller.signal.aborted)setState({key,blob});
      }catch(e){if(!controller.signal.aborted)setState({key,error:e instanceof PreviewError?previewError(e):"network"})}
      finally{clearTimeout(timer)}
    })();
    return()=>{clearTimeout(timer);controller.abort();setState(current=>current.key===key?{key:""}:current)};
  },[key,path,mime,supported]);
  return {key,blob:state.key===key?state.blob:undefined,error:file&&!supported?"unsupported" as const:state.key===key?state.error:undefined,supported};
}
