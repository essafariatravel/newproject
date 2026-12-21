import Link from "next/link";
import { pageUser } from "@/lib/page-auth";
import { searchEverything, countHits } from "@/lib/command-search";
import { EmptyState, PageHeader } from "@/components/ui";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";

export const dynamic = "force-dynamic";

/**
 * §28 — global command search: one field, every object type, deep links.
 * Results respect the signed-in staff role's permissions; agency users cannot
 * reach this route (the admin layout redirects them to their portal).
 */
export default async function AdminSearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await pageUser();
  const uiLocale = await getUiLocale(sp);
  const ct = contentT(uiLocale);
  const term = typeof sp.q === "string" ? sp.q : "";

  const groups = term.trim().length >= 2 ? await searchEverything(user, term, uiLocale) : [];
  const total = countHits(groups);
  const copy = {
    fr: { shown: "Résultats affichés", clear: "Effacer", start: "Saisissez au moins deux caractères.", Applicants: "Voyageurs" },
    en: { shown: "Results shown", clear: "Clear", start: "Enter at least two characters.", Applicants: "Travellers" },
    ar: { shown: "النتائج المعروضة", clear: "مسح", start: "أدخل حرفين على الأقل.", Applicants: "المسافرون" },
  }[uiLocale];
  const heading = (title: string) => title === "Applicants" ? copy.Applicants : ct(title);

  return (
    <>
      <PageHeader title={ct("Search")} subtitle={ct("Find a dossier, an agency, an applicant or a catalogue entry.")} />

      <form action="/admin/search" method="get" className="ops-search mb-6" role="search">
        <label className="sr-only" htmlFor="global-search">
          {ct("Search")}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="global-search"
            key={term}
            minLength={2}
            dir="auto"
            name="q"
            type="search"
            defaultValue={term}
            autoComplete="off"
            autoFocus={!term}
            data-testid="global-search-input"
            placeholder={ct("Reference, applicant, agency, country or visa")}
            className="input flex-1"
          />
          <button type="submit" className="btn-primary px-6">
            {ct("Search")}
          </button>
          {term ? <Link href="/admin/search" className="btn-secondary">{copy.clear}</Link> : null}
        </div>
      </form>

      {term.trim().length < 2 ? (
        <p className="text-sm text-slate-600">{copy.start}</p>
      ) : total === 0 ? (
        <div className="card">
          <EmptyState
            title={ct("No matches")}
            body={ct("Nothing matched “{term}”. Try a shorter term, a reference, or an applicant name.").replace("{term}", term)}
          />
        </div>
      ) : (
        <div className="space-y-6" data-testid="search-results">
          <nav className="ops-index" aria-label={copy.shown}>
            <strong>{copy.shown} · {total}</strong>
            {groups.map(group => <a key={group.key} href={`#results-${group.key}`}>
              {heading(group.title)} <span>{group.items.length}</span>
            </a>)}
          </nav>
          {groups.map((group) => (
            <section id={`results-${group.key}`} tabIndex={-1} key={group.key} className="ops-results">
              <header className="flex items-center justify-between border-b border-slate-100 bg-ivory-50/60 px-4 py-2">
                <h2 className="text-base font-semibold text-navy-900">{heading(group.title)}</h2>
                <span className="text-xs tabular-nums text-slate-400">{group.items.length}</span>
              </header>
              <ul className="divide-y divide-slate-100">
                {group.items.map((item) => (
                  <li key={`${group.key}-${item.href}`}>
                    <Link href={item.href} className="flex flex-col gap-1 px-4 py-4 transition-colors hover:bg-ivory-50/70">
                      <span className="text-base font-semibold text-navy-900"><bdi>{item.label}</bdi></span>
                      {item.hint ? <span className="text-sm text-slate-600"><bdi>{item.hint}</bdi></span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
