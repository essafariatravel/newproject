import {and,desc,eq,isNotNull,lte,sql} from "drizzle-orm";
import {agencies,applications,auditLogs,walletTransactions} from "@/db/schema";
import {db} from "@/lib/db";
import {activeVisaOptions} from "@/lib/queries";
import {countryName} from "@/lib/country-names";
import {requireGrowthAccess} from "@/lib/agency-growth-access";
import {suspectedTestAccount,CAMPAIGN_EVENT} from "@/lib/agency-growth-v2";
import {GROWTH_ENTITY} from "@/lib/agency-growth";
import {MARKETING_ENTITY,PREFERENCE_EVENT,SUPPRESSION_EVENT,HISTORY_EVENT,SUPPRESSION_SYNC,emailFingerprint,preferenceState} from "@/lib/marketing-preferences";
import {parseContact,opportunities,campaignObservation,earliestReview,type Agency,type Product,type Usage} from "@/lib/marketing-intelligence";
import type {AuthUser} from "@/lib/types";

export async function marketingIntelligence(user:AuthUser,locale:"fr"|"en"|"ar",now:Date){
 requireGrowthAccess(user);
 const [directory,options,events,rawUsage,charges]=await Promise.all([
  db.select({id:agencies.id,name:agencies.legalName,trading:agencies.tradingName,email:agencies.email,status:agencies.status}).from(agencies),
  activeVisaOptions(),
  db.select({agencyId:auditLogs.agencyId,entityId:auditLogs.entityId,action:auditLogs.action,metadata:auditLogs.metadata,createdAt:auditLogs.createdAt}).from(auditLogs).where(
   sql`((${auditLogs.entity}=${MARKETING_ENTITY} AND ${auditLogs.action} IN (${PREFERENCE_EVENT},${SUPPRESSION_EVENT},${SUPPRESSION_SYNC},${HISTORY_EVENT})) OR (${auditLogs.entity}=${GROWTH_ENTITY} AND ${auditLogs.action} IN (${CAMPAIGN_EVENT},'AGENCY_GROWTH_OPT_OUT'))) `).orderBy(desc(auditLogs.createdAt),desc(auditLogs.id)),
  db.select({agencyId:applications.agencyId,productId:applications.visaTypeId,total:sql<number>`count(*)::int`,n30:sql<number>`count(*) filter(where ${applications.submittedAt} >= ${new Date(now.getTime()-30*86400000)})::int`,n90:sql<number>`count(*) filter(where ${applications.submittedAt} >= ${new Date(now.getTime()-90*86400000)})::int`,n180:sql<number>`count(*) filter(where ${applications.submittedAt} >= ${new Date(now.getTime()-180*86400000)})::int`,first:sql<Date>`min(${applications.submittedAt})`.mapWith(applications.submittedAt),last:sql<Date>`max(${applications.submittedAt})`.mapWith(applications.submittedAt)})
   .from(applications).innerJoin(agencies,eq(applications.agencyId,agencies.id)).where(and(eq(agencies.status,"ACTIVE"),isNotNull(applications.submittedAt),lte(applications.submittedAt,now))).groupBy(applications.agencyId,applications.visaTypeId),
  db.select({agencyId:applications.agencyId,productId:applications.visaTypeId,amount:sql<string>`sum(${walletTransactions.amount})::text`}).from(walletTransactions).innerJoin(applications,and(eq(walletTransactions.applicationId,applications.id),eq(walletTransactions.agencyId,applications.agencyId))).where(and(eq(walletTransactions.type,"APPLICATION_CHARGE"),eq(walletTransactions.currency,"DZD"),isNotNull(applications.submittedAt),sql`${walletTransactions.createdAt} >= ${new Date(now.getTime()-30*86400000)} AND ${walletTransactions.createdAt} <= ${now}`)).groupBy(applications.agencyId,applications.visaTypeId),
 ]);
 const hashes=new Map<string,number>();
 for(const a of directory){const h=emailFingerprint(a.email);if(h)hashes.set(h,(hashes.get(h)??0)+1)}
 const latest=new Map<string,Record<string,unknown>|null>(),suppressed=new Set<string>(),legacy=new Set<string>(),sync=new Map<string,Date>();
 for(const e of events){
  if(e.action===PREFERENCE_EVENT&&e.agencyId&&!latest.has(e.agencyId))latest.set(e.agencyId,e.metadata);
  if(e.action===SUPPRESSION_EVENT&&e.entityId)suppressed.add(e.entityId);
  if(e.action==="AGENCY_GROWTH_OPT_OUT"&&e.agencyId)legacy.add(e.agencyId);
  if(e.action===SUPPRESSION_SYNC&&e.entityId&&!sync.has(e.entityId)&&e.metadata?.completeAttested===true)sync.set(e.entityId,e.createdAt);
 }
 const accounts:Agency[]=directory.filter(a=>a.status==="ACTIVE"&&!suspectedTestAccount(a.name,a.trading)).map(a=>{
  const h=emailFingerprint(a.email),duplicate=!h||(hashes.get(h)??0)>1;
  const p=preferenceState(latest.get(a.id),a.email,legacy.has(a.id)||!!h&&suppressed.has(h));
  return {id:a.id,name:a.trading||a.name,status:duplicate?"review":p.status,frequency:duplicate?"none":p.frequency,destinations:p.destinations,duplicate};
 }).sort((a,b)=>a.name.localeCompare(b.name,locale)||a.id.localeCompare(b.id));
 const ids=new Set(accounts.map(a=>a.id));
 const products:Product[]=options.map(p=>({id:p.id,countryId:p.countryId,iso:p.countryIso2,country:countryName({name:p.countryName,iso2:p.countryIso2},locale),name:locale==="fr"?p.nameFr||p.name:locale==="ar"?p.nameAr||p.name:p.name}));
 const usage:Usage[]=rawUsage.flatMap(u=>ids.has(u.agencyId)&&u.first&&u.last?[{...u,first:u.first,last:u.last}]:[]);
 const contactMap=new Map<string,NonNullable<ReturnType<typeof parseContact>>>();
 for(const e of events){if(e.action!==HISTORY_EVENT&&e.action!==CAMPAIGN_EVENT)continue;const c=parseContact(e,now);if(c&&ids.has(c.agencyId)&&!contactMap.has(c.messageId))contactMap.set(c.messageId,c)}
 const contacts=[...contactMap.values()].sort((a,b)=>b.sentAt.getTime()-a.sentAt.getTime());
 const lastBy=new Map<string,Date>();
 for(const c of contacts)if(!lastBy.has(c.agencyId))lastBy.set(c.agencyId,c.sentAt);
 const suggestions=accounts.map(a=>({agency:a,last:lastBy.get(a.id)??null,next:earliestReview(a.frequency,lastBy.get(a.id)??null,now),choices:opportunities(a,products,usage,usage,now).slice(0,3)}));
 const performance=products.map(p=>{
  const rows=usage.filter(u=>u.productId===p.id);
  // Gross application charges only; no wallet topups, refunds, net revenue or causal attribution.
  const gross=charges.filter(c=>ids.has(c.agencyId)&&c.productId===p.id).reduce((sum,c)=>sum+Number(c.amount),0);
  return {product:p,accounts:rows.length,n30:rows.reduce((s,u)=>s+u.n30,0),n90:rows.reduce((s,u)=>s+u.n90,0),n180:rows.reduce((s,u)=>s+u.n180,0),total:rows.reduce((s,u)=>s+u.total,0),gross,observation:campaignObservation(contacts.filter(c=>c.productId===p.id),usage,now)};
 }).sort((a,b)=>a.accounts-b.accounts||a.product.name.localeCompare(b.product.name,locale));
 return {accounts,products,usage,contacts,suggestions,performance,observation:campaignObservation(contacts,usage,now),sync:["GMAIL","MAILSUITE"].map(source=>({source,at:sync.get(source)??null}))};
}
