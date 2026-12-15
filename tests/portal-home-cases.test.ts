import { createElement, type ComponentProps } from "react";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeCaseList } from "@/app/portal/home-case-list";

type Props = ComponentProps<typeof HomeCaseList>;

async function render(locale: Props["locale"], { attention = 2, canUpload = true, cancelling = false } = {}) {
  const row = {
    app: {
      id: "synthetic", reference: "TEST-123", countryName: "Turkey", visaTypeName: "Tourism",
      updatedAt: new Date("2026-01-02T08:00Z"),
    },
    countryIso2: "TR", statusCode: "SUBMITTED", statusName: "Submitted",
    isTerminal: false, applicantSummary: "Test Traveller",
    agencyNextAction: "Upload requested documents",
  };
  // Only the display fields on the server-rendered list are needed for this synthetic fixture.
  const data = {
    totals: { actionRequired: attention },
    recentApplications: [{ ...row, caseActivity: "2026-01-02T08:00Z" }],
    needsAttention: attention ? [{ ...row, requestId: "document-1",
      requestDocument: { code: "TRAVEL_INSURANCE", name: "Travel insurance" } }] : [],
    recentDecisions: [{ ...row, statusCode: "APPROVED", isTerminal: true }],
  } as Props["data"];
  const stream = await renderToReadableStream(createElement(HomeCaseList, {
    locale, data, canUpload, pendingIds: new Set(cancelling ? ["synthetic"] : []),
  }));
  return new Response(stream).text();
}

describe("Agency dashboard case views", () => {
  it.each([
    ["fr", "Assurance voyage", "Traiter la file"],
    ["en", "Travel insurance", "Process queue"],
    ["ar", "تأمين السفر", "معالجة الطلبات"],
  ] as const)("opens the requested document and retains the queue context in %s", async (locale, document, queue) => {
    const html = await render(locale);
    expect(html).toContain(document);
    expect(html).toContain(queue);
    expect(html).toContain("tab=documents#request-document-1");
    expect(html).toContain("returnTo=%2Fportal%2Fapplications%3Fdocuments%3Drequested");
    expect(html).toContain("documents=requested&amp;sort=oldest&amp;work=1");
    expect(html).toContain('dir="ltr">TEST-123');
    expect(html.match(/role="row"/g)).toHaveLength(2);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
  });

  it("keeps read-only access distinct from processing", async () => {
    const html = await render("fr", { canUpload: false });
    expect(html).toContain("Consulter");
    expect(html).not.toContain("work=1");
    expect(html).not.toContain("Compléter");
  });

  it("defaults to recent activity with its preview and pending cancellation", async () => {
    const html = await render("en", { attention: 0, cancelling: true });
    expect(html).toContain("Case preview");
    expect(html).toContain("Track cancellation");
    expect(html).toContain("#cancellation");
    expect(html).not.toContain("tab=documents");
  });
});
