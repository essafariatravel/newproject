import {describe,it,expect} from "vitest";
import {ONBOARDING_VERSION,REGISTRATION_MARKETING_EVENT,ONBOARDING_SNOOZE_SECONDS,parseRegistrationMarketingChoice,readPendingChoice,shouldInviteMarketing,onboardingScope} from "@/lib/marketing-onboarding";
import {PREFERENCE_EVENT,preferenceState,emailFingerprint} from "@/lib/marketing-preferences";
describe("marketing onboarding",()=>{
 it("accepts optional explicit frequency only and never infers an opt-in",()=>{
  expect(parseRegistrationMarketingChoice(null)).toBeNull();
  expect(parseRegistrationMarketingChoice("")).toBeNull();
  expect(parseRegistrationMarketingChoice("on")).toBeNull();
  expect(parseRegistrationMarketingChoice("daily")).toBe("daily");
  expect(parseRegistrationMarketingChoice("none")).toBe("none");
  expect(REGISTRATION_MARKETING_EVENT).not.toBe(PREFERENCE_EVENT);
 });
 it("binds an intention to the registered address and never grants consent",()=>{
  const hash=emailFingerprint("a@example.com"),meta={version:ONBOARDING_VERSION,emailHash:hash,source:"public_registration_intention",frequency:"daily"};
  expect(readPendingChoice(meta,hash)).toBe("daily");
  expect(readPendingChoice(meta,emailFingerprint("b@example.com"))).toBeNull();
  expect(readPendingChoice({...meta,source:"other"},hash)).toBeNull();
  expect(preferenceState(meta,"a@example.com",false).status).toBe("unknown");
 });
 it("never invites an opted out, declined, already consented, ineligible or snoozed account",()=>{
  const input={status:"unknown",pending:null,editable:true,snoozed:false,validAddress:true};
  expect(shouldInviteMarketing(input)).toBe(true);
  expect(shouldInviteMarketing({...input,pending:"weekly"})).toBe(true);
  expect(shouldInviteMarketing({...input,pending:"none"})).toBe(false);
  for(const status of ["declined","suppressed","consented"])expect(shouldInviteMarketing({...input,status})).toBe(false);
  expect(shouldInviteMarketing({...input,snoozed:true})).toBe(false);
  expect(shouldInviteMarketing({...input,editable:false})).toBe(false);
  expect(shouldInviteMarketing({...input,validAddress:false})).toBe(false);
 });
 it("scopes a 30 day snooze to the specific agency administrator and tenant",()=>{
  expect(ONBOARDING_SNOOZE_SECONDS).toBe(2592000);
  expect(onboardingScope("u","a")).not.toBe(onboardingScope("u","b"));
  expect(onboardingScope("u","a")).not.toBe(onboardingScope("v","a"));
 });
});
