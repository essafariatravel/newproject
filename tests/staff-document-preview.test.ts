import {describe,it,expect} from "vitest";
import {isStaffDocumentPath,previewMime,readStaffPreview,MAX_PREVIEW_BYTES} from "@/lib/staff-document-preview";
const id="12345678-1234-1234-1234-123456789abc";
describe("staff document workspace",()=>{
 it("accepts only exact internal document routes",()=>{for(const path of ["/api/documents/"+id,"/api/topups/"+id+"/proof","/api/registrations/"+id+"/documents/"+id])expect(isStaffDocumentPath(path)).toBe(true);for(const path of ["https://evil.test/api/documents/"+id,"//evil.test","/api/documents/"+id+"?x=1","/api/documents/../"+id])expect(isStaffDocumentPath(path)).toBe(false)});
 it("rejects active and unsupported types",()=>{for(const mime of ["text/html","image/svg+xml","application/msword"])expect(previewMime(mime)).toBeNull()});
 it("accepts verified PDF bytes without changing them",async()=>{const s="%PDF-1.7 synthetic";const b=await readStaffPreview(new Response(s,{headers:{"Content-Type":"application/pdf"}}),"application/pdf");expect(await b.text()).toBe(s)});
 it("rejects forged MIME, error pages and oversized headers",async()=>{for(const response of [new Response("<html>",{headers:{"Content-Type":"application/pdf"}}),new Response("%PDF-",{status:403,headers:{"Content-Type":"application/pdf"}}),new Response("%PDF-",{headers:{"Content-Type":"application/pdf","Content-Length":String(MAX_PREVIEW_BYTES+1)}})])await expect(readStaffPreview(response)).rejects.toThrow()});
});
