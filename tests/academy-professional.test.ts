import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {professionalCourses,professionalTracks,professionalPreview} from "../src/app/portal/academy/professional-curriculum";
import {cleanBundle} from "../src/app/portal/academy/lms-model";
import {validContentKey} from "../src/app/portal/academy/content-model";
describe("V1 travel profession curriculum",()=>{
it("contains unique complete trilingual lessons in all three tracks",()=>{expect(professionalCourses).toHaveLength(9);expect(new Set(professionalCourses.map(x=>x.key)).size).toBe(professionalCourses.length);expect(new Set(professionalCourses.map(x=>x.track))).toEqual(new Set(professionalTracks));for(const c of professionalCourses){expect(validContentKey("lesson",c.key)).toBe(true);expect(cleanBundle(c.bundle)).toEqual(c.bundle);expect(c.minutes).toBeGreaterThan(0)}});
it("keeps exact seed and read-only preview content aligned",()=>{const sql=readFileSync("migrations/proposals/academy_v1_professional_content.sql","utf8");for(const c of professionalCourses){expect(sql).toContain("'"+c.key+"'");expect(sql).toContain("'"+JSON.stringify(c.bundle).replaceAll("'","''")+"'::jsonb")}for(const locale of ["fr","en","ar"] as const){const p=professionalPreview(locale);expect(p.every(x=>x.version===1&&!x.completed)).toBe(true);expect(p.map(x=>x.lesson)).toEqual(professionalCourses.map(c=>c.bundle[locale]))}});
});
