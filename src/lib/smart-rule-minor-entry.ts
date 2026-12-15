import {ageAtCreation} from "./application-rules";
export function minorRouteAgeAccepted(birth:string|null|undefined,createdOn:string,declaredMinor:boolean){
 const age=ageAtCreation(birth,createdOn);
 return age!==null&&(!declaredMinor||age<18);
}
export function minorEntryAvailable(hasQualification:boolean,step:number,pending:boolean){
 return hasQualification&&step===1&&!pending;
}

export function adultRouteAgeAccepted(birth:string|null|undefined,createdOn:string){const age=ageAtCreation(birth,createdOn);return age!==null&&age>=18}
