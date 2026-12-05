import Link from "next/link";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { agencies, applications, auditLogs, users } from "@/db/schema";
import { db } from "@/lib/db";
import { adminPageUser } from "@/lib/page-auth";
import { requireGrowthAccess } from "@/lib/agency-growth-access";
import { getUiLocale } from "@/lib/ui-i18n";
import { growthCopy } from "@/lib/agency-growth-copy";
import { growthV3Copy } from "@/lib/agency-growth-v3-copy";
import { growthV2Copy } from "@/lib/agency-growth-v2-copy";
import { GROWTH_ENTITY, GROWTH_ROUTE, toGrowthDate, type GrowthEvent, type GrowthChannel } from "@/lib/agency-growth";
import { CAMPAIGN_EVENT, readImportedContact } from "@/lib/agency-growth-v2";
import { EmptyState, PageHeader } from "@/components/ui";
export const dynamic = "force-dynamic";

export default async function GrowthTimeline({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await adminPageUser(), locale = await getUiLocale(await searchParams), c = growthV2Copy[locale], t = growthCopy[locale], u = growthV3Copy[locale];
  try { requireGrowthAccess(user); } catch { return <EmptyState title={t.forbidden} />; }
  const { id } = await params;
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) return <EmptyState title={t.errors.unavailable} />;
  const [agency] = await db.select({ legalName: agencies.legalName, tradingName: agencies.tradingName, createdAt: agencies.createdAt }).from(agencies).where(eq(agencies.id, id));
  if (!agency) return <EmptyState title={t.errors.unavailable} />;
  const [activity, logins] = await Promise.all([
    db.select({ first:sql<Date|null>`min(${applications.submittedAt})`, last:sql<Date|null>`max(${applications.submittedAt})` }).from(applications).where(and(eq(applications.agencyId,id),isNotNull(applications.submittedAt))),
    db.select({ last:sql<Date|null>`max(${users.lastLoginAt})` }).from(users).where(eq(users.agencyId,id))
  ]);
  const rows = await db.select({ id: auditLogs.id, action: auditLogs.action, agencyId: auditLogs.agencyId, createdAt: auditLogs.createdAt, metadata: auditLogs.metadata })
    .from(auditLogs).where(and(eq(auditLogs.entity, GROWTH_ENTITY), eq(auditLogs.agencyId, id))).orderBy(desc(auditLogs.createdAt)).limit(100);
  const entries = rows.map(r => ({ ...r, occurred: readImportedContact(r)?.sentAt ?? r.createdAt })).sort((a,b) => b.occurred.getTime() - a.occurred.getTime());
  const df = new Intl.DateTimeFormat(locale, {dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Algiers"});
  const first=toGrowthDate(activity[0]?.first), last=toGrowthDate(activity[0]?.last);
  const accountEvents=[{label:u.registered,date:toGrowthDate(agency.createdAt)},{label:u.firstSubmission,date:first},{label:u.lastSubmission,date:last&&first?.getTime()!==last.getTime()?last:null},{label:u.lastLogin,date:toGrowthDate(logins[0]?.last)}].filter(e=>e.date!==null).sort((a,b)=>b.date!.getTime()-a.date!.getTime());
  return <><Link className="mb-4 inline-block text-sm underline" href={GROWTH_ROUTE+"?lang="+locale}>{c.back}</Link>
    <PageHeader title={c.historyTitle} subtitle={agency.tradingName || agency.legalName} />
    <h2 className="mb-2 text-base font-semibold text-navy-900">{u.activityHistory}</h2>
    <ol className="mb-6 max-w-3xl divide-y divide-slate-200 border-b border-line">{accountEvents.map(e=><li key={e.label} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><span>{e.label}</span><time dateTime={e.date!.toISOString()} className="tabular-nums">{df.format(e.date!)}</time></li>)}</ol>
    <h2 className="mb-2 text-base font-semibold text-navy-900">{u.communicationHistory}</h2>
    {entries.length === 0 ? <EmptyState title={c.noHistory} /> : <ol className="max-w-3xl divide-y divide-slate-200">
      {entries.map(e => <li className="flex gap-5 py-4" key={e.id}>
        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-gold-600" aria-hidden />
        <div className="min-w-0 flex-1"><p className="font-semibold text-navy-900">{e.action === CAMPAIGN_EVENT ? c.historical : t.events[e.action as GrowthEvent] ?? e.action}</p>
        <p className="mt-1 text-sm text-slate-600">{e.action === CAMPAIGN_EVENT ? c.campaign : c.manual} · {t.channels[e.metadata?.channel as GrowthChannel] ?? "—"}</p>
        <p className="mt-1 text-xs text-slate-500">{c.recorded} {df.format(e.createdAt)}</p></div>
        <time className="shrink-0 text-sm tabular-nums" dateTime={e.occurred.toISOString()}>{df.format(e.occurred)}</time>
      </li>)}
    </ol>}
  </>;
}
