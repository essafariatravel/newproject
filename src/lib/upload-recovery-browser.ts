import { retryableUploadStatus,uploadExtension } from "@/lib/upload-reliability";
export function reportUploadFailure(phase:"selection"|"inspection"|"transport"|"client"|"preview",code:string,file?:File){
 const body=JSON.stringify({action:"uploadDiagnostic",phase,code,...(file?{format:uploadExtension(file.name),size:file.size}:{})});
 // Best effort, never block booking. No offline document or metadata queue.
 try{void fetch("/api/agency/requests",{method:"POST",headers:{"Content-Type":"application/json"},body,keepalive:true}).catch(()=>{});}catch{/* Diagnostics never affect booking. */}
}
/** Safe only for idempotent staging slots; NEVER wrap final submission. */
export async function recoverUpload(send:(signal:AbortSignal)=>Promise<Response>,file:File):Promise<Response>{
 for(let attempt=0;;attempt++){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),45000);
  let response:Response;
  try{response=await send(controller.signal);}
  catch(error){reportUploadFailure("transport",controller.signal.aborted?"TIMEOUT":"NETWORK",file);if(attempt>=2)throw error;await new Promise(resolve=>setTimeout(resolve,500*2**attempt));continue;}
  finally{clearTimeout(timer);}
  if(response.status===413)reportUploadFailure("transport","HTTP_413",file);
  if(!retryableUploadStatus(response.status))return response;
  reportUploadFailure("transport","HTTP_"+response.status,file);
  if(attempt>=2)return response;
  await response.body?.cancel().catch(()=>{});
  await new Promise(resolve=>setTimeout(resolve,500*2**attempt));
 }
}
