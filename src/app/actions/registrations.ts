"use server";

/**
 * PUBLIC agency registration action.
 *
 * This endpoint is intentionally unauthenticated. Every defense lives
 * server-side: locale resolution, honeypot + render-time anti-automation
 * traps, strict whitelisted input (mass-assignment protection), localized
 * zod validation, server-side file type/content/size checks, rate limiting
 * and duplicate detection (in the service). The request can NEVER set role,
 * permissions, agency ID, approval status, wallet balance, credit or
 * internal notes — those fields do not exist in the input model.
 */
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { singleCampaignCode } from "@/lib/registration-campaign";
import { recordAudit } from "@/lib/audit";
import { registrationCopy, resolveLocale, type RegistrationCopy } from "@/lib/i18n";
import {
  fieldErrorsFrom,
  registrationFormSchema,
  submitAgencyRegistration,
} from "@/lib/registrations";
import { AppError } from "@/lib/types";
import { readPublishedLegal } from "@/lib/legal";
import { publicBrandCopy } from "@/lib/public-brand-copy";
import { safeErrorCode } from "@/lib/safe-error";
import {validReferralCode} from "@/lib/growth-2027";
import { assertPublicBotProtection, publicClientIp } from "@/lib/bot-protection";
import { botProtectionError } from "@/lib/bot-protection-copy";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limit";
import { assessRegistrationPhone, normalizeRegistrationEmail, normalizeRegistrationName, registrationProblems } from "@/lib/registration-contact";
import { registrationFields, type RegistrationDraft } from "@/lib/registration-draft";
import { registrationProblemText } from "@/app/(public)/agency/register/registration-ui";


export interface RegistrationFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

/** Pull ONE whitelisted scalar field; never spread FormData into models. */
function field(formData: FormData, key: string): string | undefined {
  const v = formData.get(key);
  return typeof v === "string" && v !== "" ? v : undefined;
}

function localizedError(code: string, errors: RegistrationCopy["errors"]): string {
  switch (code) {
    case "DUPLICATE":
      return errors.duplicate;
    case "RATE_LIMITED":
      return errors.rateLimited;
    case "FILE_TOO_LARGE":
      return errors.fileTooLarge;
    case "FILE_TYPE":
    case "FILE_TOO_MANY":
    case "FILE_DUPLICATE":
      return errors.fileType;
    case "FILE_CONTENT":
      return errors.fileContent;
    case "FILE_NAME":
      return errors.fileName;
    default:
      return errors.generic;
  }
}

export async function submitRegistrationAction(
  _prev: RegistrationFormState,
  formData: FormData,
): Promise<RegistrationFormState> {
  const locale = resolveLocale(formData.get("locale"));
  const copy = registrationCopy(locale);
  let hdrs: Headers | null = null;
  try {
    hdrs = await headers();
  } catch {
    // outside a request scope (tests) — IP-based heuristics degrade gracefully
  }
  try { await assertPublicBotProtection(formData, "agency_registration", hdrs ?? new Headers()); }
  catch (error) { return { error: botProtectionError(locale, error) }; }
  const ip = hdrs ? publicClientIp(hdrs) : null;

  // Anti-automation 1 — honeypot: invisible to humans, filled by bots.
  // Silently "accepted" so bots learn nothing; nothing is persisted.
  const honeypot = formData.get("fax");
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    await recordAudit({
      actor: null,
      action: "AGENCY_REGISTRATION_SPAM",
      entity: "agency_registration",
      metadata: { trap: "honeypot" },
      ipAddress: ip,
    });
    redirect(`/agency/register/success?lang=${locale}`);
  }

  // Anti-automation 2 — render-time trap: a real partnership request takes a moment.
  const renderedAt = Number(formData.get("renderedAt"));
  if (Number.isFinite(renderedAt) && renderedAt > 0 && Date.now() - renderedAt < 1500) {
    return { error: copy.errors.tooFast };
  }

  // Strict whitelisted input — privileged keys simply do not exist here.
  const draft = Object.fromEntries(registrationFields.map(name => [name, field(formData, name) ?? ""])) as RegistrationDraft;
  const phone = assessRegistrationPhone(draft.phone, draft.phoneCountry);
  const issues = registrationProblems(draft, phone);
  const fieldErrors: Record<string, string> = {};
  for (const name of registrationFields) {
    const problem = issues[name];
    if (problem) fieldErrors[name] = registrationProblemText(locale, copy.errors, problem);
  }
  const firstError = Object.values(fieldErrors)[0];
  if (firstError) return { error: firstError, fieldErrors };

  const schema = registrationFormSchema(copy.errors);
  const parsed = schema.safeParse({
    legalName: draft.legalName,
    contactFirstName: normalizeRegistrationName(draft.contactFirstName),
    contactLastName: normalizeRegistrationName(draft.contactLastName),
    city: draft.city,
    phone: phone.status === "valid" ? phone.e164 : undefined,
    email: normalizeRegistrationEmail(draft.email),
    terms: field(formData, "terms"),
    privacy: field(formData, "privacy"),
    accuracy: field(formData, "accuracy"),
  });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFrom(parsed.error);
    return { error: Object.values(fieldErrors)[0] ?? copy.errors.required, fieldErrors };
  }

  // Administrative files are accepted only through a scoped Staff-issued follow-up link.

  let reference: string;
  try {
    if (!await consumeAuthRateLimit("registration-identity", parsed.data.email.normalize("NFKC").toLowerCase(), 5, 60 * 60_000)) {
      return { error: copy.errors.rateLimited };
    }
    const [terms, privacy] = await Promise.all([readPublishedLegal("terms",locale),readPublishedLegal("privacy",locale)]);
    if (!terms || !privacy) return {error:publicBrandCopy(locale).legalMissing};
    const acceptedTermsId = field(formData, "termsVersionId");
    const acknowledgedPrivacyId = field(formData, "privacyVersionId");
    if (
      Number(field(formData, "termsVersion")) !== terms.version ||
      Number(field(formData, "privacyVersion")) !== privacy.version ||
      acceptedTermsId !== terms.id ||
      acknowledgedPrivacyId !== privacy.id
    ) {
      return { error: publicBrandCopy(locale).legalChanged };
    }
    const submitted = await submitAgencyRegistration({
      data: {
        ...parsed.data,
        locale,
        campaignCode: singleCampaignCode(formData.getAll("vos")),
        referralCode:formData.get("referralConsent")==="on"&&validReferralCode(formData.get("referralCode"))?String(formData.get("referralCode")):null,
        legalConsentVersions: {
          terms: {
            id: terms.id,
            version: terms.version,
            effectiveAt: terms.effectiveAt.toISOString(),
          },
          privacy: {
            id: privacy.id,
            version: privacy.version,
            effectiveAt: privacy.effectiveAt.toISOString(),
          },
          locale,
        },
      },
      files: [],
      ipAddress: ip,
    });
    reference = submitted.reference;
  } catch (err) {
    if (err instanceof AppError) {
      if (err.code === "LEGAL_CHANGED") return { error: publicBrandCopy(locale).legalChanged };
      return { error: localizedError(err.code, copy.errors) };
    }
    console.error("[registrations] submission failed", safeErrorCode(err) ?? "unknown");
    return { error: copy.errors.generic };
  }
  redirect(`/agency/register/success?ref=${encodeURIComponent(reference)}&lang=${locale}`);
}
