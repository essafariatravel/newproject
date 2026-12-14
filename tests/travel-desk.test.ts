import {describe, expect, it} from "vitest";
import {parseDzd, stayLength, quote, customerText, findDeskActions} from "@/lib/travel-desk";

describe("agency desk", () => {
  it.each([["12 034,5",1203450],["٠٫٠٧",7],["۱۰۰.۵۰",10050],["0",0],["1\u202f222,25",122225]])("parses %s as exact centimes", (s,n) => {
    expect(parseDzd(s)).toBe(n);
  });
  it.each(["","0.001","-5","1e9","1,2,3","1 2","9999999999","2."])("rejects ambiguous amounts %s", s => {
    expect(parseDzd(s)).toBeNull();
  });
  it("counts inclusive calendar days without local timezone drift", () => {
    expect(stayLength("2028-02-28","2028-03-01")).toEqual({days:3,nights:2});
    expect(stayLength("2027-01-01","2027-01-01")).toEqual({days:1,nights:0});
    expect(stayLength("2027-02-29","2027-03-03")).toBeNull();
    expect(stayLength("2027-02-13","2027-01-01")).toBeNull();
  });
  const room={label:"Hôtel",quantity:"٢",sale:"2500,75",cost:"1200"};
  it("sums accurately and hides incomplete margins", () => {
    expect(quote([room])).toMatchObject({total:500150,margin:260150});
    expect(quote([room,{...room,cost:"",sale:"0.10"}])).toMatchObject({total:500170,margin:null});
    expect(quote([{...room,cost:"3000"}])?.margin).toBe(-99850);
  });
  it("rejects missing, invalid, oversized or partial quotes", () => {
    for (const rows of [[],[{...room,label:" "}],[{...room,cost:"x"}],[{...room,quantity:"0"}],[{...room,quantity:"2.3"}],[{...room,quantity:"1000"}],Array(21).fill(room)]) expect(quote(rows)).toBeNull();
  });
  it("keeps internal numbers out of the client version in all languages", () => {
    for(const locale of ["fr","ar","en"] as const){
      const text = customerText(quote([room])!,locale,{arrival:"2028-01-01",departure:"2028-01-04"});
      expect(text).toContain("Hôtel");
      expect(text).toContain("DZD");
      expect(text.replace(/[^0-9]/g,"")).not.toContain("120000");
      expect(text).not.toMatch(/marge|margin|الهامش/i);
      expect(text).toBe(customerText(quote([{...room,cost:"17.89"}])!,locale,{arrival:"2028-01-01",departure:"2028-01-04"}));
    }
  });
  it("matches agency actions across languages and ignores diacritics without widening access",()=>{
    const flags={groups:false,travellers:false};
    expect(findDeskActions("devis","ar",flags).map(x=>x.href)).toContain("/portal/tools");
    expect(findDeskActions("التَّكوين","en",flags).map(x=>x.href)).toContain("/portal/academy");
    expect(findDeskActions("groupe","fr",flags)).toEqual([]);
    expect(findDeskActions("voyageur","fr",{...flags,travellers:true})[0]?.href).toBe("/portal/applicants");
    expect(findDeskActions("group","fr",{...flags,groups:true})[0]?.href).toBe("/portal/applications/groups");
  });
});
