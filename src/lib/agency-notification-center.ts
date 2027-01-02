import {hubEnabled,vaultEnabled} from "./traveller-hub-policy";
import {and,desc,eq,getTableColumns,isNull,sql} from "drizzle-orm";
import {db} from "@/lib/db";
import {notifications,applications,countries,visaTypes} from "@/db/schema";
import {qualifiedTable} from "./database-schema";
import {parseNotificationSearch,escapeNotificationLike,notificationCountryCodes} from "./notification-search";

const table = (name: string) => sql.raw(qualifiedTable(name));
const walletEvent = sql`(${notifications.type} like '%WALLET%' or ${notifications.type} = 'TOPUP_REQUESTED')`;
const messageEvent = eq(notifications.type, "MESSAGE_POSTED");
const documentEvent = sql`(${notifications.type} like 'DOCUMENT_%' or ${notifications.type} = 'RESUBMISSION_REQUIRED')`;
const travellerEvent = sql`(${notifications.type} like 'TRAVELLER_PASSPORT_%' or ${notifications.type} like 'TRAVELLER_VISA_%')`;
const category = {
  wallet: walletEvent,
  messages: messageEvent,
  documents: documentEvent,
  travellers: travellerEvent,
  applications: sql`${notifications.applicationId} is not null and not (${walletEvent} or ${messageEvent} or ${documentEvent} or ${travellerEvent})`,
};

function recipientScope(userId: string, agencyId: string) {
  return and(
    eq(notifications.userId,userId),
    sql`exists (select 1 from ${table("users")} recipient where recipient.id=${userId} and recipient.agency_id=${agencyId})`,
    sql`(${notifications.agencyId} is null or ${notifications.agencyId}=${agencyId})`,
    sql`(${notifications.applicationId} is null or ${applications.agencyId}=${agencyId})`,
  );
}

// These are event counts even when the inbox groups events into one dossier.
export async function agencyNotificationTotals(userId: string, agencyId: string) {
  const [counts] = await db.select({
    all: sql<number>`count(*)::int`,
    unread: sql<number>`(count(*) filter (where ${notifications.readAt} is null))::int`,
    applications: sql<number>`(count(*) filter (where ${category.applications}))::int`,
    documents: sql<number>`(count(*) filter (where ${category.documents}))::int`,
    messages: sql<number>`(count(*) filter (where ${category.messages}))::int`,
    wallet: sql<number>`(count(*) filter (where ${category.wallet}))::int`,
    travellers: sql<number>`(count(*) filter (where ${category.travellers}))::int`,
  }).from(notifications).leftJoin(applications,eq(notifications.applicationId,applications.id))
    .where(recipientScope(userId,agencyId));
  return counts!;
}

export type AgencyNotificationFilter = keyof typeof category | "action" | "all";
// Staff feeds and notification delivery continue to use the original query.
export async function listAgencyNotifications(userId: string, limit: number, filter: AgencyNotificationFilter, options: {agencyId:string;unread?:boolean;q?:string;offset?:number;financial?:boolean;excludeAction?:boolean;detail?:boolean;requestContext?:boolean;workspaceHistory?:"full"|"updates";groupPage?:{page:number;size:number}}, reader: Pick<typeof db,"select"> = db) {
  const conditions = [recipientScope(userId, options.agencyId)];
  if (filter !== "action" && filter !== "all") conditions.push(category[filter]);
  // Agency action projection: the request must still be open, or the latest public message awaits a reply.
  const renewalAction=hubEnabled()?sql`(${notifications.type} like 'TRAVELLER_PASSPORT_%' and exists(select 1 from ${table("traveller_renewal_events")} e join ${table("traveller_profiles")} p on p.id=e.profile_id and p.agency_id=e.agency_id where e.notification_id=${notifications.id} and e.agency_id=${options.agencyId} and e.user_id=${userId} and ${vaultEnabled()?sql`p.archived_at is null`:sql`true`} and p.passport_expiry=e.expiry and p.passport_expiry<((now() at time zone 'Africa/Algiers')::date+interval '7 months')::date and e.stage=case when p.passport_expiry<=(now() at time zone 'Africa/Algiers')::date then 'EXPIRED' when p.passport_expiry<=(now() at time zone 'Africa/Algiers')::date+30 then 'URGENT' else 'RENEW' end))`:sql`false`;
  const visaAction=vaultEnabled()?sql`(${notifications.type} like 'TRAVELLER_VISA_%' and exists(select 1 from ${table("traveller_visa_renewal_events")} e join ${table("traveller_visa_dates")} v on v.document_id=e.document_id join ${table("traveller_profiles")} p on p.id=v.profile_id and p.agency_id=v.agency_id and p.archived_at is null where e.notification_id=${notifications.id} and e.user_id=${userId} and v.agency_id=${options.agencyId} and v.valid_until=e.expiry and v.valid_until<=(now() at time zone 'Africa/Algiers')::date+30 and e.stage=case when v.valid_until<(now() at time zone 'Africa/Algiers')::date then 'EXPIRED' else 'URGENT' end))`:sql`false`;
  const actionCondition=sql`(
    ${visaAction} or
    ${renewalAction} or
    (${notifications.type} in ('DOCUMENT_REQUESTED','DOCUMENT_REJECTED','RESUBMISSION_REQUIRED') and exists (
      select 1 from ${table("applications")} dossier join ${table("statuses")} state on state.id=dossier.status_id
      join ${table("document_requests")} requested on requested.application_id=dossier.id
      where dossier.id=${notifications.applicationId} and dossier.agency_id=${options.agencyId}
      and not state.is_terminal and requested.status='OPEN' and requested.id=${notifications.documentRequestId}
    ) and not exists (
      select 1 from ${table("notifications")} newer where newer.user_id=${userId}
      and newer.application_id=${notifications.applicationId} and newer.document_request_id=${notifications.documentRequestId}
      and newer.type in ('DOCUMENT_REQUESTED','DOCUMENT_REJECTED','RESUBMISSION_REQUIRED')
      and (newer.created_at,newer.id)>(${notifications.createdAt},${notifications.id})
    ))
    or (${notifications.type}='MESSAGE_POSTED' and coalesce((
      select sender.agency_id is null from ${table("communications")} external
      join ${table("users")} sender on sender.id=external.author_id
      where external.application_id=${notifications.applicationId} and external.visibility='AGENCY'
      order by external.created_at desc,external.id desc limit 1
    ),false) and not exists (
      select 1 from ${table("notifications")} newer where newer.user_id=${userId}
      and newer.application_id=${notifications.applicationId} and newer.type='MESSAGE_POSTED'
      and (newer.created_at,newer.id)>(${notifications.createdAt},${notifications.id})
    ))
  )`;
  const topupMatch=sql`topup.agency_id=${options.agencyId} and (topup.id=${notifications.topupRequestId} or (${notifications.type}='WALLET_TOPUP_DECIDED' and topup.reference=substring(${notifications.body} from '^Request (TOP-[0-9]{4}-[0-9]+) was ')))`;
  const txMatch=sql`tx.agency_id=${options.agencyId} and tx.currency='DZD' and ((${notifications.type}='WALLET_ADJUSTED' and tx.reference=substring(${notifications.body} from 'Reference (WLT-[0-9]{4}-[0-9]+)[.]$')) or (${notifications.type}='WALLET_TOPUP_DECIDED' and exists (select 1 from ${table("wallet_topup_requests")} topup where ${topupMatch} and topup.wallet_transaction_id=tx.id and topup.status='PROCESSED')))`;
  if(options.workspaceHistory==="updates"){
    conditions.push(sql`(${notifications.readAt} is null or ${actionCondition} or ${notifications.id} in (
      select recent.id from ${table("notifications")} recent
      where recent.user_id=${userId} and (recent.agency_id is null or recent.agency_id=${options.agencyId})
      order by recent.created_at desc,recent.id desc limit 100
    ))`);
  }
  if (filter === "action") conditions.push(actionCondition);
  if (options) {
    if (options.unread) conditions.push(isNull(notifications.readAt));
    if(options.excludeAction) conditions.push(sql`not (${actionCondition})`);
    if(options.q?.trim()){
      const search=parseNotificationSearch(options.q);
      if(search.unread)conditions.push(isNull(notifications.readAt));
      if(search.date)conditions.push(sql`(${notifications.createdAt} at time zone 'Africa/Algiers')::date=(now() at time zone 'Africa/Algiers')::date - ${search.date==="yesterday"?1:0}::integer`);
      if(search.approved)conditions.push(sql`${notifications.type} in ('APPLICATION_DECISION','APPLICATION_COMPLETED') and exists(select 1 from ${table("statuses")} s where s.id=${applications.statusId} and s.code='APPROVED')`);
      if(search.types.length)conditions.push(sql`${notifications.type} in (${sql.join(search.types.map(t=>sql`${t}`),sql`, `)})`);
      const fold=(value:ReturnType<typeof sql>)=>sql`translate(lower(coalesce(${value},'')),'àáâäãåçèéêëìíîïñòóôöõùúûüýÿ','aaaaaaceeeeiiiinooooouuuuyy')`;
      if(search.amount){
        conditions.push(options.financial?sql`(exists(select 1 from ${table("wallet_transactions")} tx where ${txMatch} and tx.amount=${search.amount}::numeric) or exists(select 1 from ${table("wallet_topup_requests")} topup where ${topupMatch} and topup.currency='DZD' and topup.amount=${search.amount}::numeric))`:sql`false`);
      }else for(const term of search.terms){
        const pattern=escapeNotificationLike(term),codes=notificationCountryCodes(term);
        const countryMatch=codes.length?sql`or exists(select 1 from ${table("countries")} cc where cc.id=${applications.countryId} and cc.iso2 in (${sql.join(codes.map(code=>sql`${code}`),sql`, `)}))`:sql``;
        const financialMatch=options.financial?sql`or exists(select 1 from ${table("wallet_topup_requests")} topup where ${topupMatch} and topup.reference ilike ${pattern}) or exists(select 1 from ${table("wallet_transactions")} tx where ${txMatch} and tx.reference ilike ${pattern})`:sql``;
        conditions.push(sql`(${fold(sql`concat_ws(' ',${applications.reference},${applications.countryName},${applications.visaTypeName},${notifications.title},${notifications.type})`)} ilike ${pattern}
        or exists(select 1 from ${table("countries")} c where c.id=${applications.countryId} and ${fold(sql`concat_ws(' ',c.name,c.name_fr,c.name_ar,c.iso2)`)} ilike ${pattern})
        or exists(select 1 from ${table("applicants")} a where a.application_id=${applications.id} and ${fold(sql`coalesce(a.full_name,concat_ws(' ',a.first_name,a.last_name))`)} ilike ${pattern})
        or (${notifications.type} in ('MESSAGE_POSTED','DOCUMENT_REQUESTED','DOCUMENT_REJECTED') and ${fold(sql`${notifications.body}`)} ilike ${pattern})
        ${financialMatch} ${countryMatch})`);
      }
    }
  }

  // Group by the same Algiers calendar day before pagination. An actionable event stays independent.
  const groupKey=sql<string>`case when ${notifications.applicationId} is not null and ${notifications.type} not in ('APPLICATION_DECISION','APPLICATION_COMPLETED') and not (${actionCondition}) then 'case:' || ${notifications.applicationId}::text || ':' || to_char(${notifications.createdAt} at time zone 'Africa/Algiers','YYYY-MM-DD') else 'event:' || ${notifications.id}::text end`;
  let groupTotal:number|undefined;
  if(options.groupPage){
    const size=Math.max(3,Math.min(16,Math.floor(options.groupPage.size)));
    const page=Math.max(1,Math.min(5000,Math.floor(options.groupPage.page)));
    const keys=await reader.select({key:groupKey,total:sql<number>`(count(*) over ())::int`})
      .from(notifications).leftJoin(applications,eq(notifications.applicationId,applications.id))
      .where(and(...conditions)).groupBy(sql`1`)
      .orderBy(sql`max(${notifications.createdAt}) desc`,sql`max(${notifications.id}::text) desc`)
      .limit(size).offset((page-1)*size);
    if(keys.length===0)return [];
    groupTotal=keys[0]!.total;
    conditions.push(sql`${groupKey} in (${sql.join(keys.map(k=>sql`${k.key}`),sql`, `)})`);
  }
  const selection=reader
    .select({
      ...getTableColumns(notifications),
      actionRequired: options ? sql<boolean>`${actionCondition}` : sql<boolean>`false`,
      matchingTotal: groupTotal!==undefined?sql<number>`cast(${groupTotal} as integer)`:sql<number>`(count(*) over ())::int`,
      digestKey: groupKey,
      topupAmount: options?.financial ? sql<string|null>`(select topup.amount::text from ${table("wallet_topup_requests")} topup where topup.agency_id=${options.agencyId} and (topup.id=${notifications.topupRequestId} or (${notifications.type}='WALLET_TOPUP_DECIDED' and topup.reference=substring(${notifications.body} from '^Request (TOP-[0-9]{4}-[0-9]+) was '))) limit 1)` : sql<string|null>`null`,
      topupReference: options?.financial ? sql<string|null>`(select topup.reference from ${table("wallet_topup_requests")} topup where topup.agency_id=${options.agencyId} and (topup.id=${notifications.topupRequestId} or (${notifications.type}='WALLET_TOPUP_DECIDED' and topup.reference=substring(${notifications.body} from '^Request (TOP-[0-9]{4}-[0-9]+) was '))) limit 1)` : sql<string|null>`null`,
      topupCurrency: options?.financial ? sql<string|null>`(select topup.currency from ${table("wallet_topup_requests")} topup where topup.agency_id=${options.agencyId} and (topup.id=${notifications.topupRequestId} or (${notifications.type}='WALLET_TOPUP_DECIDED' and topup.reference=substring(${notifications.body} from '^Request (TOP-[0-9]{4}-[0-9]+) was '))) limit 1)` : sql<string|null>`null`,
      topupStatus: options.financial ? sql<string|null>`(select topup.status from ${table("wallet_topup_requests")} topup where topup.agency_id=${options.agencyId} and (topup.id=${notifications.topupRequestId} or (${notifications.type}='WALLET_TOPUP_DECIDED' and topup.reference=substring(${notifications.body} from '^Request (TOP-[0-9]{4}-[0-9]+) was '))) limit 1)` : sql<string|null>`null`,
      creditedAmount: options.financial ? sql<string|null>`(select tx.amount::text from ${table("wallet_topup_requests")} topup join ${table("wallet_transactions")} tx on tx.id=topup.wallet_transaction_id and tx.agency_id=topup.agency_id and tx.type='CREDIT' and tx.currency='DZD' where topup.agency_id=${options.agencyId} and (topup.id=${notifications.topupRequestId} or (${notifications.type}='WALLET_TOPUP_DECIDED' and topup.reference=substring(${notifications.body} from '^Request (TOP-[0-9]{4}-[0-9]+) was '))) limit 1)` : sql<string|null>`null`,
      ledgerAmount: options.financial ? sql<string|null>`(select tx.amount::text from ${table("wallet_transactions")} tx where tx.agency_id=${options.agencyId} and ${notifications.type}='WALLET_ADJUSTED' and tx.reference=substring(${notifications.body} from 'Reference (WLT-[0-9]{4}-[0-9]+)[.]$') and tx.currency='DZD' limit 1)` : sql<string|null>`null`,
      ledgerType: options.financial ? sql<string|null>`(select tx.type from ${table("wallet_transactions")} tx where tx.agency_id=${options.agencyId} and ${notifications.type}='WALLET_ADJUSTED' and tx.reference=substring(${notifications.body} from 'Reference (WLT-[0-9]{4}-[0-9]+)[.]$') limit 1)` : sql<string|null>`null`,
      ledgerReference: options.financial ? sql<string|null>`(select tx.reference from ${table("wallet_transactions")} tx where tx.agency_id=${options.agencyId} and ${notifications.type}='WALLET_ADJUSTED' and tx.reference=substring(${notifications.body} from 'Reference (WLT-[0-9]{4}-[0-9]+)[.]$') limit 1)` : sql<string|null>`null`,
      resolvedTopupId: options.financial ? sql<string|null>`(select topup.id::text from ${table("wallet_topup_requests")} topup where topup.agency_id=${options.agencyId} and (topup.id=${notifications.topupRequestId} or (${notifications.type}='WALLET_TOPUP_DECIDED' and topup.reference=substring(${notifications.body} from '^Request (TOP-[0-9]{4}-[0-9]+) was '))) limit 1)` : sql<string|null>`null`,
      ledgerDirection: options.financial ? sql<string|null>`(select case when tx.balance_after>tx.balance_before then 'in' when tx.balance_after<tx.balance_before then 'out' else null end from ${table("wallet_transactions")} tx where tx.agency_id=${options.agencyId} and ${notifications.type}='WALLET_ADJUSTED' and tx.reference=substring(${notifications.body} from 'Reference (WLT-[0-9]{4}-[0-9]+)[.]$') and tx.currency='DZD' limit 1)` : sql<string|null>`null`,
      ledgerId: options.financial ? sql<string|null>`(select tx.id::text from ${table("wallet_transactions")} tx where tx.agency_id=${options.agencyId} and ${notifications.type}='WALLET_ADJUSTED' and tx.reference=substring(${notifications.body} from 'Reference (WLT-[0-9]{4}-[0-9]+)[.]$') and tx.currency='DZD' limit 1)` : sql<string|null>`null`,
      decisionAvailable:options.detail?sql<boolean>`(${notifications.type} in ('APPLICATION_DECISION','APPLICATION_COMPLETED') and exists(select 1 from ${table("documents")} doc join ${table("document_types")} dt on dt.id=doc.document_type_id where doc.application_id=${applications.id} and dt.code in ('DECISION_VISA_APPROVAL','DECISION_REFUSAL_LETTER') and doc.status='ACCEPTED'))`:sql<boolean>`false`,
      requestCode: (options.detail||options.requestContext)?sql<string|null>`(select dt.code from ${table("document_requests")} requested join ${table("document_types")} dt on dt.id=requested.document_type_id where requested.id=${notifications.documentRequestId} and requested.application_id=${applications.id})`:sql<string|null>`null`,
      requestStatus: options.detail?sql<string|null>`(select requested.status from ${table("document_requests")} requested where requested.id=${notifications.documentRequestId} and requested.application_id=${applications.id})`:sql<string|null>`null`,
      requestName: (options.detail||options.requestContext)?sql<string|null>`(select dt.name from ${table("document_requests")} requested join ${table("document_types")} dt on dt.id=requested.document_type_id where requested.id=${notifications.documentRequestId} and requested.application_id=${applications.id})`:sql<string|null>`null`,
      requestNameFr: (options.detail||options.requestContext)?sql<string|null>`(select dt.name_fr from ${table("document_requests")} requested join ${table("document_types")} dt on dt.id=requested.document_type_id where requested.id=${notifications.documentRequestId} and requested.application_id=${applications.id})`:sql<string|null>`null`,
      requestNameAr: (options.detail||options.requestContext)?sql<string|null>`(select dt.name_ar from ${table("document_requests")} requested join ${table("document_types")} dt on dt.id=requested.document_type_id where requested.id=${notifications.documentRequestId} and requested.application_id=${applications.id})`:sql<string|null>`null`,
      beforeBalance:options.detail&&options.financial?sql<string|null>`(select tx.balance_before::text from ${table("wallet_transactions")} tx where ${txMatch} limit 1)`:sql<string|null>`null`,
      afterBalance:options.detail&&options.financial?sql<string|null>`(select tx.balance_after::text from ${table("wallet_transactions")} tx where ${txMatch} limit 1)`:sql<string|null>`null`,
      decisionNote:options.detail&&options.financial?sql<string|null>`(select topup.decision_note from ${table("wallet_topup_requests")} topup where ${topupMatch} and topup.status='REJECTED' limit 1)`:sql<string|null>`null`,
      currentStatusCode:options.detail?sql<string|null>`(select st.code from ${table("statuses")} st where st.id=${applications.statusId})`:sql<string|null>`null`,
      currentStatusName:options.detail?sql<string|null>`(select st.name from ${table("statuses")} st where st.id=${applications.statusId})`:sql<string|null>`null`,
      currentStatusFr:options.detail?sql<string|null>`(select st.name_fr from ${table("statuses")} st where st.id=${applications.statusId})`:sql<string|null>`null`,
      currentStatusAr:options.detail?sql<string|null>`(select st.name_ar from ${table("statuses")} st where st.id=${applications.statusId})`:sql<string|null>`null`,
      pendingDocumentCount:options.detail?sql<number|null>`case when ${applications.id} is not null then (select count(*)::int from ${table("document_requests")} req join ${table("applications")} app on app.id=req.application_id join ${table("statuses")} st on st.id=app.status_id where req.application_id=${applications.id} and app.agency_id=${options.agencyId} and req.status='OPEN' and not st.is_terminal) else null end`:sql<number|null>`null`,
      travellerName: sql<string | null>`coalesce(${hubEnabled()?sql`(select p.full_name from ${table("traveller_renewal_events")} e join ${table("traveller_profiles")} p on p.id=e.profile_id and p.agency_id=e.agency_id where e.notification_id=${notifications.id} and e.agency_id=${options.agencyId} and e.user_id=${userId} limit 1)`:sql`null`},(select coalesce(traveller.full_name, concat_ws(' ',traveller.first_name,traveller.last_name)) from ${table("applicants")} traveller where traveller.application_id = ${notifications.applicationId} limit 1))`,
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
    .orderBy(desc(notifications.createdAt),desc(notifications.id));
  // The agency workspace groups and filters notifications locally. Applying
  // a row limit here used to drop unresolved actions and older unread messages.
  if(options.groupPage||options.workspaceHistory)return selection;
  return selection.limit(Number.isFinite(limit)?Math.min(100,Math.max(1,Math.floor(limit))):50).offset(options?Math.max(0,Math.min(100000,Math.floor(options.offset??0))):0);
}
