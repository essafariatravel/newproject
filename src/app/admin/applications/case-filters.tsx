import Link from "next/link";
import { DatePicker } from "@/components/date-picker";
import type { FilterField } from "@/components/app-widgets";
import { contentT } from "@/lib/i18n-content";
import { desk } from "./desk";

interface Props {
  fields:FilterField[];
  hidden:Record<string,string>;
  locale:"fr"|"en"|"ar";
  active:boolean;
}

// The quick search and advanced controls share a single GET form, including when collapsed.
export function CaseFilters({fields,hidden,locale,active}:Props) {
  const t=desk[locale], ct=contentT(locale);
  const advanced=fields.filter(f=>f.name!=="q");
  const count=advanced.filter(f=>f.value).length;
  const q=fields.find(f=>f.name==="q");
  return <form method="get" action="/admin/applications" className="ops-filters">
    {Object.entries(hidden).map(([name,value])=><input type="hidden" name={name} value={value} key={name}/>)}
    <div className="ops-search">
      <input type="search" name="q" className="input" aria-label={t.search} placeholder={t.search} defaultValue={q?.value}/>
      <button className="btn-primary">{ct("Search")}</button>
      {active && <Link href="/admin/applications" className="ops-reset">{ct("Clear filters")}</Link>}
    </div>
    <details open={count>0}>
      <summary>{t.filters}{count ? " · " + count : ""}</summary>
      <div className="ops-fields">
        {advanced.map(f=><div key={f.name}>
          <label className="label" htmlFor={"f-"+f.name}>{f.label}</label>
          {f.type==="select"?<select className="input" name={f.name} id={"f-"+f.name} defaultValue={f.value??""}>
            <option value="">{ct("All")}</option>
            {f.options?.map(v=><option key={v.value} value={v.value}>{v.label}</option>)}
          </select>:<DatePicker id={"f-"+f.name} ariaLabel={f.label} name={f.name} defaultValue={f.value??""} locale={locale}/>}
        </div>)}
        <button className="btn-secondary">{ct("Filter")}</button>
      </div>
    </details>
  </form>;
}
