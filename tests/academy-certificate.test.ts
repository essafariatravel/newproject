import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { certificate, specimen } from "@/lib/academy-certificate";
import { renderCertificate } from "@/lib/academy-certificate-pdf";

const holder = { name: "Amel Ben Saïd", agencyName: "Agence de démonstration" };
const record = {score:7, date:"2026-12-14T23:15:00.000Z", bankVersion:3, reference:"0f090387-e66c-4442-bb7e-42b34237ce61"};

describe("Academy certificate", () => {
  it("keeps fictional credentials separate from records", () => {
    expect(specimen("ar").sample).toBe(true);
    expect(specimen("fr").reference).not.toMatch(/^[a-f0-9-]{36}$/);
    expect(certificate(holder,record,"fr")).toMatchObject({sample:false, date:"15 décembre 2026", name:holder.name});
    for (const score of [0,6,7.1,9,NaN]) expect(certificate(holder,{...record,score},"fr")).toBeNull();
    for (const change of [{date:"invalid"},{reference:"sample"},{bankVersion:0}]) {
      expect(certificate(holder,{...record,...change},"fr")).toBeNull();
    }
    expect(certificate({...holder,name:" "},record,"fr")).toBeNull();
  });
  it("cleans invisible formatting and line breaks in account data",()=>{
    expect(certificate({...holder,name:"Amel\n  Ben\u202e Saïd"},record,"fr")?.name).toBe(holder.name);
  });
  it.each(["fr","en","ar"] as const)("renders a private printable A4 PDF in %s",async locale=>{
    for(const item of [specimen(locale),certificate(holder,record,locale)!]){
      const bytes=await renderCertificate(item);
      const pdf=await PDFDocument.load(bytes);
      expect(pdf.getPageCount()).toBe(1);
      expect(pdf.getPage(0).getWidth()).toBeCloseTo(841.89,1);
      expect(pdf.getPage(0).getHeight()).toBeCloseTo(595.28,1);
      expect(pdf.getTitle()).toContain(item.copy.title);
      expect(pdf.getTitle()).not.toContain(holder.name);
      expect(pdf.getTitle()?.includes("SPECIMEN")).toBe(item.sample);
      expect(bytes.byteLength).toBeLessThan(900_000);
    }
  });
});
