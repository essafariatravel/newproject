import { describe, expect, it } from "vitest";
import { attachmentOwner, failureState } from "@/app/portal/applications/new/intake-state";

describe("agency attachment ownership",()=>{
  it("accepts the same person after a case or spacing correction",()=>{
    expect(attachmentOwner("   Inès   Aïd ", "dz", "a234567", "2031-05-22"))
      .toBe(attachmentOwner("INÈS AÏD", "DZ", "A234567", "2031-05-22"));
  });
  it("detects changes to the name, nationality, passport or expiry",()=>{
    const actual=attachmentOwner("لينا", "DZ", "A234567", "2031-05-22");
    expect(attachmentOwner("منى", "DZ", "A234567", "2031-05-22")).not.toBe(actual);
    expect(attachmentOwner("لينا", "QA", "A234567", "2031-05-22")).not.toBe(actual);
    expect(attachmentOwner("لينا", "DZ", "B234567", "2031-05-22")).not.toBe(actual);
    expect(attachmentOwner("لينا", "DZ", "A234567", "2030-05-22")).not.toBe(actual);
  });
});

describe("agency submission interruptions",()=>{
  const staging={awaitingReceipt:false,confirmationStarted:false,error:new TypeError()};
  it("keeps files available for retry",()=>{
    expect(failureState(staging)).toEqual({rejected:false,uncertain:false,interrupted:true});
  });
  it("keeps the receipt check mandatory after a lost, malformed or 5xx response",()=>{
    for(const finalStatus of [undefined,200,502,503]){
      expect(failureState({...staging,confirmationStarted:true,finalStatus})).toEqual({
        rejected:false,uncertain:true,interrupted:false,
      });
    }
  });
  it("does not forget a lost confirmation during a second upload failure",()=>{
    expect(failureState({...staging,awaitingReceipt:true})).toEqual({rejected:false,uncertain:true,interrupted:false});
  });
  it("shows the business error on a definitive rejection",()=>{
    expect(failureState({...staging,error:{code:"INSUFFICIENT_FUNDS"},confirmationStarted:true,finalStatus:400})).toEqual({
      rejected:true,uncertain:false,interrupted:false,
    });
  });
});
