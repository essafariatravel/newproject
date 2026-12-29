import { describe, it, expect } from "vitest";
import { journeyOwner, journeyAgency, nextReview, validCampaignDates } from "@/lib/agency-journey-profile";
import type { AuthUser } from "@/lib/types";

const owner: AuthUser = {
  role: "SUPER_ADMIN", sessionId: "fixture", userStatus:"ACTIVE", id:"owner",
  mustChangePassword:false, mfaPending:false, email:"owner@example.org", name:"Owner",
  agencyId:null, agencyName:null, agencyStatus:null,
};
const row: Parameters<typeof nextReview>[0] = {
  submitted:0, step:null, login:new Date("2026-12-28T10:00:00Z"), logins:3, ready:true, choice:"unknown", uploads:0, paused:false,
};
describe("Agency profile", () => {
  it("requires an active owner with an authenticated staff session", () => {
    expect(journeyOwner(owner)).toBe(true);
    const denials: Partial<AuthUser>[] = [
      {agencyId:"tenant"},{userStatus:"SUSPENDED"},{mustChangePassword:true},{mfaPending:true},
      {sessionId:undefined},{role:"AGENCY_ADMIN"},{role:"ADMIN"},{role:"VISA_AGENT"},{role:"ACCOUNTING"},{role:"AGENCY_USER"},
    ];
    for (const p of denials) expect(journeyOwner({...owner,...p})).toBe(false);
  });
  it("never broadens a malformed selection to all agencies", () => {
    expect(journeyAgency(undefined)).toBe(null);
    const id = "50000000-0000-0000-0000-00000000000a";
    expect(journeyAgency(id.toUpperCase())).toBe(id);
    for (const value of [null,"",1,"not-an-id",[id],[id,id],id+"x"]) expect(journeyAgency(value)).toBe(false);
  });
  it("keeps an opt-out or shared address ahead of commercial opportunities", () => {
    expect(nextReview({...row,choice:"blocked",step:"review"})).toBe("blocked");
    expect(nextReview({...row,choice:"review",step:"start"})).toBe("reviewIdentity");
    expect(nextReview({...row,ready:false})).toBe("access");
    expect(nextReview({...row,uploads:1})).toBe("upload");
    expect(nextReview({...row,paused:true})).toBe("deferred");
  });
  it("does not infer submission from any optional signal or repeat login", () => {
    expect(nextReview(row)).toBe("guide");
    expect(nextReview({...row,logins:1})).toBe("observe");
    expect(nextReview({...row,logins:0,login:null})).toBe("access");
    for(const step of ["start","documents","resume"] as const) expect(nextReview({...row,step})).toBe("prepare");
    for(const step of ["price","destination","visa"] as const) expect(nextReview({...row,step})).toBe("catalogue");
    expect(nextReview({...row,step:"review"})).toBe("check");
    expect(nextReview({...row,step:"review",submitted:1})).toBe("firstCase");
    expect(nextReview({...row,submitted:2})).toBe("returning");
  });
  it("rejects invalid, future and noncanonical campaign timestamps", () => {
    const now=new Date("2026-12-29T12:30:00Z");
    const dates=validCampaignDates(["2026-12-27T10:00:00Z", "2026-12-29T12:30:01Z", "unverified",
      "2026-02-30T12:00:00Z", "2026-12-28T12:30:00.123Z"], now);
    expect(dates.map(d=>d.toISOString())).toEqual(["2026-12-28T12:30:00.123Z","2026-12-27T10:00:00.000Z"]);
  });
});
