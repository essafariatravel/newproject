import {describe,it,expect} from "vitest";
import {creativeV51,channelReview,loyaltyDistribution,learningResult,type Draft} from "../src/lib/growth-excellence";
const d:Draft={locale:"fr",title:"Titre",body:"Message",subject:"Sujet",preheader:"",cta:"portal"};
const x={channel:"EMAIL" as const,campaign:"c",now:100*86400000,consent:true,globalOptOut:false,historyComplete:true,frequencyDays:7,connectorReady:true,history:[]};
describe("Growth Excellence",()=>{
 it("renders branded draft with no live CTA",()=>{const r=creativeV51(d)!;expect(r.html).toContain("essafaria-logo-header.webp");expect(r.html).not.toContain("<a ");expect(r.reviewOnly).toBe(true)});
 it("escapes unsafe copy",()=>expect(creativeV51({...d,title:"<script>"})!.html).toContain("&lt;script&gt;"));
 it("supports RTL",()=>expect(creativeV51({...d,locale:"ar"})!.html).toContain('dir="rtl"'));
 it("rejects blank copy",()=>expect(creativeV51({...d,title:" " })).toBeNull());
 it("rejects injected subject headers",()=>expect(creativeV51({...d,subject:"abc\nabc"})).toBeNull());
 it("caps push and in-app copy",()=>{const r=creativeV51({...d,title:"x".repeat(120),body:"x".repeat(1800)})!;expect(r.webPush.title.length).toBe(60);expect(r.inApp.body.length).toBe(240)});
 it("never authorizes actual send",()=>expect(channelReview(x)).toBe("REVIEW_ONLY"));
 it("global opt-out wins",()=>expect(channelReview({...x,globalOptOut:true})).toBe("NO_CONSENT"));
 it("requires channel consent",()=>expect(channelReview({...x,consent:false})).toBe("NO_CONSENT"));
 it("incomplete evidence blocks",()=>expect(channelReview({...x,historyComplete:false})).toBe("HISTORY_REVIEW"));
 it("unknown delivery blocks",()=>expect(channelReview({...x,history:[{channel:"EMAIL",campaign:"old",at:0,state:"UNKNOWN"}]})).toBe("HISTORY_REVIEW"));
 it("cross-channel duplicate blocks",()=>expect(channelReview({...x,history:[{channel:"WHATSAPP",campaign:"c",at:0,state:"SENT"}]})).toBe("DUPLICATE"));
 it("cross-channel cooldown blocks",()=>expect(channelReview({...x,history:[{channel:"IN_APP",campaign:"other",at:x.now-1,state:"RESERVED"}]})).toBe("COOLDOWN"));
 it("unavailable connector blocks",()=>expect(channelReview({...x,connectorReady:false})).toBe("CHANNEL_UNAVAILABLE"));
 it("loyalty distribution exact boundaries",()=>expect(loyaltyDistribution([0,4,5,9,10,20],[0,5,10,20])).toEqual([2,2,1,1]));
 it("rejects unordered thresholds",()=>expect(loyaltyDistribution([1],[0,5,5,20])).toBeNull());
 it("rejects invalid volume",()=>expect(loyaltyDistribution([-1],[0,5,10,20])).toBeNull());
 it("learning progress is not a certificate",()=>expect(learningResult([0,null,1],[0,1,0])).toEqual({answered:2,correct:1,total:3,complete:false}));
});

import {promotionImpact} from "../src/lib/growth-excellence";
import {growthMetrics} from "../src/lib/growth-2027";
it("computes contribution parity without floating-point rounding",()=>expect(promotionImpact(1000000,600000,900000,10)).toEqual({before:"4000000",after:"3000000",difference:"-1000000",discountCost:"1000000",breakEven:"14"}));
it("does not promise parity when contribution is zero",()=>expect(promotionImpact(100,80,80,10)?.breakEven).toBeNull());
it("rejects missing or negative supplier cost",()=>expect(promotionImpact(100,0,90,10)).toBeNull());
it("reports product performance using eligible net amounts and distinct buyers",()=>{const at=new Date("2026-12-06T10:00:00Z"),a={id:"agency",name:"Synthetic",stage:"activation",priority:0,createdAt:at};const o={id:"1",agencyId:a.id,countryId:"c",productId:"p",submittedAt:at,net:"100.25"};expect(growthMetrics([a],[o,{...o,id:"2"}],at).products).toEqual([{productId:"p",orders:2,buyers:1,net:"20050"}])});

it("keeps V5.1 email on native portal palette and breaks long strings",()=>{const r=creativeV51({...d,title:"x".repeat(120)})!;expect(r.html).toContain("#071a33");expect(r.html).toContain("table-layout:fixed");expect(r.html).toContain("overflow-wrap:anywhere");expect(r.html).toContain("#e5e8eb")});
