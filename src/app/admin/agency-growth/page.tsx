import { journeyOwner, journeyRoute } from "@/lib/agency-journey-profile";
import { journeyCopy } from "@/lib/agency-journey-copy";
import Link from "next/link";
import {marketingCopy} from "@/lib/marketing-preferences-copy";
import {intelligenceCopy} from "@/lib/marketing-intelligence-copy";
import { adminPageUser } from "@/lib/page-auth";
import { hasPermission } from "@/lib/rbac";
import { getUiLocale } from "@/lib/ui-i18n";
import { flashFrom } from "@/lib/action-helpers";
import { EmptyState, Flash, PageHeader, Tabs } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { recordAgencyGrowthAction } from "@/app/actions/agency-growth";
import { loadAgencyGrowth } from "@/lib/agency-growth-data";
import { growthCopy } from "@/lib/agency-growth-copy";
import { growthV2Copy } from "@/lib/agency-growth-v2-copy";
import { CampaignImport } from "@/components/agency-growth-campaign-import";
import { growthWritesAllowed } from "@/lib/agency-growth-access";
import { CAMPAIGN_EXPECTED } from "@/lib/agency-growth-v2";
import { campaignDisplay, growthQueue, growthSort, growthView, sortGrowthRows, GROWTH_QUEUES, type GrowthView } from "@/lib/agency-growth-v3";
import { growthV3Copy } from "@/lib/agency-growth-v3-copy";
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
  const c = growthCopy[locale], v = growthV2Copy[locale], u = growthV3Copy[locale];
  const writable = growthWritesAllowed();
  if (!canAccessGrowth(user) || !hasPermission(user, "agencies.manage") ||
      !hasPermission(user, "registrations.view") || !hasPermission(user, "reports.view")) {
    return <><PageHeader title={c.title} /><EmptyState title={c.forbidden} /></>;
  }
  const now = new Date();
  const { accounts: realAccounts, registrations: realRegistrations, flaggedAccounts, flaggedRegistrations, summary, campaign } = await loadAgencyGrowth(user, now);
  const view = growthView(sp.view, sp.flagged), flagged = view === "quality";
  const queue = flagged ? "all" : growthQueue(sp.queue);
  const accounts = flagged ? flaggedAccounts : realAccounts, registrations = flagged ? flaggedRegistrations : realRegistrations;
  const flagCount = flaggedAccounts.length + flaggedRegistrations.length;
  const sort = growthSort(sp.sort);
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
  const filtered = sortGrowthRows(rows.filter((r) => (selected === "all" || r.stage === selected) && (queue === "all" || r.queue === queue)
    && (!needle || normalize([r.name, r.legalName, r.city ?? ""].join(" ")).includes(needle))), sort, locale);
  const page = growthPage(sp.page, filtered.length, size);
  const visible = filtered.slice((page - 1) * size, page * size);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const number = (n: number) => new Intl.NumberFormat(locale).format(n);
  const df = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Algiers" });
  const date = (d: Date | null) => d ? df.format(d) : "—";
  const href = (stage: GrowthStage | "all", p = 1) => {
    const params = new URLSearchParams({ stage, size: String(size), page: String(p), lang: locale, sort, view, queue });
    if (q) params.set("q", q);
    return GROWTH_ROUTE + "?" + params.toString();
  };
  const conversion = summary.active ? Math.round(summary.converted / summary.active * 1000) / 10 : 0;
  const ratio = Math.min(100, summary.active / ACQUISITION_TARGET * 100);

  const viewHref = (target: GrowthView) => GROWTH_ROUTE + "?" + new URLSearchParams({view:target,lang:locale});
  const queueCounts = {all:rows.length,attention:rows.filter(r=>r.queue==="attention").length,waiting:rows.filter(r=>r.queue==="waiting").length,suppressed:rows.filter(r=>r.queue==="suppressed").length};
  const queueLabel = {all:u.allQueue,attention:u.ready,waiting:u.waiting,suppressed:u.suppressed};
  const campaignState = campaignDisplay(campaign.imported,campaign.eligible,campaign.observed);
  return <>
    <PageHeader title={c.title} subtitle={u.workspace+" · "+(writable?u.liveLabel:u.previewLabel)} />
    <Flash {...flashFrom(sp)} />
    <div className="mb-3 flex flex-wrap justify-end gap-5">
      {journeyOwner(user) && <Link prefetch={false} className="text-sm font-medium underline" href={journeyRoute + "?lang=" + locale}>{journeyCopy[locale].queue}</Link>}
      <Link className="text-sm font-medium underline" href="/admin/agency-growth/2027">Marketing &amp; Growth OS 2027 →</Link><Link className="text-sm font-medium underline" href="/admin/agency-growth/studio">Campaign Studio V3 →</Link><Link className="text-sm font-medium underline" href="/admin/agency-growth/intelligence">{intelligenceCopy[locale].title} →</Link><Link className="text-sm font-medium underline" href="/admin/agency-growth/marketing">{marketingCopy[locale].admin} →</Link></div>
    <Tabs current={view} tabs={[{id:"network",label:u.network,href:viewHref("network")},{id:"campaign",label:u.campaigns,href:viewHref("campaign")},{id:"quality",label:u.quality+" ("+number(flagCount)+")",href:viewHref("quality")}]} />
    {view === "network" && <>
    <h2 className="sr-only">{v.cockpit}</h2>
    <section className="mb-4 grid grid-cols-2 gap-x-5 gap-y-4 border-b border-line pb-4 lg:grid-cols-4">
      <div>
        <p className="text-sm text-slate-600">{c.active}</p>
        <p className="mt-2 text-3xl font-semibold tracking-tight text-navy-900 tabular-nums">{number(summary.active)}</p>
        <p className="mt-1 text-xs text-slate-600" title={u.targetNote}>{c.objective} · {summary.active >= ACQUISITION_TARGET ? u.targetReached : number(ACQUISITION_TARGET-summary.active)+" "+u.targetRemaining.toLowerCase()}</p>
        <div className="mt-2 h-1.5 max-w-44 overflow-hidden rounded-full bg-ivory-200"><div className="h-full rounded-full bg-gold-600" style={{ width: ratio + "%" }} /></div>
      </div>
      <div>
        <p className="text-sm text-slate-600">{c.converted}</p>
        <p className="mt-2 text-3xl font-semibold tracking-tight text-navy-900 tabular-nums">{number(summary.converted)}</p>
        <p className="mt-2 text-xs text-slate-600">{summary.active ? new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(conversion / 100) : "—"}</p>
      </div>
      <div><p className="text-sm text-slate-600">{c.first30}</p><p className="mt-2 text-3xl font-semibold text-navy-900 tabular-nums">{number(summary.first30)}</p></div>
      <div><p className="text-sm text-slate-600">{c.repeat}</p><p className="mt-2 text-3xl font-semibold text-navy-900 tabular-nums">{number(summary.repeat)}</p></div>
    </section>
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
      {([["attention",u.ready,u.readyNote],["waiting",u.waiting,u.waitingNote],["suppressed",u.suppressed,u.suppressedNote]] as const).map(([key,label,note]) =>
        <Link key={key} href={GROWTH_ROUTE+"?"+new URLSearchParams({lang:locale,view:"network",queue:key})} aria-current={queue===key?"page":undefined}
          className={"flex min-w-0 items-center justify-between gap-3 rounded-md border px-4 py-3 transition-colors "+(queue===key?"border-gold-600 bg-ivory-50":"border-line hover:border-slate-400")}>
          <div><p className="text-sm font-semibold text-navy-900">{label}</p><p className="mt-1 text-xs text-slate-500">{note}</p></div>
          <span className="text-2xl font-semibold tabular-nums text-navy-900">{number(queueCounts[key])}</span>
        </Link>)}
    </div>
    <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line pb-3 text-xs text-slate-600">
      {([[c.registrations30,summary.received30],[c.approved30,summary.approved30],[c.contacts,summary.loggedContacts],[c.replies,summary.loggedReplies]] as const).map(([label,n])=><span key={label}>{label}: <strong className="ms-1 tabular-nums text-navy-900">{number(n)}</strong></span>)}
      <Link className="ms-auto font-medium text-navy-900 underline" href={viewHref("campaign")}>{u.goCampaign} · {number(campaign.imported)}/{number(CAMPAIGN_EXPECTED)}</Link>
    </div>
    </>}
    {view === "campaign" && <section className="max-w-5xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl font-semibold tracking-tight text-navy-900">{v.campaign}</h2><p className="mt-1 text-sm text-slate-600">{u.importScope}</p></div>
        <span className="text-xs font-medium text-slate-600">{campaignState.pending>0?u.noImport:v.done}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 border-b border-line pb-5 md:grid-cols-4">
        {([[v.sent,CAMPAIGN_EXPECTED],[v.imported,campaign.imported],[v.eligible,campaignState.measurable?campaign.eligible:null],[v.observed,campaignState.measurable?campaign.observed:null]] as const).map(([label,n])=><div key={label}><p className="text-sm text-slate-600">{label}</p><p className="mt-2 text-3xl font-semibold tabular-nums text-navy-900">{n===null?"—":number(n)}</p></div>)}
      </div>
      <div className="py-5">
        <div className="flex flex-wrap justify-between gap-2 text-sm"><span>{u.pendingImport}</span><strong className="tabular-nums">{number(campaignState.pending)}</strong></div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ivory-200"><div className="h-full bg-gold-600" style={{width:Math.min(100,campaign.imported/CAMPAIGN_EXPECTED*100)+"%"}} /></div>
        {campaignState.pending>0&&<p className="mt-3 max-w-3xl text-sm text-slate-600">{u.campaignNote}</p>}
      </div>
      {campaignState.measurable ? <div className="grid grid-cols-2 gap-4 border-y border-line py-4 md:grid-cols-4">
        {([[v.seven,campaign.after7],[v.thirty,campaign.after30],[v.prior,campaign.preexisting],[v.unknown,campaign.unknown]] as const).map(([label,n])=><div key={label}><p className="text-xs text-slate-600">{label}</p><strong className="mt-1 block text-xl tabular-nums">{number(n)}</strong></div>)}
        <p className="col-span-full text-sm">{v.mature}: <strong className="tabular-nums">{number(campaign.mature7)} / {number(campaign.mature30)}</strong></p>
        <p className="col-span-full text-sm">{u.observedRate}: <strong>{campaignState.rate===null?"—":new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:1}).format(campaignState.rate)}</strong></p>
      </div>:<p className="border-y border-line py-4 text-sm text-slate-600">{u.unmeasured} · {v.noCampaign}</p>}
      <p className="mt-3 max-w-3xl text-xs leading-relaxed text-slate-500">{v.scope}</p>
      {user.role==="SUPER_ADMIN"&&<CampaignImport copy={v} writable={writable} />}
    </section>}
    {view !== "campaign" && <>
    {flagged && <section className="mb-4 border-b border-line pb-4">
      <p className="mb-3 max-w-3xl text-sm text-slate-600">{u.qualityNote}</p>
      <div className="flex flex-wrap gap-x-10 gap-y-3">
        {([[u.qualityLabel,flagCount],[u.accountFlags,flaggedAccounts.length],[u.registrationFlags,flaggedRegistrations.length]] as const).map(([label,n])=><div key={label}><p className="text-xs text-slate-600">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{number(n)}</p></div>)}
      </div>
    </section>}
    <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-base font-semibold text-navy-900">{flagged?u.qualityLabel:u.pipeline}</h2>
      <span className="text-xs tabular-nums text-slate-500">{number(filtered.length)} {u.records.toLowerCase()}</span>
    </div>
    <Tabs current={selected} tabs={[
      { id: "all", label: c.all + " (" + number(rows.length) + ")", href: href("all") },
      ...GROWTH_STAGES.map((stage) => ({ id: stage, label: c.stages[stage] + " (" + number(counts[stage]) + ")", href: href(stage) })),
    ]} />

    <form action={GROWTH_ROUTE} method="get" className="mb-3 flex flex-wrap items-end gap-3">
      <input type="hidden" name="stage" value={selected} />
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="view" value={view} />
      <div className="w-full min-w-0 sm:w-80"><label className="label" htmlFor="growth-q">{c.search}</label><input id="growth-q" name="q" type="search" placeholder={c.search} className="input w-full" defaultValue={q} maxLength={120} /></div>
      <div><label className="label" htmlFor="growth-size">{c.size}</label><select id="growth-size" name="size" className="input" defaultValue={size}>{[20, 50, 100].map((s) => <option key={s} value={s}>{number(s)}</option>)}</select></div>
      <div><label className="label" htmlFor="growth-sort">{v.sort}</label><select id="growth-sort" name="sort" className="input" defaultValue={sort}><option value="priority">{v.priorityOrder}</option><option value="name">{v.nameOrder}</option><option value="activity">{u.activitySort}</option></select></div>
      {!flagged&&<div><label className="label" htmlFor="growth-queue">{u.queue}</label><select id="growth-queue" name="queue" className="input" defaultValue={queue}>{GROWTH_QUEUES.map(k=><option key={k} value={k}>{queueLabel[k]}</option>)}</select></div>}
      <button type="submit" className="btn-secondary">{c.filter}</button>
      {(q||selected!=="all"||queue!=="all"||sort!=="priority")&&<Link className="py-2 text-sm underline" href={viewHref(view)}>{u.reset}</Link>}
    </form>
    <details className="mb-3 text-xs text-slate-600"><summary className="cursor-pointer">{u.rules}</summary><p className="mt-2 max-w-4xl leading-relaxed">{v.scoreHelp} {c.reviewConsent} {!writable ? v.noWrite : ""} {u.targetNote} {c.definitions}</p></details>

    {visible.length === 0 ? <EmptyState title={u.emptyQueue} /> : <div className="min-w-0 w-full max-w-full overflow-x-auto" tabIndex={0}><table className="w-full min-w-[880px] border-collapse text-start text-sm">
      <thead className="border-y border-line bg-navy-800 text-white" style={{backgroundColor:"#203247",color:"#FFFFFF"}}>
        <tr>{[c.agency, c.stage, v.priority, c.submitted, c.activity, c.followup, c.next].map((label) => <th key={label} scope="col" className="px-3 py-3 text-start text-xs font-semibold text-white" style={{color:"#FFFFFF"}}>{label}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {visible.map((row) => <tr key={row.kind + row.id}>
          <td className="px-3 py-3 align-middle min-w-40">
            <Link className="font-semibold text-navy-900 hover:underline" href={row.kind === "registration" ? "/admin/registrations/" + row.id : "/admin/agencies/" + row.id}>{row.name}</Link>
            {row.city ? <p className="mt-1 text-xs text-slate-500">{row.city}</p> : null}
            {row.suspectedTest && <p className="mt-1 max-w-48 text-xs font-medium text-amber-700">{u.pattern}</p>}
          </td>
          <td className="px-3 py-3 align-middle whitespace-nowrap"><span className="inline-flex items-center gap-2"><span aria-hidden className={"h-2 w-2 rounded-full " + (row.stage === "reactivation" || row.stage === "review" ? "bg-amber-500" : "bg-navy-700")} />{c.stages[row.stage]}</span></td>
          <td className="px-3 py-3 align-middle whitespace-nowrap"><span className="font-semibold tabular-nums">{row.suspectedTest ? "—" : number(row.priority)}</span>{!row.suspectedTest && <div className="mt-1 h-1 w-12 rounded-full bg-ivory-200"><div className="h-full rounded-full bg-gold-600" style={{width:row.priority+"%"}}/></div>}</td>
          {row.kind === "registration" ? <>
            <td className="px-3 py-3 align-middle">—</td>
            <td className="px-3 py-3 align-middle whitespace-nowrap"><p className="text-xs text-slate-500">{c.registered}</p>{date(row.createdAt)}</td>
            <td className="px-3 py-3 align-middle">{c.status[row.status as keyof typeof c.status] ?? row.status}</td>
            <td className="px-3 py-3 align-middle"><Link className="font-medium hover:underline" href={"/admin/registrations/" + row.id}>{c.actions.registration}</Link></td>
          </> : <>
            <td className="px-3 py-3 align-middle whitespace-nowrap"><p className="font-semibold tabular-nums">{number(row.submitted)}</p>{row.firstSubmitted ? <p className="mt-1 text-xs text-slate-500">{c.first} : {date(row.firstSubmitted)}</p> : null}</td>
            <td className="px-3 py-3 align-middle whitespace-nowrap"><p className="font-medium tabular-nums">{date(row.latestActivity)}</p>{row.lastSubmitted&&<p className="mt-1 text-xs text-slate-500">{c.lastSubmission}: {date(row.lastSubmitted)}</p>}{row.lastLogin&&<p className="mt-1 text-xs text-slate-500">{c.login}: {date(row.lastLogin)}</p>}</td>
            <td className="px-3 py-3 align-middle whitespace-nowrap">
              {row.suppressed ? <p className="mb-1 font-medium text-red-700">{c.actions.blocked}</p> : null}
              {row.lastContact ? <p className="text-xs">{c.contact} : {date(row.lastContact)}</p> : <p className="text-xs text-slate-500">{c.noHistory}</p>}
              {row.lastResponse ? <p className="mt-1 text-xs">{c.response} : {date(row.lastResponse)}</p> : null}
              {row.campaignContact && <p className="mt-1 text-xs text-slate-600">{v.campaignContact}: {date(row.campaignContact)}</p>}
              <Link className="mt-2 inline-block text-xs underline" href={GROWTH_ROUTE+"/history/"+row.id+"?lang="+locale}>{v.timeline}</Link>
            </td>
            <td className="px-3 py-3 align-middle min-w-52">
              <p className="text-sm font-medium text-navy-900">{row.suspectedTest?u.reason:c.actions[row.action]}</p>
              {row.nextFollowUp&&!row.suspectedTest&&<p className="mt-1 text-xs text-slate-600">{u.nextDate}: {date(row.nextFollowUp)}</p>}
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
    </table></div>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-slate-600 tabular-nums">{number(visible.length)} / {number(filtered.length)}</span>
      <nav className="flex items-center gap-3" aria-label={c.size}>
        {page > 1 ? <Link className="btn-secondary" href={href(selected, page - 1)}>{c.previous}</Link> : null}
        <span className="tabular-nums">{number(page)} / {number(pages)}</span>
        {page < pages ? <Link className="btn-secondary" href={href(selected, page + 1)}>{c.nextPage}</Link> : null}
      </nav>
    </div>
    </>}
  </>;
}
