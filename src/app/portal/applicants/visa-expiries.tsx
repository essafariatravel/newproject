import "server-only";
import Link from "next/link";
import {pool} from "@/lib/db";
import {qualifiedTable as qt} from "@/lib/database-schema";
import {officialDocumentIntegritySql} from "@/lib/decision-integrity";
import {scope,type Actor} from "@/lib/traveller-hub";
import {vaultEnabled} from "@/lib/traveller-hub-policy";
import {algeriaToday} from "@/lib/travel-deadline";
import {hasPermission} from "@/lib/rbac";
import {formatDate} from "@/lib/format";
import {hubCopy} from "@/lib/traveller-hub-copy";

type Due={profile_id:string;name:string;country:string;reference:string;expiry:string;document_id:string};
// Read only, with the same document, status, tenant and single-traveller checks as renewal notifications.
export async function VisaExpiries({user,locale,page}:{user:Actor;locale:"fr"|"en"|"ar";page:number}){
 const agency=scope(user);
 if(!vaultEnabled()||!hasPermission(user,"documents.view.all"))return null;
 const t=hubCopy[locale],size=20;
 const result=await pool.query<Due>(`select v.profile_id,p.full_name as name,a.country_name as country,a.reference,v.valid_until::text as expiry,v.document_id
 from ${qt("traveller_visa_dates")} v
 join ${qt("traveller_profiles")} p on p.id=v.profile_id and p.agency_id=v.agency_id and p.archived_at is null
 join ${qt("documents")} d on d.id=v.document_id
 join ${qt("document_blobs")} b on b.key=d.storage_key
 join ${qt("document_types")} dt on dt.id=d.document_type_id and dt.code='DECISION_VISA_APPROVAL'
 join ${qt("applications")} a on a.id=d.application_id and a.agency_id=v.agency_id
 join ${qt("statuses")} s on s.id=a.status_id and s.code='APPROVED'
 where v.agency_id=$1::uuid and v.valid_until between $2::date and $2::date+30 and a.decision_at is not null
 and (select count(*) from ${qt("applicants")} t where t.application_id=a.id)=1
 and exists(select 1 from ${qt("applicants")} t join ${qt("traveller_profile_links")} l on l.applicant_id=t.id and l.agency_id=v.agency_id and l.profile_id=v.profile_id where t.application_id=a.id)
 and ${officialDocumentIntegritySql("d","b")}
 order by v.valid_until,v.document_id limit $3 offset $4`,[agency,algeriaToday(),size+1,(page-1)*size]).catch(()=>null);
 const href=(n:number)=>"/portal/applicants?filter=visas&page="+n;
 if(!result)return <p role="alert">{t.unavailable} <Link href={href(page)}>{t.searchAction}</Link></p>;
 return <div className="p36-expiries">
 {result.rows.length?result.rows.slice(0,size).map(r=><Link key={r.document_id} className="th-history" prefetch={false} href={"/portal/applicants/"+r.profile_id+"#traveller-visas"}>
   <span><strong><bdi>{r.name}</bdi></strong><small><bdi>{r.country} · {r.reference}</bdi></small></span>
   <strong><bdi>{formatDate(r.expiry,locale)}</bdi> {locale==="ar"?"←":"→"}</strong>
 </Link>):<p className="th-note">{{fr:"Aucun visa avec une échéance enregistrée dans les 30 prochains jours.",en:"No recorded visa expires in the next 30 days.",ar:"لا توجد تأشيرات مسجلة تنتهي خلال الثلاثين يومًا القادمة."}[locale]}</p>}
 {(page>1||result.rows.length>size)&&<nav className="th-pages">
   {page>1&&<Link href={href(page-1)}>{t.previous}</Link>}
   {result.rows.length>size&&<Link href={href(page+1)}>{t.next}</Link>}
 </nav>}
 </div>
}
