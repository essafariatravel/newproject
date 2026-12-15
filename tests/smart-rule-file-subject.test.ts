import {describe,it,expect} from "vitest";
import {draftSubjectFingerprint,canReconfirmDraftSubject,hasDraftSubject,validChargeFee} from "@/lib/smart-rule-file-subject";
import {validateSubmissionRoster} from "@/lib/smart-rule-submission-policy";
const f={fullName:"Synthetic Person",nationality:"DZ",passportNumber:"123456789",passportExpiry:"2028-01-01",dateOfBirth:"2014-01-01"};
describe("Smart Rules final identity/finance guards",()=>{
 it("allows DOB correction with unchanged declared identity",()=>{expect(canReconfirmDraftSubject(draftSubjectFingerprint(f),{...f,dateOfBirth:"2014-02-01"})).toBe(true)});
 it("rejects changed passport, name or nationality",()=>{for(const changed of [{passportNumber:"987654321"},{fullName:"Other Person"},{nationality:"FR"}])expect(canReconfirmDraftSubject(draftSubjectFingerprint(f),{...f,...changed})).toBe(false)});
 it("does not bind an empty identity",()=>{expect(hasDraftSubject({})).toBe(false);expect(canReconfirmDraftSubject(draftSubjectFingerprint({}),{})).toBe(false)});
 it("rejects zero, negative and malformed fees",()=>{for(const n of ["0","0.00","-1","1e4","Infinity","1.234"])expect(validChargeFee(n)).toBe(false);expect(validChargeFee("11000.00")).toBe(true)});
 it("rejects invalid birthdays and duplicate passports across nationalities",()=>{expect(validateSubmissionRoster([{id:"a",facts:{...f,dateOfBirth:"2026-02-30"}}],"2026-12-15")).toBeNull();expect(validateSubmissionRoster([{id:"a",facts:f},{id:"b",facts:{...f,nationality:"FR"}}],"2026-12-15")).toBeNull()});
});
