"use client";
import {classifyClientError} from "@/lib/upload-reliability";
import {reportUploadFailure} from "@/lib/upload-recovery-browser";
const recent=new Map<string,number>();
export function reportClientUploadError(error:unknown,override?:string){
 if(typeof window==="undefined"||window.location.pathname!=="/portal/applications/new")return;
 const code=override??classifyClientError(error),now=Date.now();
 if(now-(recent.get(code)??0)<30000)return;
 recent.set(code,now);reportUploadFailure("client",code);
}
export function observeClientUploadErrors(){
 const onError=(event:Event)=>{
  if(event instanceof ErrorEvent){reportClientUploadError(event.error);return}
  const target=event.target;
  // Only app-owned scripts/links. No external URL or document names are sent.
  if(target instanceof HTMLScriptElement||target instanceof HTMLLinkElement){
   try{const u=new URL(target instanceof HTMLScriptElement?target.src:target.href,location.origin);if(u.origin===location.origin&&(/^\/(?:_next\/static|document-guard)\//.test(u.pathname)))reportClientUploadError(undefined,"CLIENT_RESOURCE_ERROR")}catch{}
  }
 };
 const onRejection=(event:PromiseRejectionEvent)=>reportClientUploadError(event.reason);
 window.addEventListener("error",onError,true);window.addEventListener("unhandledrejection",onRejection);
 return()=>{window.removeEventListener("error",onError,true);window.removeEventListener("unhandledrejection",onRejection)};
}
