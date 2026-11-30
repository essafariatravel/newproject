import {describe,it,expect} from "vitest";
import {classifyClientError,compatibleMime,safeUploadCode,UPLOAD_PHASES} from "@/lib/upload-reliability";
describe("client upload resilience",()=>{
 it("classifies errors without exposing raw messages",()=>{expect(classifyClientError(new TypeError("private filename"))).toBe("CLIENT_TYPE_ERROR");expect(classifyClientError(new Error("Failed to execute removeChild"))).toBe("CLIENT_DOM_MUTATION");expect(classifyClientError(new Error("Loading chunk 123 failed"))).toBe("CLIENT_CHUNK_LOAD");expect(classifyClientError("private name")).toBe("CLIENT_EXCEPTION");});
 it("accepts only allowlisted diagnostic codes",()=>{expect(safeUploadCode("CLIENT_DOM_MUTATION")).toBe("CLIENT_DOM_MUTATION");expect(safeUploadCode("sensitive filename")).toBe("INTERNAL");expect(UPLOAD_PHASES).toContain("preview");expect(UPLOAD_PHASES).toContain("client");});
 it("normalizes valid generic MIME without permitting mismatches",()=>{expect(compatibleMime("document.pdf","")).toBe("application/pdf");expect(compatibleMime("document.pdf","image/png")).toBe("image/png");expect(compatibleMime("file.jpg","image/pjpeg")).toBe("image/jpeg");});
});
