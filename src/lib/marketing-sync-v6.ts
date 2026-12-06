import { emailFingerprint, type Source } from "./marketing-preferences";

/** V6 read-only sync kernel. A provider adapter is trusted only after separate qualification.
 * No network, database writes, sends, or consent changes are performed here. */
export const SYNC_MAX_AGE_MS = 15 * 60 * 1000;
export const SYNC_MAX_PAGES = 1000;
export type SyncMode = "manual_attested" | "verified_provider";
export type SyncEvidence = {
  source: Source;
  mode: SyncMode;
  complete: boolean;
  observedAt: string;
  hashes: readonly string[];
};
export type SyncStatus = "ready" | "missing" | "manual_only" | "incomplete" | "invalid" | "stale";
const isHash = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
export function sourceHealth(source: Source, evidence: SyncEvidence | undefined, now: Date, maxAgeMs = SYNC_MAX_AGE_MS): SyncStatus {
  if (!evidence) return "missing";
  const timestamp = Date.parse(evidence.observedAt);
  const age = now.getTime() - timestamp;
  if (evidence.source !== source || !Number.isFinite(age) || age < 0 ||
      !Number.isFinite(maxAgeMs) || maxAgeMs <= 0 || !Array.isArray(evidence.hashes) ||
      !evidence.hashes.every(isHash)) return "invalid";
  if (evidence.mode === "manual_attested") return "manual_only";
  if (evidence.mode !== "verified_provider") return "invalid";
  if (evidence.complete !== true) return "incomplete";
  return age <= maxAgeMs ? "ready" : "stale";
}
export type ProviderPage = { hashes: readonly string[]; nextCursor: string | null };
export type QualifiedProvider = {
  source: Source;
  /** Must cover all historical and current exclusions, including deletions from the inbox.
   * Adapters must authenticate, verify account identity and ensure consistent pagination.
   * Throw on uncertain coverage; never return an artificial empty page. */
  readPage(cursor: string | null): Promise<ProviderPage>;
};
/** Complete full snapshot only. A failed/partial scan cannot certify freshness. */
export async function collectProviderSnapshot(provider: QualifiedProvider, clock: () => Date = () => new Date()): Promise<SyncEvidence> {
  const observedAt = clock().toISOString(); // conservative start of observation
  const hashes = new Set<string>();
  const seen = new Set<string>();
  let cursor: string | null = null;
  for (let page = 0; page < SYNC_MAX_PAGES; page++) {
    const result = await provider.readPage(cursor);
    if (!result || !Array.isArray(result.hashes) || !result.hashes.every(isHash)) throw new Error("INVALID_PROVIDER_PAGE");
    for (const hash of result.hashes) hashes.add(hash);
    if (result.nextCursor === null) {
      return { source: provider.source, mode: "verified_provider", complete: true, observedAt, hashes: [...hashes].sort() };
    }
    if (typeof result.nextCursor !== "string" || !result.nextCursor.trim() || seen.has(result.nextCursor)) throw new Error("INVALID_PROVIDER_CURSOR");
    seen.add(result.nextCursor);
    cursor = result.nextCursor;
  }
  throw new Error("PROVIDER_PAGINATION_LIMIT");
}
/** Never removes historical exclusions, even if a provider no longer lists them.
 * Fail closed on missing, stale or incomplete source; never use this gate alone
 * as authorization to send: consent, frequency, history and all other gates remain mandatory. */
export function suppressionPreflight(input: {
  now: Date;
  historicalHashes: readonly string[];
  snapshots: Partial<Record<Source, SyncEvidence>>;
  candidateEmail: unknown;
  maxAgeMs?: number;
}) {
  const gmail = sourceHealth("GMAIL", input.snapshots.GMAIL, input.now, input.maxAgeMs);
  const mailsuite = sourceHealth("MAILSUITE", input.snapshots.MAILSUITE, input.now, input.maxAgeMs);
  const candidate = emailFingerprint(input.candidateEmail);
  if (!candidate || !input.historicalHashes.every(isHash)) return { gmail, mailsuite, allowed: false, reason: "invalid_input" as const };
  // Even an incomplete source may contain a valid confirmed exclusion.
  const blocked = input.historicalHashes.includes(candidate) ||
    [input.snapshots.GMAIL, input.snapshots.MAILSUITE].some(s => Array.isArray(s?.hashes) && s.hashes.includes(candidate));
  if (blocked) return { gmail, mailsuite, allowed: false, reason: "suppressed" as const };
  if (gmail !== "ready" || mailsuite !== "ready") return { gmail, mailsuite, allowed: false, reason: "source_not_ready" as const };
  return { gmail, mailsuite, allowed: true, reason: "suppression_checks_passed" as const };
}
