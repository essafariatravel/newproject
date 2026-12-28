// Shared by the Node maintenance commands and the Next server.
import { env } from "node:process";
import { and,eq,inArray,isNull,notInArray,sql } from "drizzle-orm";
import { users,agencies } from "@/db/schema";
import { AGENCY_ROLES,STAFF_ROLES } from "@/lib/types";

// Existing schema has no human/service-account flag. An operator may exclude
// service principals by immutable ID without granting any new permissions.
export function nonInteractiveStaffIds(value=env.NON_INTERACTIVE_STAFF_IDS){
  const ids=[...new Set((value??"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean))];
  if(ids.some(id=>!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)))
    return null;
  return ids;
}

// An automation identity must not act as a human, even through an internal call.
export function isMachineOnly(user: { id: string; agencyId: string | null }) {
  return !user.agencyId && (user.id === env.VFS_CHINA_SERVICE_ACTOR_ID?.trim().toLowerCase() ||
    nonInteractiveStaffIds()?.includes(user.id) === true);
}

export function staffAudience(roles?:readonly string[]){
  const allowed=roles?STAFF_ROLES.filter(role=>roles.includes(role)):[...STAFF_ROLES];
  const excluded=nonInteractiveStaffIds();
  if(!excluded)return sql`false`;
  return and(isNull(users.agencyId),eq(users.status,"ACTIVE"),eq(users.activationPending,false),
    eq(users.mustChangePassword,false),inArray(users.role,allowed),
    excluded.length?notInArray(users.id,excluded):undefined);
}

export function agencyAudience(agencyId:string,options:{admin?:boolean;welcome?:boolean}={}){
  return and(eq(users.agencyId,agencyId),eq(users.status,"ACTIVE"),
    inArray(users.role,options.admin?["AGENCY_ADMIN"]:[...AGENCY_ROLES]),
    options.welcome?undefined:eq(users.activationPending,false),
    options.welcome?undefined:eq(users.mustChangePassword,false),
    sql`exists(select 1 from ${agencies} where ${agencies.id}=${agencyId} and ${agencies.status}='ACTIVE')`);
}
