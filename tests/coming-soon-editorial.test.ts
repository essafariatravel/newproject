import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
describe("Coming Soon editorial assets",()=>{
 it("ships the two approved optimized photographs intact and under 40 KiB each",()=>{
  for(const [name,digest] of [["academy","8f32772f171154b702b3867b95018e8bbd90f1cde239fd3df957ba59f6a636e7"],["partners","ee06454829858bc935297619c6445b4a9eda1cd50a0c56182ee4ea923a26a8d4"]]){
   const bytes=readFileSync("public/images/coming-soon/"+name+".webp");
   expect(bytes.subarray(0,4).toString()).toBe("RIFF");
   expect(bytes.subarray(8,12).toString()).toBe("WEBP");
   expect(bytes.length).toBeLessThan(40960);
   expect(createHash("sha256").update(bytes).digest("hex")).toBe(digest);
  }
 });
 it("keeps the content in native semantic components and a responsive grid",()=>{
  const source=readFileSync("src/components/feature-coming-soon.tsx","utf8");
  expect(source).toContain('href="/portal"');
  expect(source).toContain("<ol");
  expect(source).toContain('alt=""');
  expect(source).toContain('locale==="ar"?"rtl":"ltr"');
  const css=readFileSync("src/app/portal/agency-v2.css","utf8");
  expect(css).toContain("grid-template-columns:minmax(0,1.08fr) minmax(0,1fr)");
  expect(css).toContain("@media(max-width:760px)");
  expect(css).toContain("max-width:1280px");
  expect(css).toContain("align-self:start;border-radius:8px");
  expect(css.match(/\.feature-coming-soon-index\{[^}]+\}/)?.[0]).not.toMatch(/background|border-radius/);
  expect(css).toContain("position:absolute;inset-block-start:calc(100% + 1px)");
  expect(source).toContain("feature-coming-soon-signature");
  expect(source).not.toContain("btn-secondary feature-coming-soon-back");
 });
});
