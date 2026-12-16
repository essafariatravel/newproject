import {describe,it,expect} from "vitest";
import {featureIsOpen,parseFeatureAvailability,portalFeatureKey} from "@/lib/portal-feature-policy";
describe("Simple portal coming soon switches",()=>{
 it("defaults closed including invalid values and failed settings read",()=>{for(const feature of ["academy","partners"] as const){expect(featureIsOpen({},feature)).toBe(false);expect(featureIsOpen({[portalFeatureKey(feature)]:"true"},feature)).toBe(false);expect(featureIsOpen({[portalFeatureKey(feature)]:false},feature)).toBe(false)}});
 it("opens one feature independently without opening the other",()=>{expect(featureIsOpen({"portal.features.academy":true},"academy")).toBe(true);expect(featureIsOpen({"portal.features.academy":true},"partners")).toBe(false);expect(featureIsOpen({"portal.features.partners":true},"academy")).toBe(false)});
 it("accepts only the two feature identifiers and exact boolean form values",()=>{expect(parseFeatureAvailability("academy","true")).toEqual({feature:"academy",available:true});expect(parseFeatureAvailability("partners","false")).toEqual({feature:"partners",available:false});expect(parseFeatureAvailability("wallet","true")).toBeNull();expect(parseFeatureAvailability("academy","1")).toBeNull();expect(parseFeatureAvailability("partners",null)).toBeNull()});
});
