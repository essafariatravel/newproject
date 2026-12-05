import {describe,it,expect} from "vitest";
import { ACTIVATION_CAMPAIGN, CAMPAIGN_SUBJECT, CAMPAIGN_EXPECTED, campaignMetrics, matchCampaign, parseCampaignManifest, priorityScore, suspectedTestAccount } from "@/lib/agency-growth-v2";
const now = new Date("2027-01-10T00:00:00Z");
const date = (s:string)=>new Date(s);
const sentAt = "2026-12-05T14:30:07Z";
const entries = Array.from({length:CAMPAIGN_EXPECTED},(_,i)=>({email:"partner"+i+"@example.com",messageId:(1000000000000000+i).toString(16).padStart(16,"0"),sentAt}));
const manifest = {campaignId:ACTIVATION_CAMPAIGN,subject:CAMPAIGN_SUBJECT,entries};
describe("Commercial intelligence V2",()=>{
 it("flags specific fixtures without excluding legitimate names",()=>{
  expect(suspectedTestAccount("RateLimit Probe 123")).toBe(true);
  expect(suspectedTestAccount("E2E Agency")).toBe(true);
  expect(suspectedTestAccount("Agence Test")).toBe(true);
  expect(suspectedTestAccount("Contest Travel")).toBe(false);
  expect(suspectedTestAccount("Demoiselle Voyages")).toBe(false);
 });
 it("prioritizes active onboarding but never authorizes outreach",()=>{
  expect(priorityScore("activation","guide",date("2027-01-09"),null,now)).toBe(85);
  expect(priorityScore("activation","blocked",null,null,now)).toBe(0);
  expect(priorityScore("activation","cooldown",null,null,now)).toBe(0);
  expect(priorityScore("activation","newAccount",null,null,now)).toBe(0);
  expect(priorityScore("acquisition","registration",null,date("2026-12-01"),now)).toBe(80);
 });
 it("requires complete unique verified campaign-shaped rows",()=>{
  expect(parseCampaignManifest(JSON.stringify(manifest),now).entries).toHaveLength(93);
  expect(()=>parseCampaignManifest(JSON.stringify({...manifest,entries:entries.slice(1)}),now)).toThrow();
  expect(()=>parseCampaignManifest(JSON.stringify({...manifest,entries:[entries[0],...entries.slice(0,-1)]}),now)).toThrow();
  expect(()=>parseCampaignManifest(JSON.stringify(manifest),date("2026-12-04"))).toThrow();
  expect(()=>parseCampaignManifest(JSON.stringify({...manifest,subject:"wrong"}),now)).toThrow();
 });
 it("matches exactly and fails closed on duplicates or test accounts",()=>{
  const a={id:"a",email:entries[0]!.email.toUpperCase(),legalName:"Real Travel",tradingName:null,status:"ACTIVE"};
  expect(matchCampaign([entries[0]!],[a])[0]?.agencyId).toBe("a");
  expect(matchCampaign([entries[0]!],[a,{...a,id:"b",status:"SUSPENDED"}])[0]?.result).toBe("ambiguous");
  expect(matchCampaign([entries[1]!],[a])[0]?.result).toBe("unmatched");
  expect(matchCampaign([entries[0]!],[{...a,legalName:"RateLimit Probe 1"}])[0]?.result).toBe("suspectedTest");
 });
 it("does not count preexisting or unknown conversions and reports mature windows",()=>{
  const c = ["a","b","c","d","e"].map((agencyId,i)=>({agencyId,sentAt:date(sentAt),messageId:String(i)}));
  const result=campaignMetrics([...c,c[0]!],[
   {id:"a",submitted:1,firstSubmitted:date("2026-12-07")},
   {id:"b",submitted:1,firstSubmitted:date("2026-12-01")},
   {id:"c",submitted:1,firstSubmitted:date("2026-12-25")},
   {id:"d",submitted:0,firstSubmitted:null}
  ],now);
  expect(result).toMatchObject({imported:5,matched:4,preexisting:1,eligible:3,observed:2,after7:1,after30:2,unknown:1,mature7:3,mature30:3});
 });
});
