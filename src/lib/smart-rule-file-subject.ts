import {createHash} from "node:crypto";
import {passportKey,nameKey} from "@/lib/traveller-hub-policy";
import type {DraftFacts} from "@/lib/smart-rule-draft-policy";
/** Bind selections to the declared traveller. DOB corrections are handled
 * by member revision + explicit reconfirmation. This is not identity proof. */
export function draftSubjectFingerprint(f:DraftFacts){
 return createHash("sha256").update(JSON.stringify([1,nameKey(f.fullName??""),f.nationality?.trim().toUpperCase()??"",passportKey(f.passportNumber)])).digest("hex");
}
export function hasDraftSubject(f:DraftFacts){return Boolean(f.fullName?.trim()&&f.nationality?.trim()&&passportKey(f.passportNumber))}
export function canReconfirmDraftSubject(original:string,f:DraftFacts){return hasDraftSubject(f)&&original===draftSubjectFingerprint(f)}
export function validChargeFee(fee:string){return /^\d{1,12}(?:\.\d{1,2})?$/.test(fee)&&Number(fee)>0}
