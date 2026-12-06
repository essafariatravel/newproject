import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx|js|jsx)$/.test(name)) out.push(full);
  }
  return out;
}

describe("legal/privacy readiness regression guards", () => {
  it("keeps first-contact agency intake document-free and address-minimized", () => {
    const form = read("src/app/(public)/agency/register/registration-form.tsx");
    const action = read("src/app/actions/registrations.ts");
    const service = read("src/lib/registrations.ts");

    expect(form).not.toContain('type="file"');
    expect(form).not.toContain('name="addressLine"');
    expect(form).not.toContain("commercialRegistrationNumber");
    expect(form).not.toContain("taxId");
    expect(form).not.toContain("licenceNumber");
    expect(form).not.toContain("monthlyVolume");
    expect(form).not.toContain("mainMarkets");
    expect(action).not.toContain('field(formData, "addressLine")');
    // Submission and consent events belong to the same database transaction.
    expect(service).toContain('"TERMS_ACCEPTED"');
    expect(service).toContain('"PRIVACY_NOTICE_ACKNOWLEDGED"');
    expect(action).not.toContain('action: "TERMS_ACCEPTED"');
    expect(action).not.toContain('action: "PRIVACY_NOTICE_ACKNOWLEDGED"');
    expect(action).toContain('"termsVersionId"');
    expect(action).toContain('"privacyVersionId"');

    const termsAt = service.indexOf('"TERMS_ACCEPTED"');
    const consentAuditEnd = service.indexOf("return reference;", termsAt);
    expect(service.slice(termsAt, consentAuditEnd)).not.toContain("ipAddress:");
  });

  it("keeps public registration copy aligned with privacy-minimized onboarding", () => {
    const copy = read("src/lib/i18n.ts");

    expect(copy).not.toContain("Company documents accelerate verification");
    expect(copy).not.toContain("fortement recommandé");
    expect(copy).not.toContain("الوثائق المرفقة");
    expect(copy).not.toContain("examine les informations et documents de votre société");

    expect(copy).toContain("ESSAFARIA will request it later through a secure link");
    expect(copy).toContain("ESSAFARIA demande ensuite, de manière sécurisée");
    expect(copy).toContain("ترسل ESSAFARIA طلباً آمناً");
  });

  it("uses approved legal effective dates and never fabricates deployment dates", () => {
    const legal = read("src/lib/legal.ts");
    const privacy = read("src/app/(public)/privacy/page.tsx");
    const terms = read("src/app/(public)/terms/page.tsx");

    expect(legal).toContain("effective_at");
    expect(legal).toContain("published_at");
    expect(legal).toContain('input.actor.role !== "SUPER_ADMIN"');
    expect(privacy).toContain("legal.effectiveAt");
    expect(terms).toContain("legal.effectiveAt");
    expect(privacy).not.toMatch(/formatDate\(new Date\(/);
    expect(terms).not.toMatch(/formatDate\(new Date\(/);
  });

  it("keeps first-party cookie attributes aligned with the privacy inventory", () => {
    const auth = read("src/lib/auth.ts");
    const locale = read("src/app/actions/ui-locale.ts");
    const policy = read("src/lib/identity-policy.ts");
    const types = read("src/lib/types.ts");

    expect(auth).toContain("httpOnly: true");
    expect(auth).toContain('sameSite: "lax"');
    expect(auth).toContain('secure: process.env.NODE_ENV === "production"');
    expect(auth).toContain('path: "/"');

    expect(locale).toContain("httpOnly: false");
    expect(locale).toContain('sameSite: "lax"');
    expect(locale).toContain('secure: process.env.NODE_ENV === "production"');
    expect(locale).toContain("maxAge: 60 * 60 * 24 * 365");
    expect(locale).toContain('path: "/"');

    expect(policy).toContain("idleMs: 30 * 60_000");
    expect(policy).toContain("absoluteMs: 12 * 60 * 60_000");
    expect(policy).toContain("idleMs: 2 * 60 * 60_000");
    expect(policy).toContain("absoluteMs: 24 * 60 * 60_000");
    expect(types).not.toContain("SESSION_TTL_DAYS");
  });

  it("allows only the inventoried non-sensitive localStorage preference", () => {
    const files = sourceFiles(path.join(process.cwd(), "src"));
    const sessionStorageFiles: string[] = [];
    const localStorageKeys: string[] = [];

    for (const file of files) {
      const source = readFileSync(file, "utf8");
      if (/\bsessionStorage\b/.test(source)) sessionStorageFiles.push(file);
      for (const match of source.matchAll(/localStorage\.(?:getItem|setItem)\(["']([^"']+)["']/g)) {
        localStorageKeys.push(match[1]!);
      }
    }

    expect(sessionStorageFiles).toEqual([]);
    expect([...new Set(localStorageKeys)].sort()).toEqual(["essafaria.notification-sound"]);
  });

  it("has no common analytics or advertising SDK dependency", () => {
    const pkg = JSON.parse(read("package.json")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    const forbidden = Object.keys(deps).filter((name) =>
      /@vercel\/analytics|google-analytics|gtag|segment|mixpanel|amplitude|posthog|facebook.*pixel|meta.*pixel/i.test(name),
    );
    expect(forbidden).toEqual([]);
  });

  it("keeps public auth/login error logs code-only", () => {
    const action = read("src/app/actions/auth.ts");
    const loginPage = read("src/app/(public)/login/page.tsx");

    const passwordLogin = read("src/lib/password-login.ts");
    expect(passwordLogin).toContain('eventName: "auth.password_login"');
    expect(passwordLogin).not.toMatch(/console\.(?:error|log|warn)\(/);
    expect(loginPage).toContain("safeErrorCode(err)");
    expect(action).not.toMatch(/console\.error\([^\n]*, err\s*\)/);
    expect(loginPage).not.toMatch(/console\.error\([^\n]*, err\s*\)/);
  });

  it("does not emit raw error objects from registration or private-file paths", () => {
    const files = [
      "src/lib/registrations.ts",
      "src/app/api/documents/[id]/route.ts",
      "src/app/api/registrations/[id]/documents/[docId]/route.ts",
      "src/app/api/topups/[id]/proof/route.ts",
    ];

    for (const file of files) {
      const source = read(file);
      expect(source, file).not.toMatch(/console\.error\([^\n]*,\s*(?:err|error)\s*\)/);
    }
    expect(read("src/lib/registrations.ts")).toContain("safeErrorCode(err)");
  });

  it("uses hashed registration rate-limit state without persisting raw public IP", () => {
    const registrations = read("src/lib/registrations.ts");

    expect(registrations).toContain('consumeAuthRateLimit(');
    expect(registrations).toContain('"agency-registration-hour"');
    expect(registrations).toContain('"agency-registration-day"');
    expect(registrations).not.toContain(".where(eq(agencyRegistrations.ipAddress, key))");
    expect(registrations).not.toContain("ipAddress: params.ipAddress");
    expect(registrations).not.toMatch(/status:\s*"PENDING",[\s\S]{0,180}ipAddress,/);
  });

  it("keeps durable audit metadata free of redundant filenames and identity fields", () => {
    const documents = read("src/lib/documents.ts");
    const registrations = read("src/lib/registrations.ts");
    const topups = read("src/lib/topup.ts");
    const registrationDownload = read("src/app/api/registrations/[id]/documents/[docId]/route.ts");

    expect(documents).not.toContain("metadata: { filename:");
    expect(documents).not.toContain("filename: doc.originalFilename");
    expect(documents).not.toContain("filename: row.doc.originalFilename");
    expect(topups).not.toContain("proofFilename: proof.name, proofSha256");
    expect(registrationDownload).not.toContain("filename: doc.originalFilename");
    expect(registrations).not.toContain("metadata:{legalName:reg.legal_name");
    expect(registrations).not.toContain("legalName: reg.legalName");
    expect(registrations).not.toContain("metadata:{role:\"AGENCY_ADMIN\",email:reg.email");
    expect(registrations).not.toContain("metadata: { registrationId, email: reg.email");
  });

  it("keeps sensitive database schemas server-only in documented architecture", () => {
    const env = read(".env.example");
    expect(env).toContain("server-side node-postgres + Drizzle");
    expect(env).not.toMatch(/^NEXT_PUBLIC_.*(?:DATABASE|SUPABASE_SERVICE_ROLE)/m);
  });
});
