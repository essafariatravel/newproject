import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorView } from "@/components/error-view";
import PortalLoading from "@/app/portal/loading";
import StaffLoading from "@/app/admin/loading";
import { request } from "./helpers/request";
import * as clientLocale from "@/lib/client-locale";
describe("localized safe boundaries", () => {
  it("renders retry and home recovery in Arabic without showing server details", () => {
    const html=renderToStaticMarkup(React.createElement(ErrorView,{locale:"ar",retry:()=>undefined}));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("المحاولة مجددًا");
    expect(html).toContain("العودة إلى الرئيسية");
    expect(html).toContain('type="button"');
  });
  it.each([PortalLoading, StaffLoading])("announces workspace loading in the current interface language", async (Loading) => {
    request.cookie="fr";
    try {
      const locale=vi.spyOn(clientLocale,"useClientLocale").mockReturnValue("fr");
      let html: string;
      try {
        html=renderToStaticMarkup(Loading === PortalLoading ? React.createElement(PortalLoading) : await StaffLoading());
      } finally { locale.mockRestore(); }
      expect(html).toContain('role="status"');
      expect(html).toContain("Chargement de votre espace");
    } finally {request.cookie="";}
  });
});
