import {describe,it,expect} from "vitest";
import {staffPreviewBlob,imageHeaderDimensions,safeImageDimensions,STAFF_PREVIEW_MAX_BYTES,rotatedSize,fittedSize,statusFailure} from "../src/components/staff-document-viewer/preview-policy";
import {nextAttention,previousVersion,scopedFiles,matchingText,type StaffPreviewFile} from "../src/components/staff-document-viewer/workspace-policy";
import {mrzCheck,readTd3,passportMatch} from "../src/components/staff-document-viewer/intelligence";
import {previewExceedsLimit} from "../src/lib/document-preview-limits";
import {readFileSync} from "node:fs";
const png=(width:number,height:number)=>{const b=new Uint8Array(33);b.set([137,80,78,71,13,10,26,10]);const d=new DataView(b.buffer);d.setUint32(8,13);d.setUint32(12,0x49484452);d.setUint32(16,width);d.setUint32(20,height);return b};
const file=(id:string,scope:string,version:number,family="passport"):StaffPreviewFile=>({id,name:id,mime:"application/pdf",scope,version,family,status:"UPLOADED",current:true,review:{applicationId:scope,checklistItemId:family,version,updatedAt:"2026-12-21T00:00:00.000Z",canAccept:true,canReplace:true}});
describe("Workspace V3 policy",()=>{
 it("isolates the active case and only compares versions within the same exact checklist family",()=>{
  const a=file("a","case-a",3),old=file("old","case-a",2),other=file("other","case-a",2,"photo"),outside=file("outside","case-b",2);
  expect(scopedFiles([a,old,other,outside],a).map(f=>f.id)).toEqual(["a","old","other"]);
  expect(previousVersion([other,outside,old,a],a)?.id).toBe("old");
  expect(previousVersion([other,outside,a],a)).toBeUndefined();
 });
 it("does not auto-advance across cases, historical, completed, or accepted documents",()=>{
  const a=file("a","case",2),historical={...file("old","case",1),current:false},accepted={...file("accepted","case",1,"other"),status:"ACCEPTED"},next=file("next","case",1,"q");
  expect(nextAttention([a,historical,accepted,file("outside","different",1),next],a,new Set())).toEqual(next);
  expect(nextAttention([a,historical,accepted,next],a,new Set(["next"]))).toBeUndefined();
 });
 it("uses normalized Unicode PDF text search",()=>{expect(matchingText("RÉSERVATION  confirmée","reservation confirmée")).toBe(true);expect(matchingText("text"," ")).toBe(false)});
 it("recognizes bounded PNG dimensions before decoding",async()=>{
  expect(imageHeaderDimensions(png(720,960),"image/png")).toEqual({width:720,height:960});
  expect(safeImageDimensions(16000,16000)).toBe(false);
  await expect(staffPreviewBlob(new Response(png(10000,10000),{headers:{"content-type":"image/png"}}),"image/png")).rejects.toMatchObject({code:"large"});
  await expect(staffPreviewBlob(new Response(png(720,960),{headers:{"content-type":"image/png"}}),"image/png")).resolves.toBeInstanceOf(Blob);
 });
 it("rejects missing length overflow while streaming and cancels the source",async()=>{
  let cancelled=false;const chunk=new Uint8Array(1024*1024);
  const source=new ReadableStream<Uint8Array>({pull(c){c.enqueue(chunk)},cancel(){cancelled=true}});
  await expect(staffPreviewBlob(new Response(source,{headers:{"content-type":"application/pdf"}}),"application/pdf")).rejects.toMatchObject({code:"large"});
  expect(cancelled).toBe(true);
 });
 it("keeps the original download outside of preview budget",()=>{
  expect(previewExceedsLimit(STAFF_PREVIEW_MAX_BYTES)).toBe(false);expect(previewExceedsLimit(STAFF_PREVIEW_MAX_BYTES+1)).toBe(true);
  expect(previewExceedsLimit(NaN)).toBe(true);
  for(const route of ["src/app/api/documents/[id]/route.ts","src/app/api/registrations/[id]/documents/[docId]/route.ts","src/app/api/topups/[id]/proof/route.ts"]){
   const text=readFileSync(route,"utf8");expect(text).toContain('get("X-Document-Intent") === "preview" && previewExceedsLimit');expect(text.indexOf("previewExceedsLimit(",text.indexOf("export async function"))).toBeLessThan(text.indexOf("storageProvider().get("));
  }
 });
 it("keeps rotation and width fitting within the viewport geometry",()=>{expect(rotatedSize(1200,800,90)).toEqual({width:800,height:1200});expect(fittedSize(800,1200,400,600,"page",100)).toEqual({width:400,height:600});expect(fittedSize(800,1200,400,200,"width",100)).toEqual({width:400,height:600})});
 it("distinguishes private access and format failures",()=>{expect([401,403,404,413,415,500].map(statusFailure)).toEqual(["session","denied","missing","large","unsupported","unavailable"])});
 it("only accepts checksummed sample TD3 MRZ, and flags discrepancies",()=>{
  const a="P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<",b="L898902C36UTO7408122F1204159ZE184226B<<<<<10";
  expect(mrzCheck("L898902C3","6")).toBe(true);expect(readTd3(a+ "\n"+b)?.number).toBe("L898902C3");
  expect(readTd3(a+"\n"+b.slice(0,-1)+"1")).toBeNull();
  const parsed=readTd3(a+"\n"+b)!;
  expect(passportMatch(parsed,{number:"L898902C3",expiry:"2012-04-15"})).toEqual({number:"match",expiry:"match"});
  expect(passportMatch(parsed,{number:"X",expiry:null})).toEqual({number:"different",expiry:"unknown"});
 });
 it("protects both inline mutations with exact revision and current row checks",()=>{
  const action=readFileSync("src/app/actions/documents.ts","utf8");const docs=readFileSync("src/lib/documents.ts","utf8");const req=readFileSync("src/lib/document-requests.ts","utf8");
  expect(action).toContain('requirePermission(user,"documents.review")');expect(action).toContain('requirePermission(user,"applications.review")');
  expect(docs).toContain("latest.updatedAt.toISOString()!==expected.updatedAt");expect(docs).toContain("await assertWorkspaceDocumentCurrent(tx,input.workspaceExpected)");
  expect(req).toContain("await assertWorkspaceDocumentCurrent(tx,input.workspaceExpected)");expect(req).toContain("A document request is already open");
 });
 it("keeps agency review mutation UI unavailable and no embedded browser PDF iframe",()=>{
  const agency=readFileSync("src/app/portal/applications/document-viewer.tsx","utf8");const staff=readFileSync("src/components/staff-document-viewer/index.tsx","utf8");
  expect(agency).toContain('surface="agency"');expect(agency).not.toContain("<iframe");expect(staff).toContain('surface==="staff"?file?.review:undefined');
 });
});
