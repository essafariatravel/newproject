import {describe,it,expect,vi} from "vitest";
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
import { reconcileReceipt, readReceiptOnce, requestTimeout, isGroupReceipt } from "@/app/portal/applications/new/receipt-recovery";

it("keeps the local directory opt-in off hosted releases and non-loopback databases", () => {
  const local = { NODE_ENV:"development", ESSAFARIA_LOCAL_PANORAMA:"1", DATABASE_SCHEMA:"visa_os_preview",
    DATABASE_URL:"postgresql://127.0.0.1:56481/local_workspace" };
  expect([hubEnabled(local), vaultEnabled(local), groupEnabled(local)]).toEqual([true, true, true]);
  expect(documentIntelligenceEnabled(local)).toBe(false);
  for (const overrides of [
    { NODE_ENV:"production" }, { VERCEL:"1" }, { VERCEL_ENV:"preview" }, { VERCEL_TARGET_ENV:"preview" },
    { VERCEL_GIT_COMMIT_REF:"other" }, { ESSAFARIA_LOCAL_PANORAMA:"" }, { DATABASE_SCHEMA:"visa_os" },
    { DATABASE_URL:"postgres://db.example/local" }, { DATABASE_URL:local.DATABASE_URL + "?host=db.example" },
    { DATABASE_URL:"" }, { DATABASE_URL:"invalid" },
  ]) expect(panoramaAgencyPreview({...local, ...overrides})).toBe(false);
});

describe.each(["codex/isolated-clean-preview-agence-v2-20261221","codex/isolated-clean-preview-visa-os-public-agence-20261223"])("Panorama agency preview %s",ref=>{
 const preview={VERCEL_ENV:"preview",VERCEL_TARGET_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview",
   VERCEL_GIT_COMMIT_REF:ref};
 it("qualifies the directory, groups and vault on this isolated Preview without document analysis",()=>{
   expect(panoramaAgencyPreview(preview)).toBe(true);
   expect(hubEnabled(preview)).toBe(true);
   expect(groupEnabled(preview)).toBe(true);
   expect(vaultEnabled(preview)).toBe(true);
   expect(documentIntelligenceEnabled(preview)).toBe(false);
   for(const change of [{VERCEL_ENV:"production"},{VERCEL_TARGET_ENV:"production"},
      {DATABASE_SCHEMA:"visa_os"},{DATABASE_SCHEMA:""},{VERCEL_GIT_COMMIT_REF:preview.VERCEL_GIT_COMMIT_REF+"-copy"}]){
     const env={...preview,...change};
     expect(panoramaAgencyPreview(env)).toBe(false);
     expect(groupEnabled(env)).toBe(false);
     expect(hubEnabled(env)).toBe(false);
     expect(vaultEnabled(env)).toBe(false);
     expect(documentIntelligenceEnabled(env)).toBe(false);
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

describe("Interrupted agency submissions",()=>{
  const first={applicationId:"e443ae5a-1a57-41c6-b6c7-934a0c517ee4",reference:"A"};
  const second={applicationId:"449af29a-96eb-4951-9ab3-30b167f42d3a",reference:"B"};

  it("accepts only a complete set of distinct group receipts",()=>{
    expect(isGroupReceipt([first,second],2)).toBe(true);
    expect(isGroupReceipt([first,second],3)).toBe(false);
    expect(isGroupReceipt([first])).toBe(false);
    for(const invalid of [first, null, {...second,reference:"  "}, {...second,reference:"A"},
      {...second,applicationId:first.applicationId.toUpperCase()}, {...second,applicationId:"?"}]){
      expect(isGroupReceipt([first,invalid])).toBe(false);
    }
  });
  it("ignores a late receipt when its view has been closed",async()=>{
    const controller=new AbortController();
    const result=await reconcileReceipt(async()=>{
      controller.abort();
      return first;
    },()=>true,controller.signal,[0]);
    expect(result.state).toBe("stopped");
  });
  it("stops if connectivity drops between receipt reads",async()=>{
    let online=true;
    const read=vi.fn(async()=>{online=false;return null});
    const result=await reconcileReceipt(read,()=>online,new AbortController().signal,[0,0,0]);
    expect(result.state).toBe("offline");
    expect(read).toHaveBeenCalledTimes(1);
  });
  it("never treats a stalled read as permission to retry",async()=>{
    await expect(readReceiptOnce(()=>new Promise<null>(()=>{}),5)).rejects.toThrow("Receipt timeout");
  });
  it("limits network waits on older browsers",()=>{
    vi.useFakeTimers();
    try {
      vi.stubGlobal("AbortSignal",{});
      const signal=requestTimeout(12000);
      expect(signal.aborted).toBe(false);
      vi.advanceTimersByTime(12000);
      expect(signal.aborted).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

import {rankDestinations} from "@/app/portal/dashboard-search";
import {commonAliases} from "@/app/portal/destination-aliases";
describe("Agency destination shortcuts",()=>{
 const options=[{name:"Chine",id:"1",iso:"CN",aliases:commonAliases.CN!},{name:"Émirats arabes unis",id:"2",iso:"AE",aliases:commonAliases.AE!}];
 it.each(["Pékin","Beijing","بكين"])("matches %s to its available destination",(q)=>{
  expect(rankDestinations(options,q)[0]?.id).toBe("1");
 });
 it("matches accents and does not suggest a country out of the catalogue",()=>{
  expect(rankDestinations(options,"Dubai")[0]?.id).toBe("2");
  expect(rankDestinations(options,"Paris")).toEqual([]);
 });
});
