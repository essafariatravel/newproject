import {describe,it,expect} from "vitest";
import {reusableStagingToken,stagingReceiptKey,STAGED_REUSE_MS} from "@/lib/request-upload-retry";
describe("in-memory upload retry receipts",()=>{
 it("only reuses the identical file and expected slot within the bounded lifetime",()=>{
  const file=new File(["data"],"passport.pdf"),replacement=new File(["data"],"passport.pdf");
  const receipt={file,token:"document/0",at:1000};
  expect(reusableStagingToken(receipt,file,"document/0",2000)).toBe("document/0");
  expect(reusableStagingToken(receipt,replacement,"document/0",2000)).toBeNull();
  expect(reusableStagingToken(receipt,file,"document/1",2000)).toBeNull();
  expect(reusableStagingToken(receipt,file,"document/0",1000+STAGED_REUSE_MS)).toBeNull();
  expect(reusableStagingToken(receipt,file,"document/0",999)).toBeNull();
  expect(reusableStagingToken(undefined,file,"document/0",2000)).toBeNull();
 });
 it("isolates programmes, document types and slots",()=>{
  expect(new Set([stagingReceiptKey("visa-a","doc",0),stagingReceiptKey("visa-b","doc",0),stagingReceiptKey("visa-a","doc",1),stagingReceiptKey("visa-a","doc2",0)]).size).toBe(4);
 });
});

import { panoramaAgencyPreview,hubEnabled,documentIntelligenceEnabled,vaultEnabled } from "@/lib/traveller-hub-policy";
import { groupEnabled } from "@/lib/group-policy";
import { assignGroupFiles } from "@/app/portal/applications/new/group-batch";
import { reconcileReceipt } from "@/app/portal/applications/new/receipt-recovery";

describe("Panorama agency preview",()=>{
 const preview={VERCEL_ENV:"preview",VERCEL_TARGET_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview",
   VERCEL_GIT_COMMIT_REF:"codex/isolated-clean-preview-agence-v2-20261221"};
 it("qualifies only the isolated directory and groups",()=>{
   expect(panoramaAgencyPreview(preview)).toBe(true);
   expect(hubEnabled(preview)).toBe(true);
   expect(groupEnabled(preview)).toBe(true);
   expect(vaultEnabled(preview)).toBe(false);
   expect(documentIntelligenceEnabled(preview)).toBe(false);
   for(const change of [{VERCEL_ENV:"production"},{VERCEL_TARGET_ENV:"production"},
      {DATABASE_SCHEMA:"visa_os"},{DATABASE_SCHEMA:""},{VERCEL_GIT_COMMIT_REF:preview.VERCEL_GIT_COMMIT_REF+"-copy"}]){
     const env={...preview,...change};
     expect(panoramaAgencyPreview(env)).toBe(false);
     expect(groupEnabled(env)).toBe(false);
     expect(hubEnabled(env)).toBe(false);
   }
 });
 it("does not guess a traveller, overwrite an existing slot or share a personal file",()=>{
   const file=new File(["sample"],"a.pdf"),other=new File(["sample2"],"b.pdf");
   const members=[1,2,3].map(key=>({key,files:key===1?{passport:[file]}:{} as Record<string,File[]>}));
   for(const owner of [null,1,9])expect(assignGroupFiles(members,"passport",[{file:other,owner}])).toHaveProperty("error");
   expect(assignGroupFiles(members,"passport",[{file:other,owner:2},{file:other,owner:3}])).toHaveProperty("error");
   const result=assignGroupFiles(members,"passport",[{file:other,owner:3}]);
   if("error" in result)throw Error("valid assignment rejected");
   expect(result.members[2]?.files.passport?.[0]).toBe(other);
   expect(members[2]?.files.passport).toBeUndefined();
 });
 it("reconciles a slow receipt without replaying a submission",async()=>{
   let reads=0;
   const result=await reconcileReceipt(async()=>++reads===2?"receipt":null,()=>true,new AbortController().signal,[0,0,0]);
   expect(result).toEqual({state:"received",receipt:"receipt"});
   expect(reads).toBe(2);
 });
 it("distinguishes an unsuccessful read from a missing receipt",async()=>{
   const signal=new AbortController().signal;
   expect((await reconcileReceipt(async()=>{throw Error("offline")},()=>true,signal,[0])).state).toBe("unavailable");
   expect((await reconcileReceipt(async()=>null,()=>false,signal,[0])).state).toBe("offline");
   expect((await reconcileReceipt(async()=>null,()=>true,signal,[0,0])).state).toBe("missing");
 });
});
