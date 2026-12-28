import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RecoveryForm } from "@/app/(public)/forgot-password/recovery-form";
import * as challenge from "@/components/turnstile-field";
import * as recovery from "@/lib/account-recovery";
import { identityT } from "@/lib/identity-copy";
import { localizeError } from "@/lib/i18n-content";
import { requestRecoveryAction, resetAccessAction } from "@/app/actions/recovery";
import { request } from "./helpers/request";
describe("localized recovery failures", () => {
  it("exposes the daily limit only as a localized form error, without account or link data", async () => {
    const service = vi.spyOn(recovery, "requestAccountRecovery")
      .mockResolvedValueOnce(recovery.RECOVERY_ACKNOWLEDGEMENT)
      .mockResolvedValueOnce(recovery.RECOVERY_LIMIT_REACHED);
    try {
      const form = new FormData();
      form.set("identifier", "recovery-feedback@example.invalid");
      const accepted = await requestRecoveryAction({}, form);
      expect(Object.keys(accepted)).toEqual(["message"]);
      expect(identityT("fr")(accepted.message!)).toContain("Si le compte est éligible");
      expect(identityT("ar")(accepted.message!)).toContain("إذا كان الحساب");
      expect(identityT("en")(accepted.message!)).toContain("If the account is eligible");
      const limited = await requestRecoveryAction(accepted, form);
      expect(Object.keys(limited)).toEqual(["error"]);
      expect(identityT("fr")(limited.error!)).toMatch(/3 demandes par jour.*minuit.*Alger/);
      expect(identityT("ar")(limited.error!)).toMatch(/3 طلبات.*منتصف الليل.*الجزائر/);
      expect(identityT("en")(limited.error!)).toMatch(/3 requests.*midnight.*Algiers/);
      expect(JSON.stringify([accepted, limited])).not.toMatch(/@|https?:|reset-access/);
    } finally { service.mockRestore(); }
  });
  it("localizes reset mismatch through the real action", async () => {
    request.cookie="ar";
    try {
      const form = new FormData(); form.set("password","Password-123"); form.set("confirm","Mismatch-123");
      const result = await resetAccessAction({},form);
      expect(result.error).toBe("تأكيد كلمة المرور لا يطابق كلمة المرور الجديدة.");
    } finally {request.cookie="";}
  });
  it("renders the fourth request as an accessible inline error instead of a success notice", async () => {
    const service = vi.spyOn(recovery, "requestAccountRecovery").mockResolvedValueOnce(recovery.RECOVERY_LIMIT_REACHED);
    const hook = vi.spyOn(challenge, "useProtectedAction");
    try {
      const form = new FormData();
      form.set("identifier", "form-only@example.invalid");
      const state = await requestRecoveryAction({}, form);
      expect(state.error).toBeTruthy();
      hook.mockReturnValue({
        state, formAction: vi.fn(), pending: false, verified: false, setVerified: vi.fn(), challenge: { current: null },
      });
      for (const locale of ["fr", "ar", "en"] as const) {
        const markup = renderToStaticMarkup(createElement(RecoveryForm, {
          locale, botConfig: { enabled: false, siteKey: "" }, pendingLabel: "…",
        }));
        expect(markup).toContain('aria-describedby="recovery-error"');
        expect(markup).toContain('id="recovery-error" role="alert"');
        expect(markup).toContain(identityT(locale)(state.error!));
        expect(markup).not.toMatch(/class="access-status"|form-only@|reset-access\//);
      }
    } finally {
      hook.mockRestore();
      service.mockRestore();
    }
  });
  it("uses a localized safe fallback for a dynamic validation error", () => {
    expect(localizeError("fr","String must contain at least 15 character(s)")).toBe("Vérifiez les champs du formulaire et réessayez.");
  });
});
