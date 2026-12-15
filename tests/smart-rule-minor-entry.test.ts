import {describe,it,expect} from "vitest";
import {minorEntryAvailable,minorRouteAgeAccepted} from "@/lib/smart-rule-minor-entry";
describe("Opt-in China minor entry",()=>{
 it("offers the minor option only at the first step for an eligible programme",()=>{expect(minorEntryAvailable(true,1,false)).toBe(true);expect(minorEntryAvailable(false,1,false)).toBe(false);expect(minorEntryAvailable(true,2,false)).toBe(false);expect(minorEntryAvailable(true,1,true)).toBe(false)});
 it("requires a real minor for the selected minor route",()=>{expect(minorRouteAgeAccepted("2008-12-16","2026-12-15",true)).toBe(true);expect(minorRouteAgeAccepted("2008-12-15","2026-12-15",true)).toBe(false);expect(minorRouteAgeAccepted("2027-01-01","2026-12-15",true)).toBe(false);expect(minorRouteAgeAccepted("","2026-12-15",true)).toBe(false)});
 it("allows adults among other members of a mixed group",()=>{expect(minorRouteAgeAccepted("1990-01-01","2026-12-15",false)).toBe(true)});
});
