import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { describe, expect, it } from "vitest";
import { CaseFilters } from "@/app/portal/applications/case-filters";
import { caseFilterDraft, caseFilterQuery, creationPeriodLabel, removeCaseCriterion } from "@/app/portal/applications/case-list-filters";
import { caseLink, caseQueryFilters } from "@/app/portal/applications/case-workspace";

const country = "00000000-0000-4000-8000-000000000001";
const query = {
  q:"EVT-001", documents:"requested", per:"50", sort:"oldest", country,
  focus:"unread", missing:"1", from:"2026-12-02", to:"2026-12-08",
};
const read = (url: string) => Object.fromEntries(new URL(url,"https://local.invalid").searchParams);

describe("agency case list filters", () => {
  it("uses the same combined criteria for the count and list, including unchecked options", () => {
    const current = {...query, work:"1", page:"4"};
    const draft = {...caseFilterDraft(current), status:"SUBMITTED", focus:"cancellation", missing:false};
    const preview = caseFilterQuery(current," EVT-002 ",draft);
    const applied = read(caseLink(preview));
    expect(applied).toEqual({...query, q:"EVT-002", status:"SUBMITTED", focus:"cancellation", missing:undefined});
    expect(caseQueryFilters(preview)).toEqual(caseQueryFilters(applied));
    expect(caseQueryFilters(applied)).toMatchObject({caseFocus:"cancellation",caseMissing:false,countryId:country});
    expect(caseFilterDraft(current)).toMatchObject({focus:"unread",missing:true});
  });

  it("removes the entire period in one action without resetting the queue, page size or sort", () => {
    const after = read(removeCaseCriterion({...query,page:"2",work:"1"},"period"));
    expect(after).toStrictEqual({q:"EVT-001",documents:"requested",per:"50",sort:"oldest",country,focus:"unread",missing:"1"});
  });

  it.each(["q","country","focus","missing"] as const)("removes only %s", key => {
    const expected:Partial<typeof query> = {...query};
    delete expected[key];
    expect(read(removeCaseCriterion(query,key))).toStrictEqual(expected);
  });

  it("keeps one-sided and malformed date ranges recoverable", () => {
    expect(creationPeriodLabel({from:query.from},"en")).toMatch(/^From /);
    expect(creationPeriodLabel({to:query.to},"fr")).toMatch(/^Jusqu’au /);
    expect(creationPeriodLabel({from:query.to,to:query.from},"ar")).toContain("إلى");
    expect(creationPeriodLabel({from:"2026-02-31"},"fr")).toBeUndefined();
    expect(creationPeriodLabel({from:query.from,to:query.from},"en")).toBe("2 Dec 2026");
  });

  it.each([
    ["fr","Effacer la recherche","Pièces manquantes","Messages non lus"],
    ["en","Clear search","Missing documents","Unread messages"],
    ["ar","مسح البحث","وثائق ناقصة","رسائل غير مقروءة"],
  ] as const)("renders the %s search, draft controls and four removable criteria", (locale,clear,missing,followUp) => {
    const markup = renderToStaticMarkup(createElement(AppRouterContext.Provider, {value:{} as AppRouterInstance},
      createElement(CaseFilters, {
        locale, query, currentPage:1, recent:[], statuses:[], countries:[{value:country,label:"Canada"}],
        resetHref:"/portal/applications",
        labels:{search:"Search",placeholder:"Reference",filters:"Filters",status:"Status",all:"All",reset:"Reset",suggestions:"Suggestions",searching:"Searching",unavailable:"Unavailable",noSuggestions:"No suggestions",loading:"Loading"},
      })
    ));
    expect(markup).toContain('aria-label="'+clear+'"');
    expect(markup).toContain("data-directory-shortcut");
    expect(markup).toContain("Filters (4)");
    expect(markup).toContain('name="focus" value="unread"');
    expect(markup).toContain('type="checkbox" name="missing" checked=""');
    expect(markup).toContain(missing);
    expect(markup).toContain(followUp);
    expect(markup).toContain(creationPeriodLabel(query,locale));
    expect(markup).toContain(removeCaseCriterion(query,"period").replaceAll("&","&amp;"));
  });
});
