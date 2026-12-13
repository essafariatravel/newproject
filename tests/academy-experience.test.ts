import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {recommendedModule,parseAcademyView,sectionFor} from "../src/app/portal/academy/experience-model";
import {moduleIds} from "../src/app/portal/academy/curriculum";
describe("Academy native experience",()=>{
it("prioritizes verified quiz review before agency operational signals",()=>{expect(recommendedModule([],["wallet"],{replacements:5,openCorrections:3})).toEqual({id:"wallet",reason:"review"});expect(recommendedModule([],[],{replacements:2,openCorrections:1})).toEqual({id:"documents",reason:"documents"});expect(recommendedModule(["documents"],[],{replacements:2,openCorrections:1})).toEqual({id:"corrections",reason:"corrections"})});
it("never invents a signal and handles completed modules",()=>{expect(recommendedModule([],[],null)).toEqual({id:"first",reason:"sequence"});expect(recommendedModule(moduleIds,[],{replacements:9,openCorrections:3})).toBeNull()});
it("groups views without accepting unknown deep links",()=>{expect(sectionFor("lab")).toBe("practice");expect(sectionFor("sim")).toBe("practice");expect(sectionFor("knowledge")).toBe("resources");expect(parseAcademyView("assessment")).toBe("assessment");expect(parseAcademyView(["dest"])).toBe("training")});
it("uses native design tokens and only scoped aggregate signals",()=>{const css=readFileSync("src/app/portal/academy/academy.css","utf8"),server=readFileSync("src/lib/academy-operational-signals.ts","utf8");expect(css).toContain("var(--one-ink");expect(css).toContain("var(--one-rule");expect(css).toContain("padding-inline");expect(server).toContain("a.agency_id=$1");expect(server).toContain('[u.agencyId]');expect(server).not.toContain("d.reason");expect(server).not.toContain("a.internal_notes")});
});
