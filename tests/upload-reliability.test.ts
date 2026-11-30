import {describe,it,expect} from "vitest";
import {compatibleMime,uploadBrowser,safeUploadCode,safeUploadFormat,safeUploadSize,retryableUploadStatus,uploadExtension} from "@/lib/upload-reliability";
describe("upload reliability",()=>{
 it("normalizes generic and equivalent MIME only",()=>{expect(compatibleMime("scan.PDF","application/octet-stream")).toBe("application/pdf");expect(compatibleMime("scan.jpeg","image/jpg")).toBe("image/jpeg");expect(compatibleMime("scan.pdf","image/png")).toBe("image/png");expect(compatibleMime("scan.exe","application/octet-stream")).toBe("application/octet-stream");});
 it("does not retain arbitrary metadata",()=>{expect(uploadExtension("private.person.HEIC")).toBe("heic");expect(safeUploadFormat("private")).toBe("other");expect(safeUploadCode("passport 123")).toBe("INTERNAL");expect(safeUploadSize(-1)).toBeNull();expect(safeUploadSize(10)).toBe(10);expect(uploadBrowser("Mozilla Chrome/1 Edg/2")).toBe("Edge");});
 it("only retries temporary HTTP errors",()=>{for(const s of [408,429,502,503,504])expect(retryableUploadStatus(s)).toBe(true);for(const s of [400,401,403,413,415])expect(retryableUploadStatus(s)).toBe(false);});
});
