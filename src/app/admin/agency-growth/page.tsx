import Link from "next/link";
import { adminPageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { getUiLocale } from "@/lib/ui-i18n";
import { flashFrom } from "@/lib/action-helpers";
import { EmptyState, Flash, PageHeader, TableWrap, Tabs } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { recordAgencyGrowthAction } from "@/app/actions/agency-growth";
import { loadAgencyGrowth } from "@/lib/agency-growth-data";
import { growthCopy } from "@/lib/agency-growth-copy";
import { growthV2Copy } from "@/lib/agency-growth-v2-copy";
import { CampaignImport } from "@/components/agency-growth-campaign-import";
import { growthWritesAllowed } from "@/lib/agency-growth-access";
import { CAMPAIGN_EXPECTED } from "@/lib/agency-growth-v2";
import {
  ACQUISITION_TARGET, canAccessGrowth, GROWTH_CHANNELS, GROWTH_EVENTS, GROWTH_ROUTE,
  GROWTH_STAGES, growthPage, parseGrowthPageSize, parseGrowthStage, type GrowthStage,
} from "@/lib/agency-growth";

export const dynamic = "force-dynamic";

const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default async function AgencyGrowthPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await adminPageUser();
  const locale = await getUiLocale(sp);
  const c = growthCopy[locale], v = growthV2Copy[locale];
  const writable = growthWritesAllowed();
  if (!canAccessGrowth(user) || !hasPermission(user, "agencies.manage") ||
      !hasPermission(user, "registrations.view") || !hasPermission(user, "reports.view")) {
    return <><PageHeader title={c.title} /><EmptyState title={c.forbidden} /></>;
  }
  const now = new Date();
  const { accounts: realAccounts, registrations: realRegistrations, flaggedAccounts, flaggedRegistrations, summary, campaign } = await loadAgencyGrowth(user, now);
  const flagged = sp.flagged === "1";
  const accounts = flagged ? flaggedAccounts : realAccounts, registrations = flagged ? flaggedRegistrations : realRegistrations;
  const flagCount = flaggedAccounts.length + flaggedRegistrations.length;
  const sort = sp.sort === "name" ? "name" : "priority";
  const selected = parseGrowthStage(sp.stage);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 120) : "";
  const size = parseGrowthPageSize(sp.size);
  const counts = Object.fromEntries(GROWTH_STAGES.map((stage) => [
    stage, stage === "acquisition" ? registrations.length : accounts.filter((a) => a.stage === stage).length,
  ])) as Record<GrowthStage, number>;
  const rows = [
    ...registrations.map((r) => ({ ...r, kind: "registration" as const, stage: "acquisition" as const })),
    ...accounts.map((a) => ({ ...a, kind: "agency" as const })),
  ];
  const needle = normalize(q);
  const filtered = rows.filter((r) => (selected === "all" || r.stage === selected)
    && (!needle || normalize([r.name, r.legalName, r.city ?? ""].join(" ")).includes(needle)));
  filtered.sort((a,b) => (sort === "priority" ? b.priority - a.priority : 0) || a.name.localeCompare(b.name, locale));
  const page = growthPage(sp.page, filtered.length, size);
  const visible = filtered.slice((page - 1) * size, page * size);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const number = (n: number) => new Intl.NumberFormat(locale).format(n);
  const df = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Algiers" });
  const date = (d: Date | null) => d ? df.format(d) : "—";
  const href = (stage: GrowthStage | "all", p = 1) => {
    const params = new URLSearchParams({ stage, size: String(size), page: String(p), lang: locale, sort, ...(flagged ? { flagged: "1" } : {}) });
    if (q) params.set("q", q);
    return GROWTH_ROUTE + "?" + params.toString();
  };
  const conversion = summary.active ? Math.round(summary.converted / summary.active * 1000) / 10 : 0;
  const ratio = Math.min(100, summary.active / ACQUISITION_TARGET * 100);

  return <>
    <PageHeader title={c.title} subtitle={c.subtitle} />
    <Flash {...flashFrom(sp)} />
    <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">{v.cockpit}</h2>
    <section className="mb-5 grid grid-cols-2 gap-x-6 gap-y-5 border-b border-line pb-5 lg:grid-cols-4">
      <div>
        <p className="text-sm text-slate-600">{c.active}</p>
        <p className="mt-2 text-4xl font-semibold tracking-tight text-navy-900 tabular-nums">{number(summary.active)}</p>
        <p className="mt-2 text-xs text-slate-600">{c.objective}</p>
        <div className="mt-2 h-1.5 max-w-44 overflow-hidden rounded-full bg-ivory-200"><div className="h-full rounded-full bg-gold-600" style={{ width: ratio + "%" }} /></div>
      </div>
      <div>
        <p className="text-sm text-slate-600">{c.converted}</p>
        <p className="mt-2 text-4xl font-semibold tracking-tight text-navy-900 tabular-nums">{number(summary.converted)}</p>
        <p className="mt-2 text-xs text-slate-600">{summary.active ? new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(conversion / 100) : "—"}</p>
      </div>
      <div><p className="text-sm text-slate-600">{c.first30}</p><p className="mt-2 text-4xl font-semibold text-navy-900 tabular-nums">{number(summary.first30)}</p></div>
      <div><p className="text-sm text-slate-600">{c.repeat}</p><p className="mt-2 text-4xl font-semibold text-navy-900 tabular-nums">{number(summary.repeat)}</p></div>
    </section>
    <section className="mb-6 flex flex-wrap gap-x-8 gap-y-4 border-b border-line pb-5">
      {([
        [c.registrations30, summary.received30], [c.approved30, summary.approved30],
        [c.contacts, summary.loggedContacts], [c.replies, summary.loggedReplies], [c.optOut, summary.suppressed],
      ] as const).map(([label, value]) => <div key={label}><p className="text-xs text-slate-600">{label}</p><p className="mt-1 text-lg font-semibold text-navy-900 tabular-nums">{number(value)}</p></div>)}
      <p className="w-full text-xs leading-relaxed text-slate-500">{v.filtered} · {v.flags}: {number(flagCount)}</p>
    </section>

    <section className="mb-6 border-b border-line pb-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg font-semibold tracking-tight text-navy-900">{v.campaign}</h2><span className="text-xs text-slate-500">{number(campaign.imported)} / {number(CAMPAIGN_EXPECTED)}</span></div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
        {([[v.sent,CAMPAIGN_EXPECTED],[v.imported,campaign.imported],[v.eligible,campaign.eligible],[v.observed,campaign.observed]] as const).map(([label,n])=><div key={label}><p className="text-xs text-slate-600">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums text-navy-900">{number(n)}</p></div>)}
      </div>
      <div className="mt-3 h-1.5 max-w-xl overflow-hidden rounded-full bg-ivory-200"><div className="h-full bg-gold-600" style={{width:Math.min(100,campaign.imported/CAMPAIGN_EXPECTED*100)+"%"}} /></div>
      {campaign.imported > 0 ? <><div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 text-sm">
        {([[v.seven,campaign.after7],[v.thirty,campaign.after30],[v.prior,campaign.preexisting],[v.unknown,campaign.unknown]] as const).map(([label,n])=><span key={label}>{label} <strong className="ms-1 tabular-nums">{number(n)}</strong></span>)}
        <span>{v.mature} <strong className="ms-1 tabular-nums">{number(campaign.mature7)} / {number(campaign.mature30)}</strong></span>
      </div><p className="mt-2 text-sm font-medium">{v.observed}: {campaign.eligible ? new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:1}).format(campaign.observed/campaign.eligible) : "—"}</p></> : <p className="mt-3 text-sm text-slate-600">{v.noCampaign}</p>}
      <p className="mt-3 max-w-4xl text-xs leading-relaxed text-slate-500">{v.scope}</p>
      {user.role === "SUPER_ADMIN" && <CampaignImport copy={v} writable={writable} />}
    </section>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold tracking-tight text-navy-900">{flagged ? v.flags : v.attention}</h2>
      <Link className="text-sm font-medium underline" href={GROWTH_ROUTE+"?lang="+locale+(flagged?"":"&flagged=1")}>{flagged ? v.hideFlags : v.flags+" ("+number(flagCount)+")"}</Link>
    </div>
    <Tabs current={selected} tabs={[
      { id: "all", label: c.all + " (" + number(rows.length) + ")", href: href("all") },
      ...GROWTH_STAGES.map((stage) => ({ id: stage, label: c.stages[stage] + " (" + number(counts[stage]) + ")", href: href(stage) })),
    ]} />

    <form action={GROWTH_ROUTE} method="get" className="mb-4 flex flex-wrap items-end gap-3">
      <input type="hidden" name="stage" value={selected} />
      <input type="hidden" name="lang" value={locale} />
      {flagged && <input type="hidden" name="flagged" value="1" />}
      <div className="w-full min-w-0 sm:w-80"><label className="label" htmlFor="growth-q">{c.search}</label><input id="growth-q" name="q" className="input w-full" defaultValue={q} maxLength={120} /></div>
      <div><label className="label" htmlFor="growth-size">{c.size}</label><select id="growth-size" name="size" className="input" defaultValue={size}>{[20, 50, 100].map((s) => <option key={s} value={s}>{number(s)}</option>)}</select></div>
      <div><label className="label" htmlFor="growth-sort">{v.sort}</label><select id="growth-sort" name="sort" className="input" defaultValue={sort}><option value="priority">{v.priorityOrder}</option><option value="name">{v.nameOrder}</option></select></div>
      <button type="submit" className="btn-secondary">{c.filter}</button>
    </form>
    <p className="mb-4 max-w-5xl text-xs leading-relaxed text-slate-600">{v.scoreHelp} {c.reviewConsent} {!writable ? v.noWrite : ""}</p>

    {visible.length === 0 ? <EmptyState title={c.empty} /> : <TableWrap>
      <thead className="border-b border-slate-100 bg-ivory-50/60">
        <tr>{[c.agency, c.stage, v.priority, c.submitted, c.activity, c.followup, c.next].map((label) => <th key={label} className="th">{label}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {visible.map((row) => <tr key={row.kind + row.id}>
          <td className="td min-w-40">
            <Link className="font-semibold text-navy-900 hover:underline" href={row.kind === "registration" ? "/admin/registrations/" + row.id : "/admin/agencies/" + row.id}>{row.name}</Link>
            {row.city ? <p className="mt-1 text-xs text-slate-500">{row.city}</p> : null}
            {row.suspectedTest && <p className="mt-1 text-xs font-medium text-amber-700">{v.flagged}</p>}
          </td>
          <td className="td whitespace-nowrap"><span className="inline-flex items-center gap-2"><span aria-hidden className={"h-2 w-2 rounded-full " + (row.stage === "reactivation" || row.stage === "review" ? "bg-amber-500" : "bg-navy-700")} />{c.stages[row.stage]}</span></td>
          <td className="td whitespace-nowrap"><span className="font-semibold tabular-nums">{row.suspectedTest ? "—" : number(row.priority)}</span>{!row.suspectedTest && <div className="mt-1 h-1 w-12 rounded-full bg-ivory-200"><div className="h-full rounded-full bg-gold-600" style={{width:row.priority+"%"}}/></div>}</td>
          {row.kind === "registration" ? <>
            <td className="td">—</td>
            <td className="td whitespace-nowrap"><p className="text-xs text-slate-500">{c.registered}</p>{date(row.createdAt)}</td>
            <td className="td">{c.status[row.status as keyof typeof c.status] ?? row.status}</td>
            <td className="td"><Link className="font-medium hover:underline" href={"/admin/registrations/" + row.id}>{c.actions.registration}</Link></td>
          </> : <>
            <td className="td whitespace-nowrap"><p className="font-semibold tabular-nums">{number(row.submitted)}</p>{row.firstSubmitted ? <p className="mt-1 text-xs text-slate-500">{c.first} : {date(row.firstSubmitted)}</p> : null}</td>
            <td className="td whitespace-nowrap"><p className="text-xs text-slate-500">{c.lastSubmission}</p>{date(row.lastSubmitted)}<p className="mt-2 text-xs text-slate-500">{c.login}</p>{date(row.lastLogin)}</td>
            <td className="td whitespace-nowrap">
              {row.suppressed ? <p className="mb-1 font-medium text-red-700">{c.actions.blocked}</p> : null}
              {row.lastContact ? <p className="text-xs">{c.contact} : {date(row.lastContact)}</p> : <p className="text-xs text-slate-500">{c.noHistory}</p>}
              {row.lastResponse ? <p className="mt-1 text-xs">{c.response} : {date(row.lastResponse)}</p> : null}
              {row.campaignContact && <p className="mt-1 text-xs text-slate-600">{v.campaignContact}: {date(row.campaignContact)}</p>}
              <Link className="mt-2 inline-block text-xs underline" href={GROWTH_ROUTE+"/history/"+row.id+"?lang="+locale}>{v.timeline}</Link>
            </td>
            <td className="td min-w-52">
              <p className="text-sm font-medium text-navy-900">{c.actions[row.action]}</p>
              {writable && !row.suspectedTest && <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-slate-600 underline">{c.journal}</summary>
                <form action={recordAgencyGrowthAction} className="mt-3 space-y-2">
                  <input type="hidden" name="agencyId" value={row.id} />
                  <label className="label" htmlFor={"growth-event-" + row.id}>{c.event}</label>
                  <select id={"growth-event-" + row.id} name="event" className="input w-full" required>
                    {GROWTH_EVENTS.filter((event) => (event !== "AGENCY_GROWTH_CONTACT" || row.canLogContact)
                      && (event !== "AGENCY_GROWTH_OPT_OUT" || !row.suppressed)).map((event) => <option key={event} value={event}>{c.events[event]}</option>)}
                  </select>
                  <label className="label" htmlFor={"growth-channel-" + row.id}>{c.channel}</label>
                  <select id={"growth-channel-" + row.id} name="channel" className="input w-full" required>{GROWTH_CHANNELS.map((channel) => <option key={channel} value={channel}>{c.channels[channel]}</option>)}</select>
                  <SubmitButton className="btn-secondary w-full">{c.save}</SubmitButton>
                </form>
              </details>}
            </td>
          </>}
        </tr>)}
      </tbody>
    </TableWrap>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-slate-600 tabular-nums">{number(visible.length)} / {number(filtered.length)}</span>
      <nav className="flex items-center gap-3" aria-label={c.size}>
        {page > 1 ? <Link className="btn-secondary" href={href(selected, page - 1)}>{c.previous}</Link> : null}
        <span className="tabular-nums">{number(page)} / {number(pages)}</span>
        {page < pages ? <Link className="btn-secondary" href={href(selected, page + 1)}>{c.nextPage}</Link> : null}
      </nav>
    </div>
    <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-slate-500">{c.definitions}</p>
  </>;
}
