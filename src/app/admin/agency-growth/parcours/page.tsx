import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPageUser } from "@/lib/page-auth";
import { getUiLocale, type UiLocale } from "@/lib/ui-i18n";
import { PageHeader, EmptyState } from "@/components/ui";
import { growthPage, parseGrowthPageSize } from "@/lib/agency-growth";
import { growthCopy } from "@/lib/agency-growth-copy";
import { agencyPrimaryLabel } from "@/lib/agency-display";
import { localeTag } from "@/lib/country-names";
import { readJourneyProfiles } from "@/lib/agency-journey-report";
import { journeyCopy } from "@/lib/agency-journey-copy";
import {
  journeyOwner, journeyAgency, nextReview, steps, validCampaignDates, journeyRoute,
  type RegionCount, type ProfileSummary,
} from "@/lib/agency-journey-profile";
import "../../billing/operations.css";
import "./journey.css";

export const dynamic = "force-dynamic";
type Search = Record<string, string | string[] | undefined>;

function AgencyProfile({ row, locale, now }: { row: ProfileSummary; locale: UiLocale; now: Date }) {
  const c = journeyCopy[locale];
  const format = new Intl.DateTimeFormat(localeTag(locale), {
    dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Algiers",
  });
  const date = (d: Date | null) => d ? format.format(d) : "—";
  const names = new Intl.DisplayNames([localeTag(locale)], { type: "region" });
  const region = (iso: string) => /^[A-Z]{2}$/.test(iso)
    ? (names.of(iso) || iso) : "—";
  const regions = (rows: RegionCount[]) => rows.map(r => region(r.iso) + " (" + r.count + ")").join(" · ") || "—";
  const pairs = (values: [string, string | number][]) => <dl className="journey-facts">
    {values.map(([label,value]) => <div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}
  </dl>;
  const dates = validCampaignDates(row.recentContacts, now).map(date);
  return <>
    <PageHeader title={agencyPrimaryLabel(row)} subtitle={c.profile + " · " + c.time} actions={
      <Link prefetch={false} className="btn-secondary" href={"/admin/agencies/" + row.id + "?lang=" + locale}>{c.agency}</Link>
    } />
    <nav className="ops-index" aria-label={c.profile}>
      <Link prefetch={false} href={journeyRoute + "?lang=" + locale}>{c.queue}</Link>
      <Link prefetch={false} href={"/admin/agency-growth/history/" + row.id + "?lang=" + locale}>{c.detail}</Link>
    </nav>
    <h2 className="text-base font-semibold">{c.advice[nextReview(row)]}</h2>
    <p className="ops-note">{c.note}</p>
    <section className="ops-section">
      <h2>{c.use}</h2>
      {pairs([[c.login, date(row.login)], [c.logins, row.logins], [c.days, row.days], [c.uploads, row.uploads],
        [c.first, date(row.first)], [c.last, date(row.last)], [c.sent, row.submitted], [c.service, row.service],
        [c.deposits, regions(row.deposits)]])}
    </section>
    <section className="ops-section">
      <h2>{c.journey}</h2>
      {row.step ? pairs([[c.signal, [row.latestIso ? region(row.latestIso) : null, c.steps[row.step], date(row.signal)].filter(Boolean).join(" · ")],
        [c.observed, regions(row.observed)], [c.signals, steps.filter(s => row.stages.includes(s)).map(s => c.steps[s]).join(" · ")]])
        : <p>{c.none}</p>}
      <p className="ops-note">{c.visibility}</p>
    </section>
    <section className="ops-section">
      <h2>{c.log}</h2>
      {pairs([[c.frequency, c.choice[row.choice]], [c.selected, row.selected.map(region).join(" · ") || "—"],
        [c.contact, date(row.contacted)], [c.response, date(row.answered)], [c.campaign, dates.join(" · ") || "—"]])}
      <p className="ops-note">{c.limit}</p>
    </section>
  </>;
}

function FirstApplications({ rows, locale, sp }: { rows: ProfileSummary[]; locale: UiLocale; sp: Search }) {
  const c = journeyCopy[locale], g = growthCopy[locale];
  const size = parseGrowthPageSize(sp.size);
  const scopes: Array<[string, string, ProfileSummary[]]> = [
    ["all", c.all, rows], ["active", c.active, rows.filter(r => r.logins > 0)],
    ["repeat", c.repeat, rows.filter(r => r.logins > 1)], ["days", c.revisit, rows.filter(r => r.days > 1)],
  ];
  const [scope,,selected] = scopes.find(([key]) => sp.view === key) ?? scopes[0]!;
  const page = growthPage(sp.page, selected.length, size);
  const url = (view: string, p=1) => journeyRoute + "?" + new URLSearchParams({ lang:locale,view,page:String(p),size:String(size) });
  const df = new Intl.DateTimeFormat(localeTag(locale), {
    day:"numeric",month:"short",year:"numeric",timeZone:"Africa/Algiers",
  });
  return <>
    <PageHeader title={c.queue} subtitle={c.heading} actions={
      <Link className="btn-secondary" href={"/admin/agencies?lang=" + locale}>{c.directory}</Link>
    } />
    <nav aria-label={c.queue} className="ops-index">
      {scopes.map(([key,label,items]) => <Link key={key} prefetch={false} href={url(key)} aria-current={scope===key?"page":undefined}>
        {label} <bdi>{items.length}</bdi>
      </Link>)}
    </nav>
    <p className="ops-note">{c.ranked} {c.note}</p>
    <div className="journey-heading" aria-hidden="true">
      <span>{g.agency}</span><span>{c.logins}</span><span>{c.login}</span><span>{c.next}</span>
    </div>
    {selected.length === 0 && <EmptyState title={g.empty} />}
    <ul className="journey-list">
      {selected.slice((page-1)*size, page*size).map(r => <li key={r.id}>
        <Link prefetch={false} href={journeyRoute + "?lang=" + locale + "&agency=" + r.id}>
          <strong><bdi>{agencyPrimaryLabel(r)}</bdi></strong>
          <span><span className="journey-label">{c.logins} </span><bdi>{r.logins}</bdi></span>
          <span><span className="journey-label">{c.login} </span><bdi>{r.login ? df.format(r.login) : "—"}</bdi></span>
          <span>{c.advice[nextReview(r)]}</span>
        </Link>
      </li>)}
    </ul>
    <div className="ops-scope">
      {page>1 && <Link prefetch={false} href={url(scope,page-1)}>{g.previous}</Link>}
      {page*size<selected.length && <Link prefetch={false} href={url(scope,page+1)}>{g.nextPage}</Link>}
      <span>{g.size}</span>
      {[20,50,100].map(n => <Link prefetch={false} key={n} aria-current={size===n?"page":undefined}
        href={journeyRoute+"?lang="+locale+"&view="+scope+"&size="+n}>{n}</Link>)}
    </div>
  </>;
}

export default async function JourneyPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await adminPageUser();
  if (!journeyOwner(user)) notFound();
  const sp = await searchParams;
  const agency = journeyAgency(sp.agency);
  if (agency === false) notFound();
  const locale = await getUiLocale(sp);
  const rows = await readJourneyProfiles(user, agency).catch(() => null);
  const c = journeyCopy[locale];
  return <div className="ops-records journey-profiles" lang={locale} dir={locale==="ar"?"rtl":"ltr"}>
    {!rows ? <EmptyState title={c.unavailable} />
      : agency === null ? <FirstApplications rows={rows} locale={locale} sp={sp} />
      : rows.length === 1 && rows[0]?.id === agency
        ? <AgencyProfile row={rows[0]} locale={locale} now={new Date()} />
        : <><EmptyState title={c.missing}/><Link className="btn-secondary" href={journeyRoute+"?lang="+locale}>{c.queue}</Link></>}
  </div>;
}
