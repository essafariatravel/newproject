import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ROW_NAVIGATION_INTERACTIVE_SELECTOR,
  shouldIgnoreRowNavigation,
} from "@/components/navigable-table-row";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("shared entity-row navigation contract", () => {
  it("staff applications keep a semantic detail link and matching double-click destination", () => {
    const page = read("src/app/admin/applications/page.tsx");
    expect(page).toContain('const caseUrl=(id:string)=>"/admin/applications/"+id');
    expect(page).toContain('<Link href={caseUrl(r.app.id)}');
    expect(page).toContain('<NavigableTableRow key={r.app.id} href={caseUrl(r.app.id)}');
  });

  it("the agency register opens a row by keyboard or pointer and retains a route to the selected case", () => {
    const register = read("src/app/portal/applications/register.tsx");
    const detail = read("src/app/portal/applications/register-detail.tsx");
    const data = read("src/app/portal/applications/register-data.ts");
    expect(register).toContain('button type="button" className="reg-pick"');
    expect(register).toContain("show(row,e.currentTarget)");
    expect(register).toContain("show(row,e.currentTarget,true)");
    expect(register).toContain('choose(row.id)');
    expect(register).toContain('aria-pressed={chosen}');
    expect(register).toContain("row={active}");
    expect(data).toContain("href=detailLink(id,context)");
    expect(detail).toContain('row.actionHref:row.href}');
  });

  it("registration and visa-type rows use their existing detail/edit routes", () => {
    const registrations = read("src/app/admin/registrations/page.tsx");
    const visaTypes = read("src/app/admin/config/visa-types/page.tsx");
    const route = 'href={`/admin/registrations/${reg.id}${suffix}`}';
    expect(registrations).toContain('<NavigableTableRow key={reg.id} ' + route);
    expect(registrations).toContain('<Link ' + route);
    for(const column of ["copy.company","copy.contact","copy.submitted","copy.status"]) expect(registrations).toContain(column);
    expect(visaTypes).toContain('"/admin/config/visa-types/" + encodeURIComponent(vt.id) + backQuery');
    expect(visaTypes).toContain('<NavigableTableRow key={vt.id} href={href}');
    expect(visaTypes).toContain('<Link href={href}>');
  });

  it("applicant rows navigate to the existing parent application detail, never an invented applicant route", () => {
    const staff = read("src/app/admin/applicants/page.tsx");
    const agency = read("src/app/portal/applicants/page.tsx");
    expect(staff).toContain('href={`/admin/applications/${applicationId}`}');
    expect(staff).toContain('<NavigableTableRow key={applicant.id} href={`/admin/applications/${applicationId}`}');
    expect(staff).not.toContain("/admin/applicants/");
    expect(agency).toContain('href={"/portal/applications/"+r.application_id}');
    expect(agency).toContain('href(data.filter,data.page)+"&person="+r.id');
    const legacy = read("src/app/portal/applicants/legacy-applicants.tsx");
    expect(legacy).toContain('const href = "/portal/applications/"+applicationId;');
    expect(legacy.match(/<Link href=\{href\}>/g)).toHaveLength(2);
  });

  it("staff users stay action-only because no user detail route exists", () => {
    const users = read("src/app/admin/users/page.tsx");
    expect(users).not.toContain("NavigableTableRow");
    expect(users).not.toMatch(/\/admin\/users\/\$\{/);
  });

  it("document and wallet transaction tables stay mixed/action-only, not row-navigable", () => {
    for (const file of [
      "src/app/admin/documents/page.tsx",
      "src/app/portal/documents/page.tsx",
      "src/app/admin/billing/page.tsx",
      "src/app/portal/wallet/page.tsx",
      "src/app/admin/audit/page.tsx",
      "src/app/admin/reports/page.tsx",
    ]) {
      expect(read(file), file).not.toContain("NavigableTableRow");
    }
  });

  it("interactive row controls are excluded from double-click navigation", () => {
    for (const selector of ["a", "button", "input", "select", "textarea", "label", "form", "[role=\"menuitem\"]"]) {
      expect(ROW_NAVIGATION_INTERACTIVE_SELECTOR).toContain(selector);
    }
    expect(shouldIgnoreRowNavigation({ closest: () => ({}) })).toBe(true);
    expect(shouldIgnoreRowNavigation({ closest: () => null })).toBe(false);
  });
});

describe("restrained workspace polish", () => {
  it("removes decorative empty-state glyphs and hover-lift from operational stat cards", () => {
    const ui = read("src/components/ui.tsx");
    expect(ui).not.toContain("✦");
    expect(ui).not.toContain("hover:-translate-y-0.5");
  });

  it("uses restrained segmented controls instead of oversized pill treatment", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain(".ess-segment");
    expect(css).toContain("rounded-lg");
  });
});
