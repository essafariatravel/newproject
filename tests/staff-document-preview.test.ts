import { describe, expect, it } from "vitest";
import { staffPreviewBlob, staffPreviewUrl, boundedPdfScale, STAFF_PREVIEW_MAX_BYTES } from "../src/components/staff-document-viewer/preview-policy";
import { automaticDatabaseChangesForbidden } from "../scripts/lib/build-policy";
const id="97ae261b-8b30-4eef-8f07-4213cd1e98da";
const receipt="/api/topups/"+id+"/proof";
function response(data: string, mime: string, status=200, headers: Record<string,string>={}) {
  return new Response(data,{ status, headers:{"Content-Type":mime,...headers} });
}
describe("Staff private document preview", () => {
  it("allows only the existing authenticated file routes", () => {
    for (const path of ["/api/documents/"+id, "/api/registrations/"+id+"/documents/"+id, receipt]) expect(staffPreviewUrl(path)).toBe(true);
    for (const path of [receipt+"\n",receipt+"?token=a","https://example.com"+receipt,"//evil.example"+receipt,"/api/documents/../"+id,"/api/users/"+id,"/api/documents/invalid"]) expect(staffPreviewUrl(path)).toBe(false);
  });
  it("preserves verified PDF bytes, including receipt MIME discovery",async()=>{
    const fixture="%PDF-1.7\nfixture";
    for(const mime of ["application/pdf",null]) expect(await (await staffPreviewBlob(response(fixture,"application/pdf"),mime)).text()).toBe(fixture);
  });
  it.each([401,403,404,500,503])("rejects failed HTTP %s", async status=>{
    await expect(staffPreviewBlob(response("%PDF-1.7","application/pdf",status),"application/pdf")).rejects.toThrow();
  });
  it("rejects HTML, unknown MIME, and mismatched MIME",async()=>{
    await expect(staffPreviewBlob(response("<html>login</html>","application/pdf"),"application/pdf")).rejects.toThrow();
    await expect(staffPreviewBlob(response("<html>login</html>","text/html"),null)).rejects.toThrow();
    await expect(staffPreviewBlob(response("x","image/webp"),"image/jpeg")).rejects.toThrow();
    await expect(staffPreviewBlob(response("<svg/>","image/svg+xml"),null)).rejects.toThrow();
  });
  it("bounds preview size without affecting the download route",async()=>{
    await expect(staffPreviewBlob(response("%PDF-1.7","application/pdf",200,{"Content-Length":String(STAFF_PREVIEW_MAX_BYTES+1)}),"application/pdf")).rejects.toThrow();
    await expect(staffPreviewBlob(response("","image/png"),"image/png")).rejects.toThrow();
  });
  it("bounds page dimensions and pixels",()=>{
    const s=boundedPdfScale(10000,10000);expect(s*10000).toBeLessThanOrEqual(2400);expect(s*s*10000*10000).toBeLessThanOrEqual(4_000_001);
    expect(()=>boundedPdfScale(0,100)).toThrow();
    expect(()=>boundedPdfScale(Infinity,100)).toThrow();
  });
  it("prevents all automatic database changes for the isolated branch",()=>{
    expect(automaticDatabaseChangesForbidden("codex/urgent-hotfix-staff-document-preview-20261221")).toBe(true);
  });
});
