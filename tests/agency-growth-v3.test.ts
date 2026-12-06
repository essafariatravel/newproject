import {describe,it,expect} from "vitest";
import {suspectedTestAccount,matchCampaign} from "@/lib/agency-growth-v2";
import {actionQueue,followUpDate,growthQueue,growthSort,growthView,latestActivity,sortGrowthRows,campaignDisplay} from "@/lib/agency-growth-v3";
import {COMMERCIAL_RELEASE_BRANCH,hubEnabled,vaultEnabled,consolidatedProductionEnabled} from "@/lib/traveller-hub-policy";
import {groupEnabled} from "@/lib/group-policy";
const now=new Date("2026-12-05T15:00:00Z");
describe("Growth V3",()=>{
 it("separates technical gate fixtures but preserves normal agency names",()=>{
  expect(suspectedTestAccount("gate-1790172439159 Agency A")).toBe(true);
  expect(suspectedTestAccount("gate-1790172833630 Agency B")).toBe(true);
  expect(suspectedTestAccount("Gate Travel")).toBe(false);
  expect(suspectedTestAccount("gate-1790172892757 Conc")).toBe(true);
  expect(suspectedTestAccount("gate-1790172892757 Concierge")).toBe(false);
  expect(suspectedTestAccount("Atlas Travel Group")).toBe(false);
  expect(suspectedTestAccount("gate-1790172439159 Agency A","Real name")).toBe(true);
  expect(matchCampaign([{email:"fixture@example.com",messageId:"id",sentAt:now.toISOString()}],[{id:"a",email:"fixture@example.com",legalName:"gate-1790172439159 Agency A",tradingName:null,status:"ACTIVE"}])[0]?.result).toBe("suspectedTest");
 });
 it("preserves consolidated production features across branch changes while isolating previews",()=>{
  const prod={VERCEL_ENV:"production",DATABASE_SCHEMA:"visa_os",VERCEL_GIT_COMMIT_REF:COMMERCIAL_RELEASE_BRANCH};
  const prev={...prod,VERCEL_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview"};
  for(const enabled of [hubEnabled,vaultEnabled,groupEnabled]) {expect(enabled(prod)).toBe(true);expect(enabled(prev)).toBe(true);expect(enabled({...prod,DATABASE_SCHEMA:"visa_os_preview"})).toBe(false);expect(enabled({...prod,VERCEL_GIT_COMMIT_REF:"random"})).toBe(true);expect(enabled({...prev,VERCEL_GIT_COMMIT_REF:"random"})).toBe(false);}
  expect(consolidatedProductionEnabled(prev)).toBe(false);
 });
 it("parses and preserves safe URL state",()=>{
  expect(growthView("campaign")).toBe("campaign");
  expect(growthView(undefined,"1")).toBe("quality");
  expect(growthView("invalid")).toBe("network");
  expect(growthQueue("waiting")).toBe("waiting");
  expect(growthQueue(["waiting"])).toBe("all");
  expect(growthSort("activity")).toBe("activity");
  expect(growthSort("random")).toBe("priority");
 });
 it("does not mix waiting or suppressed accounts into the attention queue",()=>{
  expect(actionQueue("blocked")).toBe("suppressed");
  expect(actionQueue("cooldown")).toBe("waiting");
  expect(actionQueue("newAccount")).toBe("waiting");
  expect(actionQueue("guide")).toBe("attention");
  expect(actionQueue("noUser")).toBe("attention");
 });
 it("calculates historical follow-up dates and rejects future contact timestamps",()=>{
  expect(followUpDate(new Date("2026-12-04T15:00:00Z"),now)?.toISOString()).toBe("2026-12-11T15:00:00.000Z");
  expect(followUpDate(new Date("2026-11-28T15:00:00Z"),now)).toBeNull();
  expect(followUpDate(new Date("2026-12-06"),now)).toBeNull();
  expect(followUpDate(null,now)).toBeNull();
  expect(latestActivity(null,new Date("invalid"),now)).toEqual(now);
 });
 it("keeps deterministic order and never mutates source rows",()=>{
  const a={id:"a",name:"B",priority:90,latestActivity:now,stage:"activation" as const,queue:"attention" as const};
  const b={...a,id:"b",name:"A",latestActivity:new Date("2026-12-01")};
  expect(sortGrowthRows([a,b],"priority","en").map(r=>r.id)).toEqual(["b","a"]);
  expect(sortGrowthRows([b,a],"activity","en").map(r=>r.id)).toEqual(["a","b"]);
  expect(sortGrowthRows([a,b],"name","fr").map(r=>r.id)).toEqual(["b","a"]);
 });
 it("does not present an unimported campaign as a measured zero",()=>{
  expect(campaignDisplay(0,0,0)).toEqual({pending:93,measurable:false,rate:null});
  expect(campaignDisplay(40,20,5)).toEqual({pending:53,measurable:true,rate:0.25});
  expect(campaignDisplay(93,0,0).rate).toBeNull();
 });
});
