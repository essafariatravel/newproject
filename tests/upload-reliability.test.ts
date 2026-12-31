import {describe,it,expect,vi} from "vitest";
import {compatibleMime,uploadBrowser,safeUploadCode,safeUploadFormat,safeUploadSize,retryableUploadStatus,uploadExtension} from "@/lib/upload-reliability";
describe("upload reliability",()=>{
 it("normalizes generic and equivalent MIME only",()=>{expect(compatibleMime("scan.PDF","application/octet-stream")).toBe("application/pdf");expect(compatibleMime("scan.jpeg","image/jpg")).toBe("image/jpeg");expect(compatibleMime("scan.pdf","image/png")).toBe("image/png");expect(compatibleMime("scan.exe","application/octet-stream")).toBe("application/octet-stream");});
 it("does not retain arbitrary metadata",()=>{expect(uploadExtension("private.person.HEIC")).toBe("heic");expect(safeUploadFormat("private")).toBe("other");expect(safeUploadCode("passport 123")).toBe("INTERNAL");expect(safeUploadSize(-1)).toBeNull();expect(safeUploadSize(10)).toBe(10);expect(uploadBrowser("Mozilla Chrome/1 Edg/2")).toBe("Edge");});
 it("only retries temporary HTTP errors",()=>{for(const s of [408,429,502,503,504])expect(retryableUploadStatus(s)).toBe(true);for(const s of [400,401,403,413,415])expect(retryableUploadStatus(s)).toBe(false);});
});

import {MAX_AGENCY_SOURCE_BYTES,needsPreparation,prepareAgencyFiles,preparationMessage} from "@/lib/prepare-agency-upload";
import {MAX_UPLOAD_BYTES} from "@/lib/types";
import {PDFDocument} from "pdf-lib";
import {optimizeScanPdf} from "@/lib/optimize-scan-pdf";

describe("agency attachment preparation",()=>{
  it("preserves reference identity for a ready file and includes both boundaries",async()=>{
    const f=new File([new Uint8Array(MAX_UPLOAD_BYTES)],"scan.pdf",{type:"application/pdf"});
    expect(MAX_UPLOAD_BYTES).toBe(2097152);
    expect(MAX_AGENCY_SOURCE_BYTES).toBe(20971520);
    expect(needsPreparation([f])).toBe(false);
    expect((await prepareAgencyFiles([f]))[0]).toBe(f);
    expect(needsPreparation([new File([f,"x"],"larger.pdf")])).toBe(true);
  });
  it("rejects oversize, mislabelled and non-compressible input atomically without disclosing names",async()=>{
    const sent=vi.spyOn(globalThis,"fetch").mockResolvedValue(new Response(null,{status:204}));
    try {
      const ok=new File(["test"],"first.jpg");
      for (const [name,size,mime,reason] of [
        ["secret.png",MAX_AGENCY_SOURCE_BYTES+1,"image/png","SOURCE_LIMIT"],
        ["secret.docx",MAX_UPLOAD_BYTES+1,"","WORD_LIMIT"],
        ["secret.jpg",MAX_UPLOAD_BYTES+1,"image/png","INVALID_SOURCE"],
      ] as const){
        const other=new File([new Uint8Array(size)],name,{type:mime});
        const input=[ok,other];
        await expect(prepareAgencyFiles(input)).rejects.toThrow(reason);
        expect(input[0]).toBe(ok);
        expect(input[1]).toBe(other);
      }
      expect(sent).toHaveBeenCalledTimes(3);
      expect(JSON.stringify(sent.mock.calls)).not.toContain("secret");
      for(const locale of ["fr","ar","en"] as const)expect(preparationMessage(new Error("private"),locale)).not.toContain("private");
    } finally {sent.mockRestore()}
  });
  it("preserves page count on PDF repacking and refuses to rewrite signed files",async()=>{
    const doc=await PDFDocument.create();
    doc.addPage([100,200]);doc.addPage([200,100]);
    const pdf=new Uint8Array(await doc.save());
    const padding=new Uint8Array(2097152);
    const f=new File([pdf,padding],"scan.pdf",{type:"application/pdf"});
    const copy=await optimizeScanPdf(f,MAX_UPLOAD_BYTES);
    expect(copy.size).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);
    const result=await PDFDocument.load(await copy.arrayBuffer());
    expect(result.getPages().map(p=>p.getWidth())).toEqual([100,200]);
    const signed=new File([pdf,"/ByteRange [0 1 2 3]",padding],"signed.pdf",{type:"application/pdf"});
    await expect(optimizeScanPdf(signed,MAX_UPLOAD_BYTES)).rejects.toThrow("PDF_PROTECTED");
  });
});
