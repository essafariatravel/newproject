import {describe,it,expect} from "vitest";
import { cents,isEligible,growthMetrics,simulateGrowth,simulatePromotion,planCalendar,loyaltyPreview,referralReview,DAY,type FinancialCandidate } from "../src/lib/growth-2027";
const now=new Date("2026-12-06T00:00:00Z");
const base:FinancialCandidate={id:"1",agencyId:"a",countryId:"dz",productId:"p",submittedAt:new Date(now.getTime()-DAY),net:"8000.00",ledgerNet:"8000.00",currency:"DZD",statusCode:"IN_PROCESS",draft:false,cancelled:false,charges:1,invalid:0,refunds:0};
describe("Growth 2027 financial and proposal contracts",()=>{
 it("matches exact cents",()=>expect(cents("8000.01")).toBe(800001n));
 it("rejects invalid money",()=>expect(cents("1.001")).toBeNull());
 it("accepts reconciled order",()=>expect(isEligible(base,now)).toBe(true));
 for(const variant of [{cancelled:true},{statusCode:"CANCELLED"},{draft:true},{charges:2},{invalid:1},{refunds:1},{ledgerNet:"1"},{currency:"EUR"},{net:"0",ledgerNet:"0"},{submittedAt:new Date(now.getTime()+1)}])it("excludes "+JSON.stringify(variant),()=>expect(isEligible({...base,...variant},now)).toBe(false));
 it("empty cohorts are unknown",()=>expect(growthMetrics([],[],now).cohort[0]?.rate).toBeNull());
 it("counts one order only",()=>expect(growthMetrics([{id:"a",createdAt:new Date(now.getTime()-100*DAY),stage:"conversion",priority:1,name:"A"}],[base,base],now).orders30).toBe(1));
 it("simulates 8m DA",()=>expect(simulateGrowth(500,5000,4,800000).gross).toBe(800000000));
 it("missing costs block",()=>expect(simulatePromotion(10000,null,1000,2000)).toBeNull());
 it("margin floor blocks",()=>expect(simulatePromotion(10000,9500,1000,0)?.eligible).toBe(false));
 it("positive margin remains hypothetical",()=>expect(simulatePromotion(10000,5000,1000,2000)?.eligible).toBe(true));
 it("30 distinct draft families",()=>expect(new Set(planCalendar(now).map(x=>x.family)).size).toBe(30));
 it("never dispatches",()=>expect(planCalendar(now).every(x=>!x.dispatch)).toBe(true));
 it("no unapproved loyalty thresholds",()=>expect(loyaltyPreview(10,null)).toBeNull());
 it("referral rejects self and duplicates",()=>expect(referralReview({sponsor:"a",referred:"a",approved:true,duplicate:false,reviewed:true,rewarded:false,eligibleOrders:1})).toBe(false));
 it("referral requires eligible order",()=>expect(referralReview({sponsor:"a",referred:"b",approved:true,duplicate:false,reviewed:true,rewarded:false,eligibleOrders:0})).toBe(false));
});

import {parseProposal} from "../src/lib/growth-2027";
const proposal={kind:"destination",requestId:"x",productId:"p",agencyId:"",cost:"6000",discount:"5",floor:"20",volume:"10",minOrders:"1",startsOn:"2026-12-06",endsOn:"2026-12-20"};
describe("Growth commercial proposal validation",()=>{
 it("normalizes decimals to cents and basis points",()=>expect(parseProposal(proposal,now).discountBps).toBe(500));
 it("requires targeted agency",()=>expect(()=>parseProposal({...proposal,kind:"agency"},now)).toThrow());
 it("does not silently broaden agency scope",()=>expect(()=>parseProposal({...proposal,agencyId:"a"},now)).toThrow());
 it("rejects missing cost",()=>expect(()=>parseProposal({...proposal,cost:""},now)).toThrow());
 it("rejects inverted dates",()=>expect(()=>parseProposal({...proposal,endsOn:"2026-12-05"},now)).toThrow());
 it("requires a positive volume",()=>expect(()=>parseProposal({...proposal,volume:"0"},now)).toThrow());
 it("restricts tier threshold to volume offers",()=>expect(()=>parseProposal({...proposal,minOrders:"10"},now)).toThrow());
});

import {validReferralCode,identityConflict,referralStage} from "../src/lib/growth-2027";
describe("Referral identity and lifecycle",()=>{
 it("accepts only opaque hex codes",()=>{expect(validReferralCode("a".repeat(48))).toBe(true);expect(validReferralCode("agency-id")).toBe(false)});
 it("blocks same normalized business name",()=>expect(identityConflict({name:"Voyage A",email:"x@a.com"},{name:"VOYAGE-A",email:"z@b.com"})).toBe(true));
 it("blocks shared email",()=>expect(identityConflict({name:"A",email:"X@A.COM"},{name:"B",email:"x@a.com"})).toBe(true));
 it("does not assume distinct agency means verified",()=>expect(referralStage("APPROVED",true,true,true,false)).toBe("REVIEW"));
 it("requires first eligible order even after review",()=>expect(referralStage("APPROVED",true,true,false,true)).toBe("WAITING_ORDER"));
 it("blocks inactive or non-distinct referrals",()=>expect(referralStage("APPROVED",false,true,true,true)).toBe("REVIEW"));
 it("never verifies rejected registrations",()=>expect(referralStage("REJECTED",true,true,true,true)).toBe("REJECTED"));
});

import {campaignLabel,TARGET} from "../src/lib/growth-2027";
describe("Final growth safeguards",()=>{
 it("unifies the strategic account target",()=>expect(TARGET).toBe(500));
 it("localizes every campaign",()=>expect(planCalendar(now).every(x=>campaignLabel(x.family,"fr")!==x.family&&campaignLabel(x.family,"ar")!==x.family)).toBe(true));
 it("blocks zero unverified cost",()=>expect(()=>parseProposal({...proposal,cost:"0"},now)).toThrow());
 it("requires an actual volume threshold",()=>expect(()=>parseProposal({...proposal,kind:"volume"},now)).toThrow());
 it("detects Algerian telephone aliases",()=>expect(identityConflict({name:"A",email:"a@a.dz",phone:"0550123456"},{name:"B",email:"b@b.dz",phone:"+213550123456"})).toBe(true));
 it("detects accented business aliases",()=>expect(identityConflict({name:"Évasion",email:"a@a.dz"},{name:"Evasion",email:"b@b.dz"})).toBe(true));
});
