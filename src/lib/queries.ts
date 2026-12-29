import { caseDateBoundary } from "@/app/portal/applications/case-workspace";
import type { ReportFilters } from "@/lib/report-filters";
import { agencyAttentionCondition, activeAgencyAttentionCondition } from "@/lib/attention";
import { usableCurrentCaseDocument } from "./case-document-read-model";
import { qualifiedTable } from "./database-schema";

/**
 * §pagination standard: every paginated list offers 20 / 50 / 100 rows per page.
 * Unknown or hostile values fall back to the default instead of being trusted,
 * and the page-size parameter can only ever choose between these three.
 */
export const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;

export function resolvePageSize(value: unknown): number {
  const parsed = Number(typeof value === "number" || typeof value === "string" ? value : Array.isArray(value) ? value[0] : NaN);
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(parsed) ? parsed : DEFAULT_PAGE_SIZE;
}
/**
 * Read-model queries with server-side filtering and pagination.
 * Every query takes the authenticated user and enforces tenant scope.
 */
import { and, asc, count, desc, eq, getTableColumns, gte, ilike, inArray, isNotNull, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  agencies,
  agencyRegistrations,
  applicants,
  applications,
  auditLogs,
  communications,
  countries,
  currencies,
  documentTypes,
  documents,
  notifications,
  priorities,
  statuses,
  siteSettings,
  users,
  visaCategories,
  visaTypes,
  walletTransactions,
} from "@/db/schema";
import { hasPermission } from "@/lib/rbac";
import { STAFF_ROLES, type AuthUser } from "@/lib/types";
import { resolveStaffProfile, STAFF_PROFILE_PREFIX } from '@/lib/staff-profile';

export const PAGE_SIZE = 20;

export interface ApplicationFilters {
  q?: string;
  /** Opt-in agency case workspace ordering. */
  caseSort?: "recent" | "submitted" | "oldest" | "priority" | "name" | "reverseName" | "earliest";
  agencyRegister?: boolean;
  agencyDestinationIds?: string[];
  caseMissing?: boolean;
  caseFocus?: "unread"|"cancellation"|"stale"|"decision";
  caseEventFrom?: Date;
  caseEventTo?: Date;
  agencyId?: string;
  countryId?: string;
  visaTypeId?: string;
  statusCode?: string;
  queue?: "active" | "completed";
  priorityCode?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  /** §25/§27 — ownership: "me" | "unassigned" | a staff user id. */
  assignedTo?: string;
  /** §27 — document workflow: open staff request, or a required doc still missing. */
  documents?: "requested" | "missing";
  /** §27/§31 — dossiers waiting at least N whole days in the current status. */
  agingDays?: number;
  /** §pagination standard — 20 / 50 / 100 rows per page. */
  pageSize?: number;
}

// Agency-visible case activity, shared by listing, sorting and stale filters.
const agencyCaseActivity = sql`greatest(${applications.updatedAt},
 (select max(greatest(r.created_at,r.fulfilled_at)) from ${sql.raw(qualifiedTable("document_requests"))} r where r.application_id=applications.id),
 (select max(c.created_at) from ${sql.raw(qualifiedTable("communications"))} c where c.application_id=applications.id and c.visibility='AGENCY'))`;
const agencyCaseActivityText=sql<string>`${agencyCaseActivity}::text`;
const applicationSelection = {
  visaNameFr: sql<string | null>`(select v.name_fr from ${sql.raw(qualifiedTable("visa_types"))} v where v.id = applications.visa_type_id and v.name = applications.visa_type_name)`,
  visaNameAr: sql<string | null>`(select v.name_ar from ${sql.raw(qualifiedTable("visa_types"))} v where v.id = applications.visa_type_id and v.name = applications.visa_type_name)`,
  app: applications,
  statusCode: statuses.code,
  statusName: statuses.name,
  isTerminal: statuses.isTerminal,
  priorityName: priorities.name,
  priorityWeight: priorities.weight,
  agencyName: sql<string>`(select coalesce(a.trading_name, a.legal_name) from ${sql.raw(qualifiedTable("agencies"))} a where a.id = applications.agency_id)`,
  // One application = one applicant (Phase 2-Final). Prefer the new
  // full_name column; legacy rows fall back to first/last composition.
  applicantSummary: sql<string>`(
    select coalesce(nullif(p.full_name, ''), nullif(concat_ws(' ', nullif(p.first_name, ''), nullif(p.last_name, '')), ''), '—')
      from ${sql.raw(qualifiedTable("applicants"))} p where p.application_id = applications.id limit 1
  )`,
  applicantCount: sql<number>`(select count(*)::int from ${sql.raw(qualifiedTable("applicants"))} p where p.application_id = applications.id)`,
  documentCount: sql<number>`(select count(*)::int from ${sql.raw(qualifiedTable("documents"))} d where d.application_id = applications.id)`,
  /** ISO-3166 code of the destination — localizes the name shown to the user (§53). */
  countryIso2: sql<string | null>`(select c.iso2 from ${sql.raw(qualifiedTable("countries"))} c where c.id = applications.country_id)`,
  /** §21/§31 — when this dossier entered its CURRENT status (real history). */
  statusSince: sql<string>`coalesce(
    (select max(h.created_at) from ${sql.raw(qualifiedTable("application_status_history"))} h
      where h.application_id = applications.id and h.to_status_id = applications.status_id),
    applications.created_at
  )`,
  /** §25 — the case officer currently owning the dossier (null = unassigned). */
  ownerName: sql<string | null>`(select u.name from ${sql.raw(qualifiedTable("users"))} u where u.id = applications.assigned_to)`,
  agencyNextAction: sql<string>`case when ${statuses.isTerminal} then 'View final dossier'
    when exists(select 1 from ${sql.raw(qualifiedTable("document_requests"))} r where r.application_id=${applications.id} and r.status='OPEN') then 'Upload requested documents'
    else 'Await ESSAFARIA review' end`,
  staffNextAction: sql<string>`case when ${statuses.isTerminal} then 'View final dossier'
    when exists(select 1 from ${sql.raw(qualifiedTable("document_requests"))} r where r.application_id=${applications.id} and r.status='OPEN') then 'Await requested documents'
    when ${statuses.code}='SUBMITTED' then 'Review submitted documents'
    when ${statuses.code}='IN_PROCESS' or ${statuses.code}='EMBASSY_SENT' then 'Process application'
    else 'Review dossier' end`,
};

/**
 * ONE definition of "what the user is currently looking at".
 * The list page, the saved views, the export routes and the CSV/XLSX writers all
 * call this, so an export can never drift from the filtered list on screen — and
 * the tenant scope is applied here, on the server, for every entry point.
 */
// The agency dashboard treats an official decision as the end of processing,
// even while Staff still has an administrative closure step.
export const agencyRegisterCompleted=sql<boolean>`(${statuses.isTerminal} or ${statuses.code} in ('APPROVED','COMPLETED','CANCELLED','REJECTED','REFUSED'))`;

export async function buildApplicationConditions(user: AuthUser, filters: ApplicationFilters) {
  const conditions = [];

  if (user.agencyId) {
    conditions.push(eq(applications.agencyId, user.agencyId));
  } else if (filters.agencyId) {
    conditions.push(eq(applications.agencyId, filters.agencyId));
  }
  if (filters.countryId) conditions.push(eq(applications.countryId, filters.countryId));
  if (filters.visaTypeId) conditions.push(eq(applications.visaTypeId, filters.visaTypeId));
  if (filters.statusCode) {
    conditions.push(eq(statuses.code, filters.statusCode));
  } else if (user.agencyId) {
    // Bug 14 (Phase 2.3): the agency list defaults to ACTIVE workflow items.
    // Legacy DRAFT/CANCELLED rows stay in the DB untouched and remain
    // reachable only via an explicit status filter.
    conditions.push(notInArray(statuses.code, ["DRAFT", "CANCELLED"]));
  }
  if (filters.priorityCode) {
    const p = await db.select().from(priorities).where(eq(priorities.code, filters.priorityCode)).limit(1);
    if (p[0]) conditions.push(eq(applications.priorityId, p[0].id));
  }
  if(user.agencyId&&filters.agencyRegister&&filters.queue){
    conditions.push(filters.queue==="completed"?agencyRegisterCompleted:sql`not ${agencyRegisterCompleted}`);
  } else if (filters.queue === "completed") conditions.push(user.agencyId && !filters.caseSort ? inArray(statuses.code,["APPROVED","COMPLETED"]) : eq(statuses.isTerminal,true));
  else if (filters.queue) conditions.push(eq(statuses.isTerminal,false));
  if(user.agencyId&&filters.caseSort){
    const from=filters.dateFrom?caseDateBoundary(filters.dateFrom):undefined,to=filters.dateTo?caseDateBoundary(filters.dateTo,true):undefined;
    if(filters.agencyRegister){
      if(from)conditions.push(sql`${agencyCaseActivity} >= ${from}`);
      if(to)conditions.push(sql`${agencyCaseActivity} < ${to}`);
    }else{
      if(from)conditions.push(gte(applications.createdAt,from));if(to)conditions.push(lt(applications.createdAt,to));
    }
    if(filters.caseFocus==="unread")conditions.push(sql`exists(select 1 from ${sql.raw(qualifiedTable("notifications"))} n where n.application_id=applications.id and n.user_id=${user.id} and n.agency_id=${user.agencyId} and n.type='MESSAGE_POSTED' and n.read_at is null)`);
    if(filters.caseFocus==="cancellation")conditions.push(sql`exists(select 1 from ${sql.raw(qualifiedTable("application_cancellation_requests"))} c where c.application_id=applications.id and c.status='PENDING')`);
    if(filters.caseFocus==="stale")conditions.push(eq(statuses.isTerminal,false),sql`${agencyCaseActivity} <= now() - interval '7 days'`);
    if(filters.caseFocus==="decision")conditions.push(inArray(statuses.code,["APPROVED","REJECTED"]));
  }else{
    if (filters.dateFrom) conditions.push(gte(applications.createdAt, new Date(filters.dateFrom)));
    if (filters.dateTo) conditions.push(lte(applications.createdAt, new Date(`${filters.dateTo}T23:59:59`)));
  }
  if(user.agencyId && filters.caseSort && (filters.caseEventFrom||filters.caseEventTo)){
    const event=filters.statusCode==="APPROVED"||filters.statusCode==="REJECTED"?applications.decisionAt:filters.statusCode==="SUBMITTED"?applications.submittedAt:applications.createdAt;
    if(filters.caseEventFrom)conditions.push(gte(event,filters.caseEventFrom));
    if(filters.caseEventTo)conditions.push(lt(event,filters.caseEventTo));
  }
  // §25/§27 — ownership scope.
  if (filters.assignedTo === "me") {
    conditions.push(eq(applications.assignedTo, user.id));
  } else if (filters.assignedTo === "unassigned") {
    conditions.push(isNull(applications.assignedTo));
  } else if (filters.assignedTo && UUID_RE.test(filters.assignedTo)) {
    conditions.push(eq(applications.assignedTo, filters.assignedTo));
  }
  // §27 — an OPEN staff document request is waiting on the agency.
  if (filters.documents === "requested") {
    conditions.push(
      user.agencyId ? activeAgencyAttentionCondition() : agencyAttentionCondition(),
    );
  }
  // §27 — a required, still-active checklist item without a usable upload.
  if (user.agencyId && filters.caseMissing) {
    conditions.push(or(agencyAttentionCondition(),sql`exists(select 1 from ${sql.raw(qualifiedTable("checklist_items"))} ci where ci.application_id=applications.id and ci.required and ci.active and not (${usableCurrentCaseDocument(sql`ci.id`,sql`ci.application_id`,sql`ci.document_type_id`)}))`)!);
  } else if (filters.documents === "missing") {
    conditions.push(
      sql`exists (select 1 from ${sql.raw(qualifiedTable("checklist_items"))} ci
            where ci.application_id = applications.id and ci.required and ci.active
              and not exists (select 1 from ${sql.raw(qualifiedTable("documents"))} d
                    where d.checklist_item_id = ci.id and d.status <> 'REJECTED'))`,
    );
  }
  // §27/§31 — only OPEN dossiers can age; terminal decisions are final.
  if (filters.agingDays && filters.agingDays > 0) {
    conditions.push(eq(statuses.isTerminal, false));
    conditions.push(
      sql`coalesce(
            (select max(h.created_at) from ${sql.raw(qualifiedTable("application_status_history"))} h
              where h.application_id = applications.id and h.to_status_id = applications.status_id),
            applications.created_at
          ) <= now() - (${filters.agingDays} || ' days')::interval`,
    );
  }
  if (filters.q) {
    const term = `%${filters.q.trim()}%`;
    conditions.push(
      or(
        ilike(applications.reference, term),
        ilike(applications.visaTypeName, term),
        ilike(applications.countryName, term),
        user.agencyId && filters.agencyDestinationIds?.length ? inArray(applications.countryId,filters.agencyDestinationIds) : undefined,
        sql`exists (select 1 from ${sql.raw(qualifiedTable("applicants"))} p where p.application_id = applications.id
              and (coalesce(nullif(p.full_name, ''), p.first_name || ' ' || p.last_name) ilike ${term}
                or p.passport_number ilike ${term}))`,
      )!,
    );
  }

  return conditions;
}

/** Lightweight, tenant-scoped autocomplete: no count or full dossier payload. */
/** Count only; the same authenticated conditions as the agency case list. */
export async function countAgencyCases(user:AuthUser,filters:ApplicationFilters){
 if(!user.agencyId)return 0;
 const conditions=await buildApplicationConditions(user,filters);
 const rows=await db.select({total:count()}).from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id)).where(and(...conditions));
 return Number(rows[0]?.total??0);
}
/** Focus queue: oldest pending document request case first; never loads another tenant. */
export async function agencyFocusQueue(user:AuthUser,current?:{id:string;createdAt:Date}){
 if(!user.agencyId)return {total:0,nextId:null as string|null};
 const conditions=await buildApplicationConditions(user,{documents:"requested",caseSort:"oldest"});
 conditions.push(eq(statuses.isTerminal,false));
 const [totals,next]=await Promise.all([
 db.select({total:count()}).from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id)).where(and(...conditions)),
 db.select({id:applications.id}).from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id)).where(and(...conditions,...(current?[sql`(${applications.createdAt},${applications.id})>(${current.createdAt.toISOString()}::timestamptz,${current.id}::uuid)`]:[]))).orderBy(asc(applications.createdAt),asc(applications.id)).limit(1)]);
 return {total:Number(totals[0]?.total??0),nextId:next[0]?.id??null};
}
export async function searchCaseSuggestions(user: AuthUser, filters: ApplicationFilters) {
  if(!user.agencyId)return [];
  const conditions=await buildApplicationConditions(user,filters);
  return db.select({id:applications.id,reference:applications.reference,applicantSummary:applicationSelection.applicantSummary,statusCode:statuses.code,statusName:statuses.name})
    .from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id))
    .where(and(...conditions)).orderBy(desc(agencyCaseActivity),desc(applications.id)).limit(5);
}
export async function searchApplications(user: AuthUser, filters: ApplicationFilters, conversation?: "existing"|"new") {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = resolvePageSize(filters.pageSize ?? DEFAULT_PAGE_SIZE);
  const conditions = await buildApplicationConditions(user, filters);
  // Only the agency message picker opts into this filter. Apply it before count and pagination.
  if (user.agencyId && (conversation === "existing" || conversation === "new")) {
    const visibleConversation = sql`exists (select 1 from ${sql.raw(qualifiedTable("communications"))} m where m.application_id=${applications.id} and m.visibility='AGENCY')`;
    conditions.push(conversation === "existing" ? visibleConversation : sql`not (${visibleConversation})`);
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const tie = user.agencyId && filters.agencyRegister ? asc(applications.reference) : desc(applications.id);
  const order = user.agencyId && filters.caseSort === "name" ? [asc(applicationSelection.applicantSummary),tie]
    : user.agencyId && filters.caseSort === "reverseName" ? [desc(applicationSelection.applicantSummary),tie]
    : user.agencyId && filters.caseSort === "earliest" ? [asc(agencyCaseActivity),tie]
    : user.agencyId && filters.caseSort === "recent" ? [desc(agencyCaseActivity),tie]
    : user.agencyId && filters.caseSort === "submitted" ? [desc(sql`coalesce(${applications.submittedAt},${applications.createdAt})`),tie]
    : user.agencyId && filters.caseSort === "oldest" ? [asc(applications.createdAt),filters.agencyRegister?tie:asc(applications.id)]
     : user.agencyId && filters.caseSort === "priority" ? [desc(sql`case when ${activeAgencyAttentionCondition()} then 1 else 0 end`),desc(agencyCaseActivity),tie]
    : [desc(applications.createdAt),desc(applications.id)];
  // Bound the page before evaluating dossier details. A wide OFFSET query
  // otherwise runs correlated detail reads for every discarded row.
  const pageIds = db
    .select({ id: applications.id })
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .innerJoin(priorities, eq(applications.priorityId, priorities.id))
    .where(where)
    .orderBy(...order)
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [rows,totalRows] = await Promise.all([
    db.select({...applicationSelection,caseActivity:user.agencyId&&filters.caseSort?agencyCaseActivityText:sql<string | null>`null`}).from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id)).innerJoin(priorities,eq(applications.priorityId,priorities.id)).where(inArray(applications.id,pageIds)).orderBy(...order),
    db.select({total:count()}).from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id)).where(where)
  ]);
  const total = Number(totalRows[0]?.total ?? 0);

  return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

/**
 * §"Exports scoped by RBAC + tenant + the ACTIVE filter".
 * Same conditions as the list, no pagination, hard cap so a runaway filter can
 * never stream the whole platform into memory. Agency actors are scoped to their
 * own rows by `buildApplicationConditions`; the route additionally requires the
 * staff export permission.
 */
export const EXPORT_ROW_LIMIT = 5000;

export async function exportApplications(user: AuthUser, filters: ApplicationFilters) {
  const conditions = await buildApplicationConditions(user, filters);
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select(applicationSelection)
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .innerJoin(priorities, eq(applications.priorityId, priorities.id))
    .where(where)
    .orderBy(desc(applications.createdAt),desc(applications.id))
    .limit(EXPORT_ROW_LIMIT + 1);

  const truncated = rows.length > EXPORT_ROW_LIMIT;
  return { rows: rows.slice(0, EXPORT_ROW_LIMIT), truncated };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** §18/§42 — embassy-stage applicability declared by the visa programme. */
export type EmbassyApplicability = "NOT_APPLICABLE" | "OPTIONAL" | "APPLICABLE";

export const EMBASSY_APPLICABILITY_VALUES: readonly EmbassyApplicability[] = [
  "NOT_APPLICABLE",
  "OPTIONAL",
  "APPLICABLE",
];

/**
 * Reads the embassy applicability of a visa programme. Unknown/missing rows
 * fail safe to OPTIONAL — the stage stays available exactly as before.
 */
export async function getEmbassyApplicability(visaTypeId: string | null | undefined,snapshot?:Record<string,unknown>|null): Promise<EmbassyApplicability> {
  const captured=snapshot?.embassyApplicability;
  if(typeof captured==="string"&&EMBASSY_APPLICABILITY_VALUES.includes(captured as EmbassyApplicability))return captured as EmbassyApplicability;
  if (!visaTypeId) return "OPTIONAL";
  const rows = await db
    .select({ value: visaTypes.embassyApplicability })
    .from(visaTypes)
    .where(eq(visaTypes.id, visaTypeId))
    .limit(1);
  const value = rows[0]?.value as EmbassyApplicability | undefined;
  return value && EMBASSY_APPLICABILITY_VALUES.includes(value) ? value : "OPTIONAL";
}

export async function getApplicationDetail(applicationId: string, user: AuthUser) {
  if (!UUID_RE.test(applicationId)) return null;
  if (user.agencyId) {
    const rows = await db
      .select({...applicationSelection,caseActivity:agencyCaseActivityText})
      .from(applications)
      .innerJoin(statuses, eq(applications.statusId, statuses.id))
      .innerJoin(priorities, eq(applications.priorityId, priorities.id))
      .where(and(eq(applications.id, applicationId), eq(applications.agencyId, user.agencyId)))
      .limit(1);
    return rows[0] ?? null;
  }
  const rows = await db
    .select({...applicationSelection,caseActivity:sql<string | null>`null`})
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .innerJoin(priorities, eq(applications.priorityId, priorities.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  return rows[0] ?? null;
}

/* ------------------------------ dashboards ------------------------------ */

export async function adminDashboard() {
  const statusCounts = await db
    .select({ code: statuses.code, name: statuses.name, total: count() })
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .groupBy(statuses.code, statuses.name, statuses.sortOrder)
    .orderBy(asc(statuses.sortOrder));

  const [totals] = await db
    .select({
      total: count(),
      pending: sql<number>`count(*) filter (where ${statuses.code} in ('SUBMITTED','DOCUMENTS_REQUESTED','DOCUMENTS_CHECKING'))::int`,
      processing: sql<number>`count(*) filter (where ${statuses.code} in ('IN_PROCESS','EMBASSY_SENT'))::int`,
      completed: sql<number>`count(*) filter (where ${statuses.code} in ('APPROVED','COMPLETED'))::int`,
      refused: sql<number>`count(*) filter (where ${statuses.code} in ('REJECTED','REFUSED'))::int`,
      missingDocs: sql<number>`count(*) filter (where ${agencyAttentionCondition()})::int`,
      last30: sql<number>`count(*) filter (where ${applications.createdAt} > now() - interval '30 days')::int`,
      // Work queue metrics
      newApps: sql<number>`count(*) filter (where ${statuses.code} = 'SUBMITTED')::int`,
      docsChecking: sql<number>`count(*) filter (where ${statuses.code} = 'DOCUMENTS_CHECKING')::int`,
      docsRequested: sql<number>`count(*) filter (where ${agencyAttentionCondition()})::int`,
      inProcess: sql<number>`count(*) filter (where ${statuses.code} = 'IN_PROCESS')::int`,
      embassySent: sql<number>`count(*) filter (where ${statuses.code} = 'EMBASSY_SENT')::int`,
      unassigned: sql<number>`count(*) filter (where ${applications.assignedTo} is null and ${statuses.isTerminal} = false)::int`,
      urgent: sql<number>`count(*) filter (where ${priorities.code} = 'URGENT' and ${statuses.isTerminal} = false)::int`,
      aging: sql<number>`count(*) filter (where ${applications.createdAt} < now() - interval '3 days' and ${statuses.code} not in ('APPROVED','REJECTED','COMPLETED','CANCELLED','REFUSED'))::int`,
    })
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .innerJoin(priorities, eq(applications.priorityId, priorities.id));

  const [agencyAgg] = await db
    .select({
      total: count(),
      active: sql<number>`count(*) filter (where ${agencies.status} = 'ACTIVE')::int`,
      walletTotal: sql<string>`coalesce(sum(${agencies.balance}), 0)::text`,
    })
    .from(agencies);

  const [walletAgg] = await db
    .select({
      credits: sql<string>`coalesce(sum(${walletTransactions.amount}) filter (where ${walletTransactions.type} = 'CREDIT'), 0)::text`,
      charges: sql<string>`coalesce(sum(${walletTransactions.amount}) filter (where ${walletTransactions.type} = 'APPLICATION_CHARGE'), 0)::text`,
    })
    .from(walletTransactions);

  const recentApplications = await db
    .select(applicationSelection)
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .innerJoin(priorities, eq(applications.priorityId, priorities.id))
    .orderBy(desc(applications.createdAt))
    .limit(8);

  const workQueue = await db
    .select(applicationSelection)
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .innerJoin(priorities, eq(applications.priorityId, priorities.id))
    .where(inArray(statuses.code, ["SUBMITTED", "DOCUMENTS_CHECKING", "DOCUMENTS_REQUESTED", "IN_PROCESS", "EMBASSY_SENT"]))
    .orderBy(desc(priorities.weight), asc(applications.createdAt))
    .limit(8);

  const recentAudit = await db
    .select()
    .from(auditLogs)
    .where(staffAuditScope())
    .orderBy(desc(auditLogs.createdAt))
    .limit(8);

  const reviewQueue = await db
    .select({ total: count() })
    .from(documents)
    .innerJoin(applications,eq(documents.applicationId,applications.id))
    .innerJoin(statuses,eq(applications.statusId,statuses.id))
    .where(currentReviewFilter());

  const [pendingRegs] = await db
    .select({
      pending: sql<number>`count(*) filter (where ${agencyRegistrations.status} = 'PENDING')::int`,
      inReview: sql<number>`count(*) filter (where ${agencyRegistrations.status} in ('UNDER_REVIEW','MORE_INFORMATION_REQUIRED'))::int`,
    })
    .from(agencyRegistrations);

  return {
    statusCounts,
    totals: totals!,
    agencyAgg: agencyAgg!,
    walletAgg: walletAgg!,
    recentApplications,
    workQueue,
    recentAudit,
    documentsInReview: Number(reviewQueue[0]?.total ?? 0),
    pendingRegistrations: Number(pendingRegs?.pending ?? 0),
    registrationsInReview: Number(pendingRegs?.inReview ?? 0),
  };
}

export async function agencyDashboard(agencyId: string, userId: string) {
  const [totals] = await db
    .select({
      total: count(),
      active: sql<number>`count(*) filter (where ${statuses.code} not in ('APPROVED','COMPLETED','CANCELLED','REJECTED','REFUSED') and ${statuses.code} <> 'DRAFT')::int`,
      completed: sql<number>`count(*) filter (where ${statuses.code} in ('APPROVED','COMPLETED'))::int`,
      refused: sql<number>`count(*) filter (where ${statuses.code} in ('REJECTED','REFUSED'))::int`,
      actionRequired: sql<number>`count(*) filter (where ${activeAgencyAttentionCondition()})::int`,
      drafts: sql<number>`count(*) filter (where ${statuses.code} = 'DRAFT')::int`,
    })
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .where(eq(applications.agencyId, agencyId));

  const [wallet] = await db
    .select({ balance: agencies.balance, currency: agencies.currency })
    .from(agencies)
    .where(eq(agencies.id, agencyId));

  const needsAttention = await db.select({...applicationSelection,requestId:sql<string | null>`(select r.id::text from ${sql.raw(qualifiedTable("document_requests"))} r where r.application_id=applications.id and r.status='OPEN' order by r.created_at,r.id limit 1)`,requestDocument:sql<{name:string;nameFr:string|null;nameAr:string|null;code:string}|null>`(select json_build_object('name',dt.name,'nameFr',dt.name_fr,'nameAr',dt.name_ar,'code',dt.code) from ${sql.raw(qualifiedTable("document_requests"))} r join ${sql.raw(qualifiedTable("document_types"))} dt on dt.id=r.document_type_id where r.application_id=applications.id and r.status='OPEN' order by r.created_at,r.id limit 1)`}).from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .innerJoin(priorities, eq(applications.priorityId, priorities.id))
    .where(and(eq(applications.agencyId, agencyId), activeAgencyAttentionCondition()))
    .orderBy(asc(agencyCaseActivity),asc(applications.id)).limit(5);

  const recentTx = await db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.agencyId, agencyId))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(5);

  const recentApplications = await db
    .select({...applicationSelection,caseActivity:agencyCaseActivityText})
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .innerJoin(priorities, eq(applications.priorityId, priorities.id))
    .where(eq(applications.agencyId, agencyId))
    .orderBy(desc(agencyCaseActivity),desc(applications.id))
    .limit(6);

  // Correction 1 (Phase 2-Final): ONE authoritative unread-count source —
  // unread notifications addressed to THIS USER (the same query that drives
  // the sidebar badge). The old agency-wide aggregate diverged from the
  // per-user mark-all-read action and could show stale counters.
  const unread = await unreadNotificationCount(userId);

  const [recentDecisions,drafts,unreadMessages] = await Promise.all([
    db.select(applicationSelection).from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id)).innerJoin(priorities,eq(applications.priorityId,priorities.id)).where(and(eq(applications.agencyId,agencyId),inArray(statuses.code,["APPROVED","REJECTED","REFUSED"]),isNotNull(applications.decisionAt))).orderBy(desc(applications.decisionAt),desc(applications.id)).limit(2),
    db.select(applicationSelection).from(applications).innerJoin(statuses,eq(applications.statusId,statuses.id)).innerJoin(priorities,eq(applications.priorityId,priorities.id)).where(and(eq(applications.agencyId,agencyId),eq(statuses.code,"DRAFT"))).orderBy(desc(applications.updatedAt)).limit(1),
    db.select({total:count()}).from(notifications).where(and(eq(notifications.userId,userId),eq(notifications.type,"MESSAGE_POSTED"),isNull(notifications.readAt),visibleNotificationForRecipient(userId)))
  ]);
  return {
    recentDecisions,drafts,unreadMessages:Number(unreadMessages[0]?.total??0),
    totals: totals!,
    wallet: wallet!,
    recentTx,
    recentApplications,
    unreadNotifications: unread,
    needsAttention,
  };
}

/* -------------------------------- reports ------------------------------- */

export async function reportData(filters: ReportFilters = {}) {
  const dimensions = and(
    filters.countryId ? eq(applications.countryId, filters.countryId) : undefined,
    filters.visaTypeId ? eq(applications.visaTypeId, filters.visaTypeId) : undefined,
    filters.statusId ? eq(applications.statusId, filters.statusId) : undefined,
    filters.priorityId ? eq(applications.priorityId, filters.priorityId) : undefined,
    filters.officerId ? eq(applications.assignedTo, filters.officerId) : undefined,
  );
  // Grouped application activity means real submissions, regardless of creation date.
  const appWhere = and(dimensions,
    isNotNull(applications.submittedAt),
    filters.from ? gte(applications.submittedAt, filters.from) : undefined,
    filters.to ? lt(applications.submittedAt, filters.to) : undefined,
    filters.agencyId ? eq(applications.agencyId, filters.agencyId) : undefined,
  );
  const createdWhere = and(dimensions,
    filters.from ? gte(applications.createdAt, filters.from) : undefined,
    filters.to ? lt(applications.createdAt, filters.to) : undefined,
    filters.agencyId ? eq(applications.agencyId, filters.agencyId) : undefined,
  );
  // Workload is the current operational assignment snapshot, independent of
  // the selected event period. A prior submission still needs an officer today.
  const liveWorkloadWhere = and(dimensions,
    filters.agencyId ? eq(applications.agencyId, filters.agencyId) : undefined,
  );
  const decisionWhere = and(dimensions,
    filters.from ? gte(applications.decisionAt, filters.from) : undefined,
    filters.to ? lt(applications.decisionAt, filters.to) : undefined,
    filters.agencyId ? eq(applications.agencyId, filters.agencyId) : undefined,
  );
  // Application dimensions apply only to ledger entries linked to matching
  // dossiers. Unallocated credits/debits correctly contribute zero in that scope.
  const walletWhere = and(
    dimensions ? inArray(walletTransactions.applicationId, db.select({ id: applications.id }).from(applications).where(dimensions)) : undefined,
    filters.from ? gte(walletTransactions.createdAt, filters.from) : undefined,
    filters.to ? lt(walletTransactions.createdAt, filters.to) : undefined,
    filters.agencyId ? eq(walletTransactions.agencyId, filters.agencyId) : undefined,
  );
  const byAgency = await db
    .select({
      agencyId: agencies.id,
      agencyName: sql<string>`coalesce(${agencies.tradingName}, ${agencies.legalName})`,
      total: count(applications.id),
      charged: sql<string>`coalesce(sum(${applications.fee}) filter (where ${applications.submittedAt} is not null), 0)::text`,
    })
    .from(agencies)
    .leftJoin(applications, and(eq(applications.agencyId, agencies.id), appWhere))
    .where(filters.agencyId ? eq(agencies.id, filters.agencyId) : undefined)
    .groupBy(agencies.id)
    .having(sql`count(${applications.id}) > 0`)
    .orderBy(desc(count(applications.id)));

  const byCountry = await db
    .select({
      countryName: applications.countryName,
      total: count(),
      revenue: sql<string>`coalesce(sum(${applications.fee}) filter (where ${applications.submittedAt} is not null), 0)::text`,
    })
    .from(applications)
    .where(appWhere)
    .groupBy(applications.countryName)
    .orderBy(desc(count()));

  const byVisaType = await db
    .select({
      visaTypeId: applications.visaTypeId,
      visaTypeName: applications.visaTypeName,
      visaTypeNameFr: visaTypes.nameFr,
      visaTypeNameAr: visaTypes.nameAr,
      total: count(),
    })
    .from(applications)
    .leftJoin(visaTypes, eq(applications.visaTypeId, visaTypes.id))
    .where(appWhere)
    .groupBy(applications.visaTypeId, applications.visaTypeName, visaTypes.nameFr, visaTypes.nameAr)
    .orderBy(desc(count()));

  const byStatus = await db
    .select({ statusCode: statuses.code, statusName: statuses.name, total: count() })
    .from(applications)
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .where(appWhere)
    .groupBy(statuses.code, statuses.name, statuses.sortOrder)
    .orderBy(asc(statuses.sortOrder));

  const byPriority = await db
    .select({ priorityCode: priorities.code, priorityName: priorities.name, total: count() })
    .from(applications)
    .innerJoin(priorities, eq(applications.priorityId, priorities.id))
    .innerJoin(statuses, eq(applications.statusId, statuses.id))
    .where(and(appWhere, eq(statuses.isTerminal, false)))
    .groupBy(priorities.code, priorities.name, priorities.weight)
    .orderBy(desc(priorities.weight));

  const docIssues = await db
    .select({ status: documents.status, total: count() })
    .from(documents)
    .innerJoin(applications, eq(documents.applicationId, applications.id))
    .where(and(dimensions, filters.agencyId ? eq(applications.agencyId,filters.agencyId) : undefined,
      filters.from ? gte(documents.reviewedAt,filters.from) : undefined,
      filters.to ? lt(documents.reviewedAt,filters.to) : undefined,
      isNotNull(documents.reviewedAt),inArray(documents.status, ["REJECTED", "RESUBMISSION_REQUIRED"])))
    .groupBy(documents.status);

  const [walletFlow] = await db
    .select({
      credits: sql<string>`coalesce(sum(${walletTransactions.amount}) filter (where ${walletTransactions.type} = 'CREDIT'), 0)::text`,
      debits: sql<string>`coalesce(sum(${walletTransactions.amount}) filter (where ${walletTransactions.type} = 'DEBIT'), 0)::text`,
      charges: sql<string>`coalesce(sum(${walletTransactions.amount}) filter (where ${walletTransactions.type} = 'APPLICATION_CHARGE'), 0)::text`,
    })
    .from(walletTransactions).where(walletWhere);

  const workload = await db
    .select({
      officer: users.name,
      assigned: count(applications.id),
    })
    .from(users)
    .leftJoin(applications, and(eq(applications.assignedTo, users.id), liveWorkloadWhere, isNull(applications.completedAt), isNull(applications.decisionAt), notInArray(applications.statusId, db.select({ id: statuses.id }).from(statuses).where(eq(statuses.isTerminal, true)))))
    .where(and(inArray(users.role, [...STAFF_ROLES]), isNull(users.agencyId), eq(users.status, "ACTIVE"), filters.officerId ? eq(users.id, filters.officerId) : undefined))
    .groupBy(users.id, users.name)
    .orderBy(desc(count(applications.id)));

  // §"avg processing only real timestamps": computed exclusively from rows that
  // really carry both stamps (submitted + decision). Legacy or unfinished
  // dossiers contribute NOTHING here, and with no finished dossier the metric
  // reports null so the UI can say "not available" instead of inventing 0 days.
  const [processing] = await db
    .select({
      decided: count(),
      avgDays: sql<string | null>`avg(extract(epoch from (${applications.decisionAt} - ${applications.submittedAt})) / 86400.0)::text`,
      fastestDays: sql<string | null>`min(extract(epoch from (${applications.decisionAt} - ${applications.submittedAt})) / 86400.0)::text`,
      slowestDays: sql<string | null>`max(extract(epoch from (${applications.decisionAt} - ${applications.submittedAt})) / 86400.0)::text`,
    })
    .from(applications)
    .where(and(decisionWhere, isNotNull(applications.submittedAt), isNotNull(applications.decisionAt),sql`${applications.decisionAt} >= ${applications.submittedAt}`));

  const [createdActivity] = await db.select({ total:count() }).from(applications).where(createdWhere);
  const [submittedActivity] = await db.select({ total:count() }).from(applications).where(appWhere);
  const [decisionActivity] = await db.select({ total:count() }).from(applications).where(and(decisionWhere,isNotNull(applications.decisionAt)));

  return {
    byAgency,
    byCountry,
    byVisaType,
    byStatus,
    byPriority,
    docIssues,
    walletFlow,
    workload,
    activity: { created: Number(createdActivity?.total??0), submitted: Number(submittedActivity?.total??0), decisions: Number(decisionActivity?.total??0) },
    processing: processing ?? { decided: 0, avgDays: null, fastestDays: null, slowestDays: null },
  };
}

/* ------------------------------ notifications --------------------------- */

export type NotificationFilter = "all" | "action" | "applications" | "messages" | "wallet";

/**
 * Historic Staff decision and registration approval alerts stay in the ledger
 * but are hidden from the Staff feed, bell, and unread count. These outcomes
 * belong in the registered agency's inbox. Staff still see new registrations.
 */
function visibleNotificationForRecipient(userId: string) {
  return sql`(
    ${notifications.type} not in ('APPLICATION_DECISION', 'REGISTRATION_APPROVED')
    or exists (
      select 1 from ${sql.raw(qualifiedTable("users"))} recipient
      where recipient.id = ${userId} and recipient.agency_id is not null
    )
  )`;
}

/** The live bell needs only lightweight, recipient-scoped event headings. */
export function notificationBellEventsForUser(userId: string, agencyId?:string) {
  const table=(name:string)=>sql.raw(qualifiedTable(name));
  return db.select({
    id: notifications.id,
    type: notifications.type,
    link: notifications.link,
    createdAt: notifications.createdAt,
    readAt: notifications.readAt,
    applicationId: notifications.applicationId,
    reference:agencyId?sql<string|null>`(select a.reference from ${table("applications")} a where a.id=${notifications.applicationId} and a.agency_id=${agencyId})`:sql<string|null>`null`,
    destination:agencyId?sql<string|null>`(select a.country_name from ${table("applications")} a where a.id=${notifications.applicationId} and a.agency_id=${agencyId})`:sql<string|null>`null`,
    countryIso2:agencyId?sql<string|null>`(select c.iso2 from ${table("applications")} a join ${table("countries")} c on c.id=a.country_id where a.id=${notifications.applicationId} and a.agency_id=${agencyId})`:sql<string|null>`null`,
  })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), visibleNotificationForRecipient(userId),agencyId?sql`(${notifications.agencyId} is null or ${notifications.agencyId}=${agencyId}) and (${notifications.applicationId} is null or exists (select 1 from ${table("applications")} a where a.id=${notifications.applicationId} and a.agency_id=${agencyId}))`:undefined))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(20);
}

export async function listNotificationsForUser(userId: string, limit = 50, filter: NotificationFilter = "all", options?: {agencyId:string;unread?:boolean;q?:string;offset?:number;financial?:boolean}) {
  const conditions = [
    eq(notifications.userId, userId),
    visibleNotificationForRecipient(userId),
  ];
  const table = (name: string) => sql.raw(qualifiedTable(name));
  if (filter === "messages") conditions.push(eq(notifications.type, "MESSAGE_POSTED"));
  if (filter === "wallet") conditions.push(sql`(${notifications.type} like '%WALLET%' or ${notifications.type} = 'TOPUP_REQUESTED')`);
  if (filter === "applications") conditions.push(sql`${notifications.applicationId} is not null and ${notifications.type} <> 'MESSAGE_POSTED' and ${notifications.type} not like '%WALLET%'`);
  const actionCondition=sql`(
    exists (select 1 from ${table("users")} recipient
      join ${table("applications")} dossier on dossier.id = ${notifications.applicationId}
      join ${table("statuses")} state on state.id = dossier.status_id
      where recipient.id = ${userId} and not state.is_terminal and (
        (recipient.agency_id = dossier.agency_id and ${notifications.type} in ('DOCUMENT_REQUESTED','DOCUMENT_REJECTED','RESUBMISSION_REQUIRED')
          and exists (select 1 from ${table("document_requests")} requested where requested.application_id = dossier.id and requested.status = 'OPEN'
            and requested.id = ${notifications.documentRequestId}))
        or (recipient.agency_id is null and (
          (${notifications.type} = 'APPLICATION_SUBMITTED' and state.code = 'SUBMITTED')
          or (${notifications.type} = 'CANCELLATION_REQUESTED' and exists (
            select 1 from ${table("application_cancellation_requests")} cancellation
            where cancellation.application_id=dossier.id and cancellation.status='PENDING'))
          or (${notifications.type} = 'DOCUMENT_REQUEST_FULFILLED' and exists (
            select 1 from ${table("document_requests")} requested join ${table("documents")} file on file.id=requested.fulfilled_document_id
            where requested.id=${notifications.documentRequestId} and requested.application_id=dossier.id and requested.status='FULFILLED' and file.status in ('UPLOADED','UNDER_REVIEW') and file.version = (
              select max(history.version) from ${table("documents")} history where history.application_id = dossier.id and history.checklist_item_id = file.checklist_item_id)))))))
    or (${notifications.type} = 'TOPUP_REQUESTED' and exists (
      select 1 from ${table("wallet_topup_requests")} topup where topup.id=${notifications.topupRequestId} and topup.agency_id = ${notifications.agencyId} and topup.status = 'PENDING'))
    or (${notifications.type} = 'REGISTRATION_SUBMITTED' and exists (
      select 1 from ${table("agency_registrations")} registration where ${notifications.link}='/admin/registrations/' || registration.id::text and registration.status in ('PENDING','UNDER_REVIEW')))
  )`;
  if (filter === "action") conditions.push(actionCondition);
  if (options) {
    // Agency opt-in only. Never change the shared Staff feed defaults.
    conditions.push(sql`exists (select 1 from ${table("users")} recipient where recipient.id=${userId} and recipient.agency_id=${options.agencyId})`);
    conditions.push(sql`(${notifications.agencyId} is null or ${notifications.agencyId}=${options.agencyId})`);
    conditions.push(sql`(${notifications.applicationId} is null or ${applications.agencyId}=${options.agencyId})`);
    if (options.unread) conditions.push(isNull(notifications.readAt));
    const q=options.q?.trim().slice(0,160);
    if(q){const pattern="%"+q.replace(/[\\%_]/g,"\\$&")+"%";conditions.push(sql`(${applications.reference} ilike ${pattern} or ${applications.countryName} ilike ${pattern} or ${applications.visaTypeName} ilike ${pattern} or ${notifications.title} ilike ${pattern} or exists (select 1 from ${table("applicants")} a where a.application_id=${applications.id} and coalesce(a.full_name,concat_ws(' ',a.first_name,a.last_name)) ilike ${pattern}))`);}
  }

  return db
    .select({
      ...getTableColumns(notifications),
      actionRequired: options ? sql<boolean>`${actionCondition}` : sql<boolean>`false`,
      topupAmount: options?.financial ? sql<string|null>`(select topup.amount::text from ${table("wallet_topup_requests")} topup where topup.id=${notifications.topupRequestId} and topup.agency_id=${options.agencyId})` : sql<string|null>`null`,
      topupReference: options?.financial ? sql<string|null>`(select topup.reference from ${table("wallet_topup_requests")} topup where topup.id=${notifications.topupRequestId} and topup.agency_id=${options.agencyId})` : sql<string|null>`null`,
      topupCurrency: options?.financial ? sql<string|null>`(select topup.currency from ${table("wallet_topup_requests")} topup where topup.id=${notifications.topupRequestId} and topup.agency_id=${options.agencyId})` : sql<string|null>`null`,
      travellerName: sql<string | null>`(select coalesce(traveller.full_name, concat_ws(' ',traveller.first_name,traveller.last_name)) from ${table("applicants")} traveller where traveller.application_id = ${table("notifications")}.application_id limit 1)`,
      destination: applications.countryName,
      countryIso2: countries.iso2,
      visaName: applications.visaTypeName,
      // Match the immutable snapshot before using today's catalogue translation.
      // This mirrors applicationSelection and avoids relabelling an old programme
      // with a materially different name after an administrator renames it.
      visaNameFr: sql<string | null>`case when ${visaTypes.name} = ${applications.visaTypeName} then ${visaTypes.nameFr} else null end`,
      visaNameAr: sql<string | null>`case when ${visaTypes.name} = ${applications.visaTypeName} then ${visaTypes.nameAr} else null end`,
      reference: applications.reference,
      agencyName: sql<string | null>`(select coalesce(agency.trading_name,agency.legal_name) from ${table("agencies")} agency where agency.id = ${notifications.agencyId})`,
    })
    .from(notifications)
    .leftJoin(applications, eq(notifications.applicationId, applications.id))
    .leftJoin(countries, eq(applications.countryId, countries.id))
    .leftJoin(visaTypes, eq(applications.visaTypeId, visaTypes.id))
    .where(and(...conditions))
    .orderBy(desc(notifications.createdAt),desc(notifications.id))
    .limit(Number.isFinite(limit)?Math.min(100,Math.max(1,Math.floor(limit))):50).offset(options?Math.max(0,Math.min(100000,Math.floor(options.offset??0))):0);
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  const rows = await db
    .select({ total: count() })
    .from(notifications)
    .where(and(
      eq(notifications.userId, userId),
      sql`${notifications.readAt} is null`,
      visibleNotificationForRecipient(userId),
    ));
  return Number(rows[0]?.total ?? 0);
}

/* ------------------------------ communications -------------------------- */

export async function listCommunications(applicationId: string, user: AuthUser, before?: unknown) {
  const conditions = [eq(communications.applicationId, applicationId)];
  if(typeof before==="string"){
    const parts=before.split("|");
    if(parts.length===2&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(parts[0]!)&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(parts[1]!)&&Number.isFinite(Date.parse(parts[0]!)))
      conditions.push(sql`(${communications.createdAt},${communications.id})<(${parts[0]}::timestamptz,${parts[1]}::uuid)`);
  }
  if (user.agencyId) {
    // Defense in depth: an agency user may only read messages of a dossier that
    // belongs to its own agency, and only agency-visible ones. The page loader
    // already refuses foreign dossiers; enforcing it here too means a future
    // caller cannot accidentally bypass tenancy by passing an id.
    conditions.push(eq(applications.agencyId, user.agencyId));
    conditions.push(eq(communications.visibility, "AGENCY"));
  }
  const rows=await db
    .select({
      message: communications,
      authorName: users.name,
      authorRole: user.agencyId ? sql<string>`case when ${users.agencyId} is null then 'ESSAFARIA_TEAM' else ${users.role} end` : users.role,
    })
    .from(communications)
    .innerJoin(users, eq(communications.authorId, users.id))
    .innerJoin(applications, eq(communications.applicationId, applications.id))
    .where(and(...conditions))
    .orderBy(desc(communications.createdAt),desc(communications.id)).limit(50);
  return rows.reverse();
}

/**
 * Latest messages across dossiers.
 *
 * TENANT SAFETY: this used to be an unscoped "latest N" query, which meant the
 * agency Communications inbox listed other agencies' message bodies. Callers MUST
 * declare their scope: staff pass no agencyId, agencies pass the agencyId from the
 * session (never from a query parameter) and `agencyVisibleOnly` for the audience
 * filter. Both filters are applied inside the query so a page cannot forget them.
 */
export async function recentCommunications(
  limit = 30,
  scope: { agencyId?: string | null; agencyVisibleOnly?: boolean } = {},
) {
  const conditions = [];
  if (scope.agencyId) conditions.push(eq(applications.agencyId, scope.agencyId));
  if (scope.agencyVisibleOnly) conditions.push(eq(communications.visibility, "AGENCY"));
  const where = conditions.length ? and(...conditions) : undefined;
  return db
    .select({
      message: communications,
      authorName: users.name,
      applicationReference: applications.reference,
      applicationId: applications.id,
      agencyName: sql<string>`(select coalesce(a.trading_name, a.legal_name) from ${sql.raw(qualifiedTable("agencies"))} a where a.id = applications.agency_id)`,
    })
    .from(communications)
    .innerJoin(users, eq(communications.authorId, users.id))
    .innerJoin(applications, eq(communications.applicationId, applications.id))
    .where(where)
    .orderBy(desc(communications.createdAt),desc(communications.id))
    .limit(Number.isFinite(limit)?Math.min(100,Math.max(1,Math.floor(limit))):30);
}

/* --------------------------------- config ------------------------------- */

export async function listCountries() {
  // Keep the outer column qualified: a single-table Drizzle projection otherwise
  // emits bare "id", which resolves to the inner visa row inside this subquery.
  const countryId = sql.raw(`${qualifiedTable("countries")}."id"`);
  return db.select({...getTableColumns(countries), usageCount:sql<number>`(select count(*)::int from ${sql.raw(qualifiedTable("visa_types"))} visa where visa.country_id=${countryId})`}).from(countries).orderBy(asc(countries.sortOrder), asc(countries.name));
}

export async function listVisaCategories() {
  return db.select().from(visaCategories).orderBy(asc(visaCategories.sortOrder));
}

export async function listVisaTypesWithRelations() {
  return db
    .select({
      vt: visaTypes,
      countryName: countries.name,
      categoryName: visaCategories.name,
    })
    .from(visaTypes)
    .innerJoin(countries, eq(visaTypes.countryId, countries.id))
    .innerJoin(visaCategories, eq(visaTypes.categoryId, visaCategories.id))
    .orderBy(asc(countries.name), asc(visaTypes.name));
}

export async function listDocumentTypes() {
  return db.select().from(documentTypes).orderBy(asc(documentTypes.sortOrder));
}

export async function listCurrencies() {
  return db.select().from(currencies).orderBy(asc(currencies.sortOrder));
}

export async function activeVisaOptions() {
  return db
    .select({
      id: visaTypes.id,
      code: visaTypes.code,
      label: sql<string>`${countries.name} || ' — ' || ${visaTypes.name}`,
      name: visaTypes.name,
      nameFr: visaTypes.nameFr, nameAr: visaTypes.nameAr,
      descriptionFr: visaTypes.descriptionFr, descriptionAr: visaTypes.descriptionAr,
      countryName: countries.name,
      /** ISO-3166 code — lets the UI localize the destination name (§53). */
      countryIso2: countries.iso2,
      categoryName: visaCategories.name,
      categoryNameFr: visaCategories.nameFr, categoryNameAr: visaCategories.nameAr,
      description: visaTypes.description,
      fee: visaTypes.fee,
      currency: visaTypes.currency,
      minDays: visaTypes.processingMinDays,
      maxDays: visaTypes.processingMaxDays,
      embassyApplicability: visaTypes.embassyApplicability,
      countryId: visaTypes.countryId,
    })
    .from(visaTypes)
    .innerJoin(countries, eq(visaTypes.countryId, countries.id))
    .innerJoin(visaCategories, eq(visaTypes.categoryId, visaCategories.id))
    // Bookable = active programme + active destination + DZD price (§7/§13):
    // a non-DZD price is configuration debt, never something an agency can book.
    .where(and(eq(visaTypes.active, true), eq(countries.active, true), eq(visaCategories.active,true), eq(visaTypes.currency, "DZD")))
    .orderBy(asc(countries.name), asc(visaTypes.name));
}

/** Financial obligations include archived wallets, in one database snapshot. */
export async function totalWalletBalance(): Promise<string> {
  const [row] = await db.select({ total: sql<string>`coalesce(sum(${agencies.balance}), 0)::text` }).from(agencies);
  return row?.total ?? '0';
}

export async function listAgencies(q?: string, closed = false) {
  const conditions = [closed ? eq(agencies.status, "CLOSED") : sql`${agencies.status} <> 'CLOSED'`];
  if (q) {
    const term = `%${q.trim()}%`;
    conditions.push(
      or(ilike(agencies.legalName, term), ilike(agencies.tradingName, term), ilike(agencies.email, term))!,
    );
  }
  return db
    .select({
      agency: agencies,
      userCount: sql<number>`(select count(*)::int from ${sql.raw(qualifiedTable("users"))} u where u.agency_id = agencies.id)`,
      applicationCount: sql<number>`(select count(*)::int from ${sql.raw(qualifiedTable("applications"))} ap where ap.agency_id = agencies.id)`,
    })
    .from(agencies)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(agencies.legalName));
}

/**
 * §Users — back-office accounts are TWO populations, not one list: ESSAFARIA
 * staff (agency_id is NULL) and partner-agency users (bound to exactly one
 * agency). They are queried separately so a staff view can never render an
 * agency account and vice versa, and the counts shown in the tabs are real.
 */
export async function listUsers(
  q?: string,
  agencyId?: string,
  scope: "staff" | "agency" | "all" = "all",
) {
  const conditions = [];
  if (q) {
    const term = `%${q.trim()}%`;
    conditions.push(or(ilike(users.name, term), ilike(users.email, term), ilike(users.username, term),sql`${siteSettings.value}->>'username' ilike ${term}`)!);
  }
  if (scope === "staff") conditions.push(isNull(users.agencyId));
  if (scope === "agency") conditions.push(isNotNull(users.agencyId));
  if (agencyId) conditions.push(eq(users.agencyId, agencyId));
  const rows=await db
    .select({
      user: users,
      profile:siteSettings.value,
      agencyName: sql<string | null>`(select coalesce(a.trading_name, a.legal_name) from ${sql.raw(qualifiedTable("agencies"))} a where a.id = users.agency_id)`,
    })
    .from(users)
    .leftJoin(siteSettings,and(isNull(users.agencyId),eq(siteSettings.key,sql`${STAFF_PROFILE_PREFIX}||${users.id}::text`)))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(users.role), asc(users.name));
  return rows.map(({user,agencyName,profile})=>({user:{...user,...(user.agencyId?{staffPermissions:null}:resolveStaffProfile(profile))},agencyName}));
}

// The three staff surfaces must not expose agency journey data or choices.
function staffAuditScope() {
  return sql`${auditLogs.entity} IS DISTINCT FROM 'agency_journey'`;
}

export async function listAuditLogs(filters: { q?: string; agencyId?: string; actorId?: string; action?: string; entity?: string; from?: string; to?: string; page?: number; pageSize?: number }) {
  const requestedPage = Number.isSafeInteger(filters.page) && filters.page! > 0 ? filters.page! : 1;
  const pageSize = resolvePageSize(String(filters.pageSize ?? DEFAULT_PAGE_SIZE));
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let filterError: string | undefined;
  if (filters.agencyId && !uuid.test(filters.agencyId)) filterError = "Choose a valid agency filter.";
  if (filters.actorId && filters.actorId !== "system" && !uuid.test(filters.actorId)) filterError = "Choose a valid actor filter.";
  function day(value?: string) {
    if (!value) return undefined;
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      filterError = "Choose a valid date range.";
      return undefined;
    }
    return date;
  }
  const from = day(filters.from);
  const lastDay = day(filters.to);
  if (from && lastDay && from > lastDay) filterError = "The start date must precede the end date.";
  const conditions = [staffAuditScope()];
  if (filters.q) {
    const term = `%${filters.q.trim()}%`;
    conditions.push(or(ilike(auditLogs.action, term), ilike(auditLogs.entity, term), ilike(auditLogs.actorEmail, term),ilike(auditLogs.entityId,term))!);
  }
  // Never send malformed UUIDs/dates to PostgreSQL or silently broaden an invalid search.
  if (filterError) conditions.push(sql`false`);
  if (filters.agencyId && uuid.test(filters.agencyId)) conditions.push(eq(auditLogs.agencyId, filters.agencyId));
  if (filters.actorId === "system") conditions.push(and(isNull(auditLogs.actorId), isNull(auditLogs.actorEmail))!);
  else if (filters.actorId && uuid.test(filters.actorId)) conditions.push(eq(auditLogs.actorId, filters.actorId));
  if (filters.action) conditions.push(eq(auditLogs.action, filters.action));
  if (filters.entity) conditions.push(eq(auditLogs.entity, filters.entity));
  if (from) conditions.push(gte(auditLogs.createdAt, from));
  if (lastDay) conditions.push(lt(auditLogs.createdAt, new Date(lastDay.getTime() + 86_400_000)));
  const where = conditions.length ? and(...conditions) : undefined;

  const [totalRows, filterOptions] = await Promise.all([
    db.select({ total: count() }).from(auditLogs).where(where),
    db.selectDistinct({ action: auditLogs.action, entity: auditLogs.entity }).from(auditLogs).where(staffAuditScope()).orderBy(asc(auditLogs.action), asc(auditLogs.entity)),
  ]);
  const total = Number(totalRows[0]?.total ?? 0);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);

  const rows = await db
    .select({
      log: auditLogs,
      actorName: sql<string | null>`(select u.name from ${sql.raw(qualifiedTable("users"))} u where u.id = audit_logs.actor_id)`,
      actorUsername: sql<string | null>`(select u.username from ${sql.raw(qualifiedTable("users"))} u where u.id = audit_logs.actor_id)`,
      agencyName: sql<string | null>`(select coalesce(a.trading_name, a.legal_name) from ${sql.raw(qualifiedTable("agencies"))} a where a.id = audit_logs.agency_id)`,
    })
    .from(auditLogs)
    .where(where)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { rows, total, page, pageSize, pageCount, filterError, filterOptions };
}

export interface WalletLedgerFilters {
  /** Optional, server-derived agency context. Billing and exports omit personal fields. */
  agencyViewer?: AuthUser;
  order?: "oldest" | "amountAsc" | "amountDesc";
  agencyId?: string;
  /** CREDIT | DEBIT | APPLICATION_CHARGE | COMMERCIAL_DISCOUNT | COMMERCIAL_SURCHARGE */
  type?: string;
  /** Inclusive lower bound (transaction date). */
  from?: Date;
  /** Exclusive upper bound (transaction date). */
  to?: Date;
  /** Free text over the ledger reference, the application reference and the reason. */
  q?: string;
  page?: number;
  pageSize?: number;
}

/**
 * One ledger query for both sides of the platform — always tenant-scoped when
 * an agencyId is supplied, always server-side paginated (§57).
 */
export async function listWalletTransactions(filters: WalletLedgerFilters) {
  const {agencyViewer:viewer,agencyId}=filters;
  if (viewer && (!agencyId || viewer.agencyId!==agencyId || viewer.agencyStatus!=="ACTIVE"
    || viewer.mustChangePassword || viewer.userStatus!=="ACTIVE" || !hasPermission(viewer,"transactions.view.own"))) {
    throw Error("Unavailable");
  }
  const showCase=Boolean(viewer&&hasPermission(viewer,"applicants.view.all"));
  const linkedCase=and(eq(walletTransactions.applicationId,applications.id),eq(walletTransactions.agencyId,applications.agencyId));
  const signed=sql`${walletTransactions.balanceAfter} - ${walletTransactions.balanceBefore}`;
  const byDate=filters.order==="oldest"?asc:desc;
  const primary=filters.order==="amountAsc"?[asc(signed)]:filters.order==="amountDesc"?[desc(signed)]:[];
  const pageSize = Number.isFinite(filters.pageSize)?Math.min(100,Math.max(1,Math.floor(filters.pageSize!))):PAGE_SIZE;
  const page = Number.isFinite(filters.page)?Math.max(1,Math.floor(filters.page!)):1;
  const conditions = [];
  if (filters.agencyId) conditions.push(eq(walletTransactions.agencyId, filters.agencyId));
  // Direction filters are opt-in for the agency ledger; exact accounting types remain unchanged.
  if (filters.agencyId && filters.type === "MONEY_IN") {
    conditions.push(sql`${walletTransactions.balanceAfter} > ${walletTransactions.balanceBefore}`);
  } else if (filters.agencyId && filters.type === "MONEY_OUT") {
    conditions.push(sql`${walletTransactions.balanceAfter} < ${walletTransactions.balanceBefore}`);
  } else if (filters.type) conditions.push(eq(walletTransactions.type, filters.type));
  if (filters.from) conditions.push(gte(walletTransactions.createdAt, filters.from));
  if (filters.to) conditions.push(lt(walletTransactions.createdAt, filters.to));
  if (filters.q?.trim()) {
    const term = `%${filters.q.trim()}%`;
    // Optional exact magnitude search: normalise spaces, decimal separator and DZD,
    // but keep original text predicates and parameterise the numeric comparison.
    const numericText=filters.q.trim().replace(/\s*DZD$/i,"").replace(/^[+−-]/,"").replace(/[\s\u00a0\u202f]/g,"").replace(",",".");
    const amountSearch=filters.agencyId&&/^\d{1,12}(\.\d{1,2})?$/.test(numericText)?numericText:null;
    conditions.push(
      or(
        ilike(walletTransactions.reference, term),
        ilike(walletTransactions.reason, term),
        ilike(applications.reference, term),
        amountSearch?sql`${walletTransactions.amount} = ${amountSearch}::numeric`:undefined,
      )!,
    );
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const rows = await db
    .select({
      tx: walletTransactions,
      agencyName: sql<string>`(select coalesce(a.trading_name, a.legal_name) from ${sql.raw(qualifiedTable("agencies"))} a where a.id = wallet_transactions.agency_id)`,
      applicationReference: applications.reference,
      traveller: showCase ? applicationSelection.applicantSummary : sql<null>`null`,
      destination: showCase ? applications.countryName : sql<null>`null`,
      destinationIso: showCase ? sql<string | null>`(select c.iso2 from ${sql.raw(qualifiedTable("countries"))} c where c.id = applications.country_id)` : sql<null>`null`,
      topupRequestId: sql<string | null>`(select t.id from ${sql.raw(qualifiedTable("wallet_topup_requests"))} t where t.wallet_transaction_id = wallet_transactions.id and t.agency_id = wallet_transactions.agency_id)`,
      topupReference: sql<string | null>`(select t.reference from ${sql.raw(qualifiedTable("wallet_topup_requests"))} t where t.wallet_transaction_id = wallet_transactions.id and t.agency_id = wallet_transactions.agency_id)`,
    })
    .from(walletTransactions)
    .leftJoin(applications,linkedCase)
    .where(where)
    // Group charges share PostgreSQL's transaction timestamp. Their immutable
    // WLT-YYYY-NNNNNN references follow posting order, unlike random UUIDs.
    .orderBy(...primary,byDate(walletTransactions.createdAt),byDate(walletTransactions.reference),byDate(walletTransactions.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const totalRows = await db.select({ total: count() }).from(walletTransactions).leftJoin(applications, linkedCase).where(where);
  const total = Number(totalRows[0]?.total ?? 0);
  return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

// The dashboard and its filtered directory count the same pending versions.
function currentReviewFilter() {
  return and(
    eq(statuses.isTerminal,false),
    inArray(documents.status,["UPLOADED","UNDER_REVIEW"]),
    sql`${documents.version} = (
      select max(history.version) from ${sql.raw(qualifiedTable("documents"))} history
      where history.application_id = ${documents.applicationId}
        and history.document_type_id = ${documents.documentTypeId}
        and history.checklist_item_id is not distinct from ${documents.checklistItemId}
    )`,
  );
}

export async function listAllDocuments(filters: { focusId?: string; currentReview?: boolean; status?: string; q?: string; page?: number; agencyId?: string }) {
  const page = Math.max(1, filters.page ?? 1);
  const conditions = [];
  if (filters.focusId && UUID_RE.test(filters.focusId)) conditions.push(eq(documents.id, filters.focusId));
  if (filters.currentReview) conditions.push(currentReviewFilter());
  if (filters.status) conditions.push(eq(documents.status, filters.status));
  if (filters.agencyId) conditions.push(eq(applications.agencyId, filters.agencyId));
  if (filters.q) {
    const term = `%${filters.q.trim()}%`;
    conditions.push(or(ilike(documents.originalFilename, term), ilike(applications.reference, term))!);
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const rows = await db
    .select({
      doc: documents,
      applicationReference: applications.reference,
      agencyName: sql<string>`(select coalesce(a.trading_name, a.legal_name) from ${sql.raw(qualifiedTable("agencies"))} a where a.id = applications.agency_id)`,
      documentTypeName: documentTypes.name,
      reviewerName: sql<string | null>`(select u.name from ${sql.raw(qualifiedTable("users"))} u where u.id = documents.reviewed_by)`,
    })
    .from(documents)
    .innerJoin(applications, eq(documents.applicationId, applications.id))
    .innerJoin(documentTypes, eq(documents.documentTypeId, documentTypes.id))
    .innerJoin(statuses,eq(applications.statusId,statuses.id))
    .where(where)
    .orderBy(desc(documents.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  const totalRows = await db
    .select({ total: count() })
    .from(documents)
    .innerJoin(applications, eq(documents.applicationId, applications.id))
    .innerJoin(statuses,eq(applications.statusId,statuses.id))
    .where(where);
  const total = Number(totalRows[0]?.total ?? 0);
  return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Private, paginated register. Only the latest version of an open checklist
 * request is actionable. Older versions retain their recorded review state. */
export async function agencyDocumentRegister(user:AuthUser,filters:{page:number;q:string;status?:string}){
  if(!user.agencyId||user.agencyStatus!=="ACTIVE"||user.userStatus!=="ACTIVE"||user.mustChangePassword||
     !hasPermission(user,"documents.view.all")||!hasPermission(user,"applicants.view.all"))throw Error("Unavailable");

  const currentRequest=sql<boolean>`(
    ${documents.checklistItemId} is not null and not ${statuses.isTerminal}
    and ${statuses.code} not in ('APPROVED','COMPLETED','CANCELLED','REJECTED','REFUSED')
    and exists (select 1 from ${sql.raw(qualifiedTable("document_requests"))} r
      where r.application_id = ${applications.id} and r.checklist_item_id = ${documents.checklistItemId} and r.status = 'OPEN')
    and ${documents.id} = (select d.id from ${sql.raw(qualifiedTable("documents"))} d
      where d.application_id = ${applications.id} and d.checklist_item_id = ${documents.checklistItemId}
      order by d.version desc, d.created_at desc, d.id desc limit 1)
  )`;
  const decision=inArray(documentTypes.code,["DECISION_VISA_APPROVAL","DECISION_REFUSAL_LETTER"]);
  const state=sql<string>`case when ${currentRequest} then 'RESUBMISSION_REQUIRED' else ${documents.status} end`;
  const status=filters.status;
  const view=status==="DECISIONS"?decision:status==="ACTION"?currentRequest:status?eq(state,status):undefined;
  const term="%"+filters.q.trim().slice(0,160)+"%";
  const scope=and(eq(applications.agencyId,user.agencyId),term==="%%"?undefined:
    or(ilike(documents.originalFilename,term),ilike(applications.reference,term),
       ilike(applicationSelection.applicantSummary,term),ilike(documentTypes.name,term),ilike(documentTypes.nameFr,term),ilike(documentTypes.nameAr,term)));
  const [counts]=await db.select({
    all:count(),action:sql<number>`count(*) filter(where ${currentRequest})::int`,
    decisions:sql<number>`count(*) filter(where ${decision})::int`,
    total:view?sql<number>`count(*) filter(where ${view})::int`:count()
  }).from(documents)
    .innerJoin(applications,eq(documents.applicationId,applications.id))
    .innerJoin(documentTypes,eq(documents.documentTypeId,documentTypes.id))
    .innerJoin(statuses,eq(applications.statusId,statuses.id))
    .where(scope);
  const total=Number(counts?.total??0),size=8;
  const pageCount=Math.max(1,Math.ceil(total/size));
  const page=Math.max(1,Math.min(pageCount,Number.isSafeInteger(filters.page)?filters.page:1));
  const rows=await db.select({
    doc:{id:documents.id,applicationId:documents.applicationId,checklistItemId:documents.checklistItemId,
      mimeType:documents.mimeType,originalFilename:documents.originalFilename,version:documents.version,
      createdAt:documents.createdAt,sizeBytes:documents.sizeBytes,status:state},
    applicationReference:applications.reference,traveller:applicationSelection.applicantSummary,
    country:applications.countryName,iso2:countries.iso2,action:currentRequest,
    code:documentTypes.code,name:documentTypes.name,nameFr:documentTypes.nameFr,nameAr:documentTypes.nameAr,
  }).from(documents)
    .innerJoin(applications,eq(documents.applicationId,applications.id))
    .innerJoin(documentTypes,eq(documents.documentTypeId,documentTypes.id))
    .innerJoin(statuses,eq(applications.statusId,statuses.id))
    .leftJoin(countries,eq(countries.id,applications.countryId))
    .where(and(scope,view))
    .orderBy(desc(documents.createdAt),desc(documents.id)).limit(size).offset((page-1)*size);
  return {rows,total,page,pageCount,counts:{"":Number(counts?.all??0),ACTION:Number(counts?.action??0),DECISIONS:Number(counts?.decisions??0)}};
}

export async function listApplicants(filters: { q?: string; page?: number; agencyId?: string }) {
  const page = Math.max(1, filters.page ?? 1);
  const conditions = [];
  if (filters.agencyId) conditions.push(eq(applications.agencyId, filters.agencyId));
  if (filters.q) {
    const term = `%${filters.q.trim()}%`;
    conditions.push(
      or(ilike(applicants.firstName, term), ilike(applicants.lastName, term), ilike(applicants.passportNumber, term))!,
    );
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const rows = await db
    .select({
      applicant: applicants,
      applicationReference: applications.reference,
      applicationId: applications.id,
      agencyName: sql<string>`(select coalesce(a.trading_name, a.legal_name) from ${sql.raw(qualifiedTable("agencies"))} a where a.id = applications.agency_id)`,
    })
    .from(applicants)
    .innerJoin(applications, eq(applicants.applicationId, applications.id))
    .where(where)
    .orderBy(desc(applicants.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  const totalRows = await db
    .select({ total: count() })
    .from(applicants)
    .innerJoin(applications, eq(applicants.applicationId, applications.id))
    .where(where);
  const total = Number(totalRows[0]?.total ?? 0);
  return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Billing only: do not calculate unrelated agency user and case counts. */
export async function listBillingAgencies(){return db.select({agency:{id:agencies.id,legalName:agencies.legalName,tradingName:agencies.tradingName,balance:agencies.balance}}).from(agencies).where(sql`${agencies.status} <> 'CLOSED'`).orderBy(asc(agencies.legalName));}
