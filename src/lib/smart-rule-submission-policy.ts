import {isValidNationality} from "@/lib/nationalities";
import {passportKey,validApplicationPassport} from "@/lib/traveller-hub-policy";
import {algeriaToday} from "@/lib/travel-deadline";
import {ageAtCreation} from "@/lib/application-rules";
import type {DraftFacts} from "@/lib/smart-rule-draft-policy";
export function validateSubmissionRoster(members:readonly {id:string;facts:DraftFacts}[],today=algeriaToday()){
 if(!members.length||members.length>5||new Set(members.map(m=>m.id)).size!==members.length)return null;
 const result=[];
 for(const {id,facts:f} of members){
  const fullName=f.fullName?.trim(),nationality=f.nationality?.trim().toUpperCase(),passportNumber=passportKey(f.passportNumber),passportExpiry=f.passportExpiry,dateOfBirth=f.dateOfBirth;
  if(!fullName||fullName.length>200||!nationality||!isValidNationality(nationality)||!passportNumber||!passportExpiry||!dateOfBirth||ageAtCreation(dateOfBirth,today)===null||!validApplicationPassport(passportNumber,passportExpiry,today))return null;
  result.push({id,fullName,nationality,passportNumber,passportExpiry,dateOfBirth});
 }
 if(new Set(result.map(m=>m.passportNumber)).size!==result.length)return null;
 return result;
}
