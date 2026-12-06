import { and, eq, isNotNull, lte, sql } from "drizzle-orm";
import { applications, agencies, statuses, walletTransactions, applicationPriceAdjustments } from "@/db/schema";
import { db } from "@/lib/db";
import { requireGrowthAccess } from "@/lib/agency-growth-access";
import { loadAgencyGrowth } from "@/lib/agency-growth-data";
import { growthMetrics, isEligible, type FinancialCandidate } from "./growth-2027";
import type { AuthUser } from "@/lib/types";
export async function loadGrowth2027(user:AuthUser,now:Date){
 requireGrowthAccess(user);
 const network=await loadAgencyGrowth(user,now);
 // Match the existing cancellation workflow's accounting equation. A refund of
 // any kind is excluded from commercial eligibility, even if partially paid.
 const ledger=db.select({
  id:walletTransactions.applicationId,
  charges:sql<number>`count(*) filter(where ${walletTransactions.type}='APPLICATION_CHARGE')::int`.as("growth_charges"),
  invalid:sql<number>`count(*) filter(where ${walletTransactions.currency}<>'DZD' or ${walletTransactions.agencyId}<>${applications.agencyId} or ${walletTransactions.type} not in ('APPLICATION_CHARGE','COMMERCIAL_SURCHARGE','COMMERCIAL_DISCOUNT'))::int`.as("growth_invalid"),
  net:sql<string>`coalesce(sum(case when ${walletTransactions.type} in ('APPLICATION_CHARGE','COMMERCIAL_SURCHARGE') then ${walletTransactions.amount} when ${walletTransactions.type}='COMMERCIAL_DISCOUNT' then -${walletTransactions.amount} else 0 end),0)::text`.as("growth_net"),
 }).from(walletTransactions).innerJoin(applications,eq(applications.id,walletTransactions.applicationId)).groupBy(walletTransactions.applicationId).as("growth_ledger");
 const refunds=db.select({id:applicationPriceAdjustments.applicationId,total:sql<number>`count(*)::int`.as("growth_refunds")}).from(applicationPriceAdjustments).where(eq(applicationPriceAdjustments.type,"REFUND")).groupBy(applicationPriceAdjustments.applicationId).as("growth_refund");
 const rows=await db.select({
  id:applications.id,agencyId:applications.agencyId,countryId:applications.countryId,productId:applications.visaTypeId,
  submittedAt:applications.submittedAt,net:applications.effectivePrice,currency:applications.submittedCurrency,statusCode:statuses.code,draft:statuses.isDraft,
  charges:sql<number>`coalesce(${ledger.charges},0)::int`,invalid:sql<number>`coalesce(${ledger.invalid},0)::int`,ledgerNet:sql<string>`coalesce(${ledger.net},'0')`,refunds:sql<number>`coalesce(${refunds.total},0)::int`
 }).from(applications).innerJoin(agencies,eq(agencies.id,applications.agencyId)).innerJoin(statuses,eq(statuses.id,applications.statusId)).leftJoin(ledger,eq(ledger.id,applications.id)).leftJoin(refunds,eq(refunds.id,applications.id))
 .where(and(eq(agencies.status,"ACTIVE"),isNotNull(applications.submittedAt),lte(applications.submittedAt,now)));
 const ids=new Set(network.accounts.map(a=>a.id));
 const candidates:FinancialCandidate[]=rows.flatMap(r=>ids.has(r.agencyId)&&r.submittedAt?[{...r,submittedAt:r.submittedAt,net:r.net??"",cancelled:r.statusCode==="CANCELLED"}]:[]);
 const orders=candidates.filter(r=>isEligible(r,now));
 return {metrics:growthMetrics(network.accounts,orders,now),excluded:candidates.length-orders.length,pending:network.registrations.length};
}
