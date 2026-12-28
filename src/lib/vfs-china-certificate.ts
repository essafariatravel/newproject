/**
 * VFS China mail-to-application matching rules.
 *
 * Pure, side-effect-free gate. A message is never itself proof of the final
 * visa sticker, but ESSAFARIA explicitly treats the official online-review
 * certificate as a completed B2B service. Only a unique, pre-linked VISA OS
 * application is eligible for the business decision workflow.
 *
 * This does not read Gmail, mutate statuses, or authorize an HTTP endpoint.
 */
export const VFS_CHINA_SENDER = "service@visaforchina.org";
export const VFS_CHINA_ALIAS = "visa@essafariavoyages.com";
export const VFS_CHINA_REFERENCE = /^ALG[A-Z0-9]{10,26}$/;
/** Staff may pre-enter the VFS numeric Application Form No. (available earlier). */
export const VFS_CHINA_BINDING_REFERENCE = /^(?:ALG[A-Z0-9]{10,26}|[0-9]{12,24})$/;
export const VFS_CHINA_PASSPORT_TYPES = ["PASSPORT", "COD-PASS"] as const;
export const VFS_CHINA_PASSPORT_STATUSES = ["UPLOADED", "ACCEPTED", "UNDER_REVIEW"] as const;

export interface VfsChinaMailMetadata {
  from: string;
  recipients: readonly string[];
  subject: string;
  body: string;
  pdfFilename: string;
  /** Must come from a verified server-side Gmail authentication result. */
  gmailDmarcVerified: boolean;
}

export interface VfsChinaCertificate {
  reference: string;
  applicationFormNumber: string;
  passportNumber: string;
}

export interface ChinaApplicationCandidate {
  applicationId: string;
  agencyId: string;
  destinationIso2: string;
  statusCode: string;
  isTerminal: boolean;
  /** Optional record created when the VFS application is submitted. */
  vfsReference: string | null;
  /** Sensitive passport number; use only for a transient server-side match. */
  passportNumber: string | null;
  /** True only when passport_mrz_evidence exists after successful ICAO checks. */
  passportOcrVerified: boolean;
}

export type VfsMatchResult =
  | { state: "MATCHED"; applicationId: string; agencyId: string }
  | { state: "IGNORED_OFFLINE" }
  | { state: "REVIEW_REQUIRED"; reason:
      "UNVERIFIED_MAIL" | "INCONSISTENT_CERTIFICATE" | "MISSING_IDENTIFIER" |
      "AMBIGUOUS_MATCH" | "NOT_ELIGIBLE" | "OCR_NOT_VERIFIED" };

function mailbox(raw: string): string {
  const value = raw.trim();
  return (value.match(/^[^<>\r\n]*<([^<>\s]+)>$/)?.[1] ?? value).toLowerCase();
}
function normalizedId(raw: string): string {
  return raw.replace(/\s+/g, "").trim().toUpperCase();
}
function uniqueIdentifier(candidates: readonly string[], format: RegExp): string | null {
  const values = new Set(candidates.map((value) => value.toUpperCase()));
  const [value] = values;
  return values.size === 1 && value !== undefined && format.test(value) ? value : null;
}

function certificateField(text: string, labels: RegExp, format: RegExp): string | null {
  return uniqueIdentifier(Array.from(text.matchAll(labels), (label) => {
    const afterLabel = text.slice(label.index + label[0].length);
    // A value may be on the next line. Require the entire value line so a
    // missing passport cannot be inferred from a following contact label.
    return afterLabel.match(/^[^\S\r\n]*[:：]?\s*([A-Za-z0-9]+)[^\S\r\n]*(?:\r?\n|$)/)?.[1] ?? "";
  }), format);
}

// A receipt can quote a completion notice alongside an adverse decision.
const requiresReview = /(?:^|[^\p{L}\p{N}_])(?:preliminary|provisional|draft|incomplete|pending\s+review|not\s+(?:completed|approved|accepted|successful|valid)|rejected|rejection|refused|refusal|denied|denial|cancell?ed|cancel(?:lation)?|withdrawn|declined|invalidated|unsuccessful|failed|revoked|refusée?|rejetée?|annulée?)(?![\p{L}\p{N}_])|初审|预审|草稿|未完成|拒签|拒绝|取消|驳回|未通过|不通过|未批准|不予受理|撤销|作废|失败/iu;

/** Require a standalone official heading before the decision workflow.
 * The existing read-only synthetic probe sends only the three structured fields. */
export function hasVfsCertificateHeading(text: string): boolean {
  return text.split(/[\r\n]+/).some(line =>
    /^(?:签证申请凭证(?:\s*Visa Application Certificate)?|Visa Application Certificate(?:\s*签证申请凭证)?)$/i
      .test(line.trim().replace(/\s+/g, " ")));
}

/** Extract from the PDF's text layer (never infer a passport from a contact name). */
export function parseVfsCertificateText(text: string): VfsChinaCertificate | null {
  if (requiresReview.test(text.normalize("NFC"))) return null;
  const reference = certificateField(text,
    /(?:凭证号码(?:\s*Certificate\s*No\.)?|\bCertificate\s*No\.(?:\s*凭证号码)?)/gi,
    VFS_CHINA_REFERENCE);
  const applicationFormNumber = certificateField(text,
    /(?:申请表编号(?:\s*Application\s*Form\s*No\.)?|\bApplication\s*Form\s*No\.(?:\s*申请表编号)?)/gi,
    /^[0-9]{12,24}$/);
  const passportNumber = certificateField(text,
    /(?:护照号码(?:\s*Passport\s*No\.)?|\bPassport\s*No\.(?:\s*护照号码)?)/gi,
    /^[A-Z0-9]{5,16}$/);
  if (!reference || !applicationFormNumber || !passportNumber) return null;
  return { reference, applicationFormNumber, passportNumber };
}

/** Only match the known, authenticated VFS template; reject forwarded/spoofed messages. */
export function inspectVfsChinaMail(mail: VfsChinaMailMetadata): string | null {
  if (!mail.gmailDmarcVerified ||
      mailbox(mail.from) !== VFS_CHINA_SENDER ||
      !mail.recipients.map(mailbox).includes(VFS_CHINA_ALIAS) ||
      !/^online review completed(?:\s*\/\s*线上审核完成)?$/i.test(mail.subject.trim()) ||
      requiresReview.test(mail.body.normalize("NFC"))) return null;
  const reference = uniqueIdentifier(
    Array.from(mail.body.matchAll(/\b(ALG[A-Z0-9]{10,})\b/gi), (match) => match[1]!),
    VFS_CHINA_REFERENCE,
  );
  const filenameReference = mail.pdfFilename.trim().toUpperCase().match(/^(ALG[A-Z0-9]{10,26})(?:\s*\(\d+\))?\.PDF$/)?.[1];
  const completed = mail.body.match(/\bApplication\s+(ALG[A-Z0-9]{10,26})\s+has\s+completed\s+the\s+online\s+review\b/i);
  if (!reference || reference !== filenameReference || completed?.[1]?.toUpperCase() !== reference) return null;
  return reference;
}

/**
 * No text layer, missing passport or conflicting matches => no status change.
 * Multiple offline certificates are safe: a nonmatching message is ignored.
 */
export function matchVfsChinaCertificate(
  mail: VfsChinaMailMetadata,
  certificate: VfsChinaCertificate | null,
  candidates: readonly ChinaApplicationCandidate[],
): VfsMatchResult {
  const mailReference = inspectVfsChinaMail(mail);
  if (!mailReference) return { state: "REVIEW_REQUIRED", reason: "UNVERIFIED_MAIL" };
  if (!certificate || certificate.reference !== mailReference)
    return { state: "REVIEW_REQUIRED", reason: "INCONSISTENT_CERTIFICATE" };

  const linked = candidates.filter((c) => c.vfsReference &&
    (normalizedId(c.vfsReference) === certificate.reference ||
     normalizedId(c.vfsReference) === certificate.applicationFormNumber));
  if (!linked.length) return { state: "IGNORED_OFFLINE" };
  if (linked.length !== 1) return { state: "REVIEW_REQUIRED", reason: "AMBIGUOUS_MATCH" };

  const match = linked[0]!;
  if (!match.passportNumber) return { state: "REVIEW_REQUIRED", reason: "MISSING_IDENTIFIER" };
  if (!match.passportOcrVerified) return { state: "REVIEW_REQUIRED", reason: "OCR_NOT_VERIFIED" };
  if (normalizedId(match.passportNumber) !== normalizedId(certificate.passportNumber))
    return { state: "REVIEW_REQUIRED", reason: "INCONSISTENT_CERTIFICATE" };
  if (match.destinationIso2 !== "CN" || match.isTerminal || !["IN_PROCESS", "EMBASSY_SENT"].includes(match.statusCode))
    return { state: "REVIEW_REQUIRED", reason: "NOT_ELIGIBLE" };
  if (!match.applicationId || !match.agencyId)
    return { state: "REVIEW_REQUIRED", reason: "MISSING_IDENTIFIER" };
  return { state: "MATCHED", applicationId: match.applicationId, agencyId: match.agencyId };
}
