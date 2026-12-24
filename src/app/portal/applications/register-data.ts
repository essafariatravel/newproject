import { and, asc, count, eq, inArray, notInArray, or, sql } from "drizzle-orm";
import { hasPermission } from "@/lib/rbac";
import { db } from "@/lib/db";
import { applications, countries, documentRequests, documentTypes, statuses } from "@/db/schema";
import { qualifiedTable } from "@/lib/database-schema";
import { configName } from "@/lib/config-localization";
import { agencyRegisterCompleted, searchApplications, resolvePageSize, buildApplicationConditions, type ApplicationFilters } from "@/lib/queries";
import { checklistProgressForApplications } from "@/lib/applications";
import { formatAmount, formatProcessingDays } from "@/lib/format";
import { localizedStatusName } from "@/lib/ui-i18n";
import { agencyDocumentName } from "@/app/portal/agency-document-name";
import { countryName } from "@/lib/country-names";
import { activeAgencyAttentionCondition } from "@/lib/attention";
import type { AuthUser } from "@/lib/types";
import { caseAction } from "../dashboard-smart";
import { caseLink, queueFilters, detailLink, caseTabLink, processingDuration, durationLabel, caseDateTime, caseResponsibility, caseQueryFilters, type CaseQueue } from "./case-workspace";
import { activityLabel } from "../agency-destination";

type Actor = AuthUser & {agencyId:string};
export type Locale = "fr"|"en"|"ar";
export type Criteria = Record<string,string|undefined>;
// Match the agency scope of the register. Keep an explicitly requested state
// available even if its last application has moved since the link was copied.
export async function registerStatuses(user:Actor,locale:Locale,current?:string) {
  const rows=await db.select({code:statuses.code,name:statuses.name}).from(statuses)
    .where(or(
      and(eq(statuses.active,true),notInArray(statuses.code,["DRAFT","CANCELLED"]),
        inArray(statuses.id, db.select({id:applications.statusId}).from(applications).where(eq(applications.agencyId,user.agencyId)))),
      current && /^[A-Z][A-Z0-9_]{0,63}$/.test(current) ? eq(statuses.code,current) : undefined
    )).orderBy(asc(statuses.sortOrder));
  return rows.map(s=>({value:s.code,label:localizedStatusName(s.code,s.name,locale)}));
}

export async function registerCountries(user:Actor,locale:Locale) {
  const rows=await db.selectDistinct({value:applications.countryId,name:applications.countryName,iso2:countries.iso2})
    .from(applications).leftJoin(countries,eq(countries.id,applications.countryId)).where(eq(applications.agencyId,user.agencyId));
  return Array.from(new Map(rows.map(r=>[r.value,{value:r.value,label:countryName(r,locale)}])).values()).sort((a,b)=>a.label.localeCompare(b.label,locale));
}

export async function openRequests(user:Actor,ids:string[],locale:Locale) {
  const r=documentRequests,d=documentTypes;
  if(!ids.length)return [];
  const requests=await db.select({id:r.id,applicationId:r.applicationId,checklistItemId:r.checklistItemId,type:r.type,reason:r.reason,code:d.code,name:d.name,fr:d.nameFr,ar:d.nameAr,available:d.agencyUploadable,active:d.active})
    .from(r).innerJoin(applications,eq(r.applicationId,applications.id)).innerJoin(d,eq(r.documentTypeId,d.id))
    .innerJoin(statuses,eq(applications.statusId,statuses.id))
    .where(and(eq(applications.agencyId,user.agencyId),eq(r.status,"OPEN"),inArray(r.applicationId,ids),activeAgencyAttentionCondition()))
    .orderBy(asc(r.createdAt),asc(r.id));
  return requests.map(item=>({
    id:item.id,applicationId:item.applicationId,checklistItemId:item.checklistItemId,replace:item.type==="REPLACEMENT",reason:item.reason,
    available:item.active&&item.available&&!item.code.startsWith("DECISION_"),
    label:agencyDocumentName(item.code,item.name,locale,locale==="fr"?item.fr:locale==="ar"?item.ar:null)
  }));
}

export async function registerData(user:Actor,locale:Locale,sp:Criteria) {
  const queue:CaseQueue=sp.documents==="requested"?"attention":sp.queue==="active"?"active":sp.queue==="completed"?"completed":"all";
  const per=resolvePageSize(sp.per);
  let page=Math.min(100000,Math.max(1,Math.floor(Number(sp.page)||1)));
  const status=sp.status&&/^[A-Z][A-Z0-9_]{0,63}$/.test(sp.status)?sp.status:undefined;
  const parsed=caseQueryFilters({...sp,status});
  const filters:ApplicationFilters={...parsed,agencyRegister:true};
  // Destination names shown to agents can differ from the catalogue's base language.
  if(parsed.q){
    const term=parsed.q.toLocaleLowerCase(locale);
    filters.agencyDestinationIds=(await registerCountries(user,locale)).filter(c=>c.label.toLocaleLowerCase(locale).includes(term)).map(c=>c.value);
  }
  const query={...queueFilters(queue),status,from:parsed.dateFrom,to:parsed.dateTo,per:String(per),
    country:parsed.countryId,sort:parsed.caseSort,missing:sp.missing==="1"?"1":undefined,focus:parsed.caseFocus,work:queue==="attention"&&sp.work==="1"?"1":undefined};
  const [result,aggregate]=await Promise.all([
    searchApplications(user,{...filters,...queueFilters(queue),page,pageSize:per}),
    buildApplicationConditions(user,filters).then(conditions=>db.select({all:count(),
      active:sql<number>`count(*) filter(where not ${agencyRegisterCompleted})::int`,
      attention:sql<number>`count(*) filter(where ${activeAgencyAttentionCondition()})::int`,
      completed:sql<number>`count(*) filter(where ${agencyRegisterCompleted})::int`
    }).from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id)).where(and(...conditions)))
  ]);
  if(page>result.pageCount){const last=await searchApplications(user,{...filters,...queueFilters(queue),page:result.pageCount,pageSize:per});Object.assign(result,last);page=last.page}
  const counts={all:0,active:0,attention:0,completed:0,...aggregate[0],[queue]:result.total};
  const ids=result.rows.map(r=>r.app.id);
  const [checklists,pending,requests]=await Promise.all([
    checklistProgressForApplications(ids,true),
    ids.length?db.select({id:applications.id,pending:sql<boolean>`exists(select 1 from ${sql.raw(qualifiedTable("application_cancellation_requests"))} r where r.application_id=${applications.id} and r.status='PENDING')`}).from(applications)
      .where(and(eq(applications.agencyId,user.agencyId),inArray(applications.id,ids))).catch(()=>[]):[],
    openRequests(user,ids,locale)
  ]);
  const now=new Date(),context=caseLink({...query,page:String(page)});
  const rows=result.rows.map(r=>{
    const id=r.app.id,href=detailLink(id,context);
    const needs=requests.filter(item=>item.applicationId===id);
    const requested=needs.length>0,cancellation=pending.some(p=>p.id===id&&p.pending);
    const action=caseAction(r.statusCode,requested,cancellation&&!r.isTerminal);
    const country=countryName({name:r.app.countryName,iso2:r.countryIso2},locale);
    const visa=configName({name:r.app.visaTypeName,nameFr:r.visaNameFr,nameAr:r.visaNameAr},locale);
    const duration=processingDuration(r.app.submittedAt,r.app.decisionAt,r.app.completedAt,r.isTerminal||["APPROVED","REJECTED","REFUSED","COMPLETED","CANCELLED"].includes(r.statusCode));
    const p=checklists.get(id);
    const status=localizedStatusName(r.statusCode,r.statusName,locale);
    return {id,href,needs,countryId:r.app.countryId,traveller:r.applicantSummary??"—",reference:r.app.reference,country,iso:r.countryIso2??"",visa,
      destination:country+" · "+visa,status,statusCode:r.statusCode,responsibility:caseResponsibility(r.statusCode,r.isTerminal,requested,cancellation),
      activity:activityLabel(r.caseActivity??r.app.updatedAt,locale,now),updated:caseDateTime(r.caseActivity??r.app.updatedAt,locale),
      estimate:formatProcessingDays(r.app.processingMinDays,r.app.processingMaxDays,locale),elapsed:duration?durationLabel(duration.minutes,locale):null,
      fee:formatAmount(r.app.effectivePrice??r.app.fee,"DZD",locale),progress:p?`${p.requiredComplete}/${p.requiredTotal}`:null,
      action,actionHref:requested?caseTabLink(id,context,"documents","request-"+needs[0]!.id):action==="cancellation"||action==="cancelled"?href+"#cancellation":href,
      showFiles:hasPermission(user,"documents.view.all"),
      showLedger:hasPermission(user,"wallet.view.own")&&hasPermission(user,"transactions.view.own"),
      canCancel:Boolean(r.app.submittedAt&&!r.isTerminal&&pending.some(p=>p.id===id&&!p.pending)&&!["DRAFT","APPROVED","REJECTED","REFUSED","COMPLETED","CANCELLED"].includes(r.statusCode)),
      actionText:null,official:["APPROVED","REJECTED"].includes(r.statusCode)};
  });
  return {rows,counts,page,pageCount:result.pageCount,per,context,queue,query};
}
export type RegisterData=Awaited<ReturnType<typeof registerData>>;
export type RecordRow=RegisterData["rows"][number];
export type RequestRow=RecordRow["needs"][number];
