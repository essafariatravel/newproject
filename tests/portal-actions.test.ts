import {describe, expect, it} from "vitest";
import {findPortalActions} from "@/lib/portal-actions";

describe("agency navigation", () => {
  const flags={groups:false,travellers:false};
  it("matches across languages and ignores diacritics without widening access",()=>{
    expect(findPortalActions("التَّكوين","en",flags)).toContainEqual(expect.objectContaining({href:"/portal/academy"}));
    expect(findPortalActions("groupe","fr",flags)).toEqual([]);
    expect(findPortalActions("voyageur","fr",{...flags,travellers:true})[0]?.href).toBe("/portal/applicants");
    expect(findPortalActions("group","fr",{...flags,groups:true})[0]?.href).toBe("/portal/applications/groups");
  });
  it("leads to assessment records and keeps discontinued tools out of search",()=>{
    for (const query of ["devis","quotes","عرض السعر"]) expect(findPortalActions(query,"fr",flags)).toEqual([]);
    for (const query of ["attestation","certificate","شهادة"]) {
      expect(findPortalActions(query,"ar",flags)[0]?.href).toBe("/portal/academy?view=assessment");
    }
  });
});
