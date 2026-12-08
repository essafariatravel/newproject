import {pool} from "@/lib/db";
import {qualifiedTable as qt} from "@/lib/database-schema";
import {hasPermission} from "@/lib/rbac";
import type {AuthUser} from "@/lib/types";
import type {LearningSignal} from "@/app/portal/academy/experience-model";
/** Counts only. No traveller names, files, request reasons, or case identifiers leave the database. */
export async function academyOperationalSignals(u:AuthUser):Promise<LearningSignal|null>{
 if(!u.agencyId||!["AGENCY_ADMIN","AGENCY_USER"].includes(u.role)||u.userStatus!=="ACTIVE"||u.agencyStatus!=="ACTIVE"||u.mustChangePassword||u.mfaPending||!hasPermission(u,"documents.view.all"))return null;
 try{const {rows}=await pool.query<{replacements:number;open_corrections:number;submitted:number}>(`select count(*) filter(where d.type='REPLACEMENT' and d.status in ('OPEN','FULFILLED') and d.created_at>=now()-interval '30 days')::int replacements,count(*) filter(where d.status='OPEN' and not s.is_terminal)::int open_corrections,(select count(*)::int from ${qt("applications")} own where own.agency_id=$1 and own.submitted_at is not null) submitted from ${qt("applications")} a join ${qt("document_requests")} d on d.application_id=a.id join ${qt("statuses")} s on s.id=a.status_id where a.agency_id=$1 and a.submitted_at is not null and (d.created_at>=now()-interval '30 days' or d.status='OPEN')`,[u.agencyId]);const v=rows[0];return v?{replacements:v.replacements,openCorrections:v.open_corrections,submitted:v.submitted}:null}catch{return null}
}
