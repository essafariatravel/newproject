import {describe,it,expect} from "vitest";
import {normalizeNavigation,normalizeReviews,pathProgress,reviewDue,dailyModule,algeriaDay} from "../src/app/portal/academy/learning-v5";
import {visaEvidence} from "../src/app/portal/academy/visa-provenance";
import {moduleIds} from "../src/app/portal/academy/curriculum";
describe("Academy 5.0 safe learning and visa intelligence",()=>{
it("validates device memory and refuses unknown routes",()=>{expect(normalizeNavigation({view:"https://invalid",module:"first",filter:"invalid"})).toEqual({view:"training",module:"first",filter:"all"});expect(normalizeNavigation({view:"compare",module:"first",filter:"done"})).toEqual({view:"compare",module:null,filter:"done"})});
it("uses real completed modules for path progress",()=>{expect(pathProgress(["first","wallet"]).map(p=>p.done)).toEqual([1,0,1]);expect(pathProgress(moduleIds).every(p=>p.done===p.total)).toBe(true)});
it("validates review dates and version and computes seven-day review",()=>{const now=Date.UTC(2026,11,8),r=normalizeReviews({first:{at:now-8*86400000,version:2},wallet:{at:now+1,version:0},bad:{at:1,version:0}},now);expect(reviewDue("first",2,r,now)).toBe(true);expect(reviewDue("first",3,r,now)).toBe(false);expect(r.wallet).toBeUndefined()});
it("deterministic local daily rotation",()=>{expect(moduleIds).toContain(dailyModule("2026-12-08"));expect(dailyModule("2026-12-08")).toBe(dailyModule("2026-12-08"));expect(algeriaDay(new Date("2026-12-07T23:30:00Z"))).toContain("08")});
it("displays only recorded evidence and never exposes reviewer identity",()=>{const e=visaEvidence({state:"ACTIVE",officialSource:"https://example.org/rule",verificationDate:"2026-12-01",reviewerId:"private",nationalityApplicability:["DZA","bad","DZA"]},"2026-12-08");expect(e).toEqual({state:"reviewed",date:"2026-12-01",source:"https://example.org/rule",nationalities:["DZA"]});expect(visaEvidence({state:"ACTIVE",officialSource:"javascript:alert(1)",verificationDate:"2026-12-01"},"2026-12-08").state).toBe("unverified");expect(visaEvidence({state:"ACTIVE",officialSource:"https://example.org",verificationDate:"2026-12-01",effectiveTo:"2026-12-07"},"2026-12-08").state).toBe("expired")});
});
