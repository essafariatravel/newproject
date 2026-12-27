import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { formatAmount, formatDateTime } from "@/lib/format";

/**
 * Phase 2.3 — Bug 1 hard guard: no raw English JSX literals left on the
 * audited surfaces. Rules:
 *  - Every human-facing string goes through ct()/chromeT()/localizedStatusName.
 *  - Allow-list entries must end in `// ALLOW: <reason>`.
 *  - Database/user values are NEVER allowed as suppressions — only chrome.
 */

const ROOT = path.join(__dirname, "..");

const SURFACES: Record<string, string> = {
  homepage: "src/app/(public)/page.tsx",
  portalApplications: "src/app/portal/applications/page.tsx",
  portalApplicationDetail: "src/app/portal/applications/[id]/page.tsx",
  portalWallet: "src/app/portal/wallet/page.tsx",
  portalNewRequest: "src/app/portal/applications/new/page.tsx",
  adminBilling: "src/app/admin/billing/page.tsx",
  registrationPage: "src/app/(public)/agency/register/page.tsx",
  registrationSuccess: "src/app/(public)/agency/register/success/page.tsx",
};

const SHARED_COMPONENTS: Record<string, string> = {
  filterBar: "src/components/app-widgets.tsx",
  applicationDetail: "src/components/application-detail.tsx",
};

// Parse TSX instead of interpreting comparisons, arrow functions and ternaries as text.
const copyAttributes = new Set(["title", "subtitle", "placeholder", "pendingLabel", "aria-label", "label"]);

function rawCopy(src: string, allow: Set<string>): string[] {
  const tree = ts.createSourceFile("audit.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines = src.split("\n");
  const hits = new Set<string>();
  function record(node: ts.Node, value: string, prop = false) {
    const line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line;
    if (lines[line]?.includes("// ALLOW:")) return;
    const text = value.trim().replace(/\s+/g, " ");
    if (!/[A-Za-z][a-z]+/.test(text) || allow.has(text)) return;
    hits.add((prop ? "prop:" : "") + text.slice(0, 60));
  }
  function visit(node: ts.Node) {
    if (ts.isJsxText(node)) record(node, node.text);
    if (ts.isJsxAttribute(node) && copyAttributes.has(node.name.getText(tree)) && node.initializer) {
      const value = ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer;
      if (value && ts.isStringLiteralLike(value)) record(node, value.text, true);
    }
    if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent) && node.expression && ts.isStringLiteralLike(node.expression)) {
      record(node, node.expression.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return [...hits];
}

function findRaw(file: string, allow: Set<string>): string[] {
  return rawCopy(readFileSync(path.join(ROOT, file), "utf8"), allow);
}

it("distinguishes literal JSX and accessible names from code in compact templates", () => {
  const fixture = '<p title="Help" aria-label={"Details"}>Open case {count>0&&count<5?<b>{ct("Status")}</b>:null}</p>';
  expect(rawCopy(fixture, new Set())).toEqual(["prop:Help", "prop:Details", "Open case"]);
});

describe("Phase 2.3 — Bug 1 localization audit (hard guards)", () => {
  it("public homepage has no raw English copy outside the dictionary", () => {
    expect(findRaw(SURFACES.homepage!, new Set())).toEqual([]);
  });

  it("portal applications list: search/status/filter chrome is localized", () => {
    expect(findRaw(SURFACES.portalApplications!, new Set())).toEqual([]);
    const src = readFileSync(path.join(ROOT, SURFACES.portalApplications!), "utf8");
    const data = readFileSync(path.join(ROOT, "src/app/portal/applications/register-data.ts"), "utf8");
    const view = readFileSync(path.join(ROOT, "src/app/portal/applications/register.tsx"), "utf8");
    expect(findRaw("src/app/portal/applications/register.tsx", new Set())).toEqual([]);
    expect(data).toContain("localizedStatusName(s.code,s.name,locale)");
    expect(data).toContain("localizedStatusName(r.statusCode,r.statusName,locale)");
    expect(view).toContain("aria-label={t.search}");
    expect(view).toContain("label={t.status}");
    expect(src).toContain("locale={locale}");
  });

  it("portal application detail: applicant form + panels localized", () => {
    expect(
      findRaw(SURFACES.portalApplicationDetail!, new Set(["Balance after charge", "Applicant info"])),
    ).toEqual([]);
    const src = readFileSync(path.join(ROOT, SURFACES.portalApplicationDetail!), "utf8");
    expect(src).not.toContain('<label className="label">First name *</label>');
    expect(src.match(/locale=\{uiLocale\}/g)?.length ?? 0).toBeGreaterThanOrEqual(6);
  });

  it("portal wallet: About-your-wallet paragraph localized", () => {
    expect(findRaw(SURFACES.portalWallet!, new Set())).toEqual([]);
    const src = readFileSync(path.join(ROOT, SURFACES.portalWallet!), "utf8");
    expect(src).toContain('id="wallet-help" title={finish.help}');
    expect(src).toContain('aria-label={finish.help}');
    expect(src).not.toContain('>About your wallet<');
  });

  it("back-office billing: ledger UI localized (Bug 1 named item)", () => {
    expect(findRaw(SURFACES.adminBilling!, new Set())).toEqual([]);
    const src = readFileSync(path.join(ROOT, SURFACES.adminBilling!), "utf8");
    expect(src).toContain('ct("Wallets & Billing")');
    expect(src).toContain("locale={uiLocale}");
  });

  it("new-request page: all wizard labels come through the dictionary", () => {
    expect(findRaw(SURFACES.portalNewRequest!, new Set())).toEqual([]);
    const src = readFileSync(path.join(ROOT, SURFACES.portalNewRequest!), "utf8");
    expect(src).not.toMatch(/>\s*CHOOSE\s*</);
    // Step labels are dictionary-driven; the pseudo-key "step.choose" is gone
    // because it leaked untranslated text into the rendered wizard.
    expect(src).toContain('ct("Visa & Traveller")');
    expect(src).toContain('ct("Documents")');
    expect(src).toContain('ct("Review & Submit")');
    expect(src).toContain("request.error.");
  });

  it("FilterBar + Pagination chrome is dictionary-driven everywhere", () => {
    expect(findRaw(SHARED_COMPONENTS.filterBar!, new Set())).toEqual([]);
    const src = readFileSync(path.join(ROOT, SHARED_COMPONENTS.filterBar!), "utf8");
    expect(src).not.toContain('{ct("All")}</option>"');
    expect(src).toContain('contentT(props.locale ?? "en")');
    expect(src).not.toMatch(/>Filter</);
    expect(src).not.toMatch(/>Reset</);
    expect(src).not.toMatch(/← Previous|Next →/);
  });

  it("application-detail shared panels have no raw English text nodes", () => {
    expect(findRaw(SHARED_COMPONENTS.applicationDetail!, new Set())).toEqual([]);
  });

  it("shared dossier panels localize dates and amounts (no locale-blind formatting)", () => {
    // Regression: the panels formatted dates/amounts with the default locale, so a
    // French or Arabic dossier rendered English month names and English grouping.
    const src = readFileSync(path.join(ROOT, SHARED_COMPONENTS.applicationDetail!), "utf8");
    const blind = [/formatDateTime\([^)]*\)(?!.*props\.locale)/g, /formatAmount\([^)]*\)(?!.*props\.locale)/g];
    for (const re of blind) {
      for (const match of src.match(re) ?? []) {
        expect(match, `locale-blind formatter in application-detail.tsx: ${match}`).toContain("props.locale");
      }
    }
    expect(src).toContain('formatDateTime(doc.createdAt, props.locale ?? "en")');
    expect(src).toContain('formatAmount(app.fee, "DZD", props.locale ?? "en")');
  });

  it("localized date and amount formatting really differ per locale", () => {
    const d = new Date("2026-03-05T14:30:00Z");
    const en = formatDateTime(d, "en");
    const fr = formatDateTime(d, "fr");
    const ar = formatDateTime(d, "ar");
    expect(fr).not.toBe(en);
    expect(ar).not.toBe(en);
    expect(fr.toLowerCase()).toContain("mars");
    expect(formatAmount(1234.5, "DZD", "en")).toBe("1 234.5 DZD");
    expect(formatAmount(1234.5, "DZD", "fr")).toBe("1 234.5 DZD");
    for (const out of [formatAmount(1234.5, "DZD", "en"), formatAmount(1234.5, "DZD", "fr"), formatAmount(1234.5, "DZD", "ar")]) {
      expect(out).toContain("DZD");
      expect(out).not.toMatch(/(€|EUR|\$|USD)/);
    }
  });

  it("registration flow pages use registrationCopy/resolveLocale (no raw hero copy)", () => {
    for (const key of ["registrationPage", "registrationSuccess"] as const) {
      const src = readFileSync(path.join(ROOT, SURFACES[key]!), "utf8");
      expect(src).toContain("registrationCopy");
      expect(src).not.toContain("function LanguageSwitcher(");
      expect(src).not.toContain("LOCALE_NAMES");
    }
  });

  it("2 MB upload rule has EN/FR/AR dictionary coverage near upload controls", () => {
    const dic = readFileSync(path.join(ROOT, "src/lib/i18n-content.ts"), "utf8");
    expect(dic).toContain('"Files must be 2 MB or smaller."');
    expect(dic).toContain("2 Mo maximum");
    expect(dic).toContain("2 ميغابايت");
    const reg = readFileSync(path.join(ROOT, "src/lib/i18n.ts"), "utf8");
    expect(reg).toContain("maximum 2 MB per file");
    expect(reg).toContain("2 Mo maximum par fichier");
    expect(reg).toContain("2 ميغابايت كحد أقصى لكل ملف");
  });
});
