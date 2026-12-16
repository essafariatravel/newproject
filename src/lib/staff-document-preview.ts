/** Shared allowlist for authenticated staff previews; never accept external URLs. */
const uuid="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const pathPattern=new RegExp("^(?:/api/documents/"+uuid+"|/api/registrations/"+uuid+"/documents/"+uuid+"|/api/topups/"+uuid+"/proof)$","i");
export function isStaffDocumentPath(path:string){return pathPattern.test(path)}
export const MAX_PREVIEW_BYTES=10*1024*1024;
export function previewMime(mime:string){const m=mime.split(";")[0]?.trim().toLowerCase()??"";return ["application/pdf","image/jpeg","image/png","image/webp"].includes(m)?m:null}
export async function readStaffPreview(response:Response,expected?:string):Promise<Blob>{
 if(!response.ok)throw Error("HTTP");
 const mime=previewMime(response.headers.get("content-type")??"");
 if(!mime||(expected&&previewMime(expected)!==mime))throw Error("FORMAT");
 const n=Number(response.headers.get("content-length")??0);
 if(n>MAX_PREVIEW_BYTES)throw Error("SIZE");
 const reader=response.body?.getReader();if(!reader)throw Error("EMPTY");
 const chunks:Uint8Array<ArrayBuffer>[]=[];let size=0;
 try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>MAX_PREVIEW_BYTES){await reader.cancel();throw Error("SIZE")}chunks.push(new Uint8Array(r.value))}}finally{reader.releaseLock()}
 const blob=new Blob(chunks,{type:mime});const h=new Uint8Array(await blob.slice(0,12).arrayBuffer());
 const at=(s:string,offset=0)=>Array.from(s).every((c,i)=>h[offset+i]===c.charCodeAt(0));
 const valid=mime==="application/pdf"?at("%PDF-"):mime==="image/jpeg"?h[0]===255&&h[1]===216&&h[2]===255:mime==="image/png"?h[0]===137&&at("PNG",1)&&h[4]===13&&h[5]===10&&h[6]===26&&h[7]===10:at("RIFF")&&at("WEBP",8);
 if(!valid)throw Error("SIGNATURE");return blob;
}
