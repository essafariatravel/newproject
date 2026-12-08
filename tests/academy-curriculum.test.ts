import {describe,it,expect} from "vitest";
import {moduleIds,lessons,searchModules,normalizeProgress,destinations} from "../src/app/portal/academy/curriculum";
describe("Academy curriculum",()=>{
 it("provides complete FR EN AR content with valid questions and internal routes",()=>{for(const locale of ["fr","en","ar"] as const)for(const id of moduleIds){const l=lessons[locale][id];expect(l.title.trim()).not.toBe("");expect(l.steps.length).toBe(3);expect(l.choices.length).toBe(3);expect(l.correct).toBeGreaterThanOrEqual(0);expect(l.correct).toBeLessThan(l.choices.length);expect(l.explanation.trim()).not.toBe("");expect(destinations[id]).toMatch(/^\/portal\//)}});
 it("searches local content accent-insensitively",()=>{expect(searchModules("fr","premiere")).toContain("first");expect(searchModules("ar","المسافرين")).toContain("travellers");expect(searchModules("en","wallet")).toContain("wallet");expect(searchModules("fr","")).toEqual([...moduleIds]);expect(searchModules("en","zzz-no-match")).toEqual([])});
 it("discards invalid and duplicate device progress",()=>{expect(normalizeProgress(["first","bad","first",null,"wallet"])).toEqual(["first","wallet"]);expect(normalizeProgress({first:true})).toEqual([])});
});
