import "server-only";
import { requirePermission, type Permission } from "@/lib/rbac";
import { AppError } from "@/lib/types";
import { assertMember,type Member } from "./dossiers";

// Each route must also enforce its own resource ownership and version checks.
export const operationRules={
  channels:"member",bulletin:"administrator",requestReceipt:"applications.create",catalogue:"applications.create",
  history:"documents.view.all",parts:"member",refresh:"member",activity:"member",
  notifications:"notifications.agency",seen:"notifications.agency",send:"communications.post.agency",
  replace:"documents.upload.own",cancel:"applications.create",topup:"funding",topupReceipt:"funding",
  passportSearch:"applicants.view.all",caseIdentity:"applicants.view.all",person:"applicants.view.all",
  personSummary:"applicants.view.all",favorites:"member",preferences:"member",language:"member",
  contact:"administrator",logo:"administrator",removeLogo:"administrator",
  security:"member",revoke:"member",logout:"member",
} as const satisfies Record<string,Permission|"member"|"administrator"|"funding">;

export function authorizeOperation(member:Member,action:string){
  assertMember(member);
  if(!Object.hasOwn(operationRules,action))throw new AppError("VALIDATION","Unavailable");
  const known=action as keyof typeof operationRules;
  const rule=operationRules[known];
  if(rule==="administrator"||rule==="funding"){
    if(member.role!=="AGENCY_ADMIN")throw new AppError("FORBIDDEN","Unavailable");
    if(rule==="funding"){
      requirePermission(member,"wallet.view.own");
      requirePermission(member,"transactions.view.own");
    }
  }else if(rule!=="member")requirePermission(member,rule);
  return known;
}
