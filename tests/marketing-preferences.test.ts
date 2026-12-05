import {describe,it,expect} from "vitest";
import {emailFingerprint,cleanMarketingPreference,preferenceState,CONSENT_VERSION,newUnsubscribeToken,parseSuppressionList,parseMarketingHistory} from "@/lib/marketing-preferences";
describe("marketing preferences",()=>{
 it("never infers consent from registration or changed address",()=>{
  const email="test@example.com",token=newUnsubscribeToken(),m={version:CONSENT_VERSION,emailHash:emailFingerprint(email),frequency:"daily",consent:true,unsubscribeToken:token,destinations:["CN","VN"]};
  expect(preferenceState(null,email,false).status).toBe("unknown");
  expect(preferenceState({terms:true},email,false).status).toBe("unknown");
  expect(preferenceState(m,"other@example.com",false).status).toBe("unknown");
  expect(preferenceState(m,email,true).status).toBe("suppressed");
  expect(preferenceState(m,email,false).frequency).toBe("daily");
  expect(preferenceState({...m,frequency:"none"},email,false).status).toBe("declined");
 });
 it("requires affirmative consent for all nonzero frequencies",()=>{
  expect(()=>cleanMarketingPreference("daily",null,[])).toThrow();
  expect(()=>cleanMarketingPreference("weekly","on",["xx"])).toThrow();
  expect(cleanMarketingPreference("daily","on",["VN","CN","VN"])).toEqual({frequency:"daily",destinations:["CN","VN"]});
  expect(cleanMarketingPreference("none",null,[]).frequency).toBe("none");
 });
 it("normalizes suppressions, rejects invalid rows and deduplicates",()=>{
  expect(parseSuppressionList(" A@Example.com\n a@example.com ; b@example.com")).toEqual([emailFingerprint("a@example.com"),emailFingerprint("b@example.com")]);
  expect(()=>parseSuppressionList("bad")).toThrow();
 });
 it("rejects invalid, duplicate and future history rows",()=>{
  const now=new Date("2026-12-05T17:00:00Z"),row={email:"a@example.com",messageId:"a12345678901",sentAt:"2026-12-05T10:00:00Z",campaign:"Vietnam"};
  expect(parseMarketingHistory(JSON.stringify([row]),now)).toHaveLength(1);
  expect(()=>parseMarketingHistory(JSON.stringify([row,row]),now)).toThrow();
  expect(()=>parseMarketingHistory(JSON.stringify([{...row,sentAt:"2026-12-06T00:00:00Z"}]),now)).toThrow();
 });
});
