import { describe, expect, it, vi } from "vitest";
import { emailFingerprint } from "@/lib/marketing-preferences";
import { collectProviderSnapshot, sourceHealth, suppressionPreflight, type SyncEvidence } from "@/lib/marketing-sync-v6";

const now = new Date("2026-12-06T12:00:00Z");
const hash = emailFingerprint("blocked@example.com")!;
const snapshot = (source: SyncEvidence["source"], patch: Partial<SyncEvidence> = {}): SyncEvidence => ({
  source, mode: "verified_provider", complete: true, observedAt: now.toISOString(), hashes: [], ...patch,
});
const check = (snapshots: Partial<Record<SyncEvidence["source"], SyncEvidence>>, historicalHashes: string[] = [], candidateEmail = "ok@example.com") =>
  suppressionPreflight({ now, snapshots, historicalHashes, candidateEmail });

describe("V6 marketing suppression sync", () => {
  it("passes suppression gate only with both fresh, complete provider snapshots", () => {
    expect(check({ GMAIL: snapshot("GMAIL"), MAILSUITE: snapshot("MAILSUITE") }).allowed).toBe(true);
    expect(check({ GMAIL: snapshot("GMAIL") }).allowed).toBe(false);
  });
  it("never treats a manual attestation as automatic provider coverage", () => {
    const manual = snapshot("MAILSUITE", { mode: "manual_attested" });
    expect(sourceHealth("MAILSUITE", manual, now)).toBe("manual_only");
    expect(check({ GMAIL: snapshot("GMAIL"), MAILSUITE: manual }).allowed).toBe(false);
  });
  it("rejects stale, future, partial, malformed and mismatched evidence", () => {
    const cases = [
      snapshot("GMAIL", { observedAt: "2026-12-06T11:44:59Z" }),
      snapshot("GMAIL", { observedAt: "2026-12-06T12:00:01Z" }),
      snapshot("GMAIL", { complete: false }),
      snapshot("GMAIL", { hashes: ["not-a-hash"] }),
      snapshot("MAILSUITE"),
    ];
    for (const evidence of cases) expect(check({ GMAIL: evidence, MAILSUITE: snapshot("MAILSUITE") }).allowed).toBe(false);
  });
  it("preserves historical exclusions even when both providers return empty", () => {
    expect(check({ GMAIL: snapshot("GMAIL"), MAILSUITE: snapshot("MAILSUITE") }, [hash], " BLOCKED@example.com ").reason).toBe("suppressed");
  });
  it("blocks on a confirmed exclusion from either provider, including partial results", () => {
    expect(check({ GMAIL: snapshot("GMAIL", { complete: false, hashes: [hash] }) }, [], "blocked@example.com").reason).toBe("suppressed");
  });
  it("rejects invalid recipient or corrupt registry", () => {
    expect(check({}, [], "bad").reason).toBe("invalid_input");
    expect(check({}, ["broken"]).reason).toBe("invalid_input");
  });
  it("paginates completely and deduplicates without storing raw addresses", async () => {
    const readPage = vi.fn().mockResolvedValueOnce({ hashes: [hash], nextCursor: "next" }).mockResolvedValueOnce({ hashes: [hash], nextCursor: null });
    const result = await collectProviderSnapshot({ source: "GMAIL", readPage }, () => now);
    expect(readPage.mock.calls).toEqual([[null], ["next"]]);
    expect(result.hashes).toEqual([hash]);
    expect(result.complete).toBe(true);
  });
  it("rejects pagination loops, malformed pages and provider errors", async () => {
    await expect(collectProviderSnapshot({ source: "GMAIL", readPage: async () => ({ hashes: [], nextCursor: "loop" }) }, () => now)).rejects.toThrow("INVALID_PROVIDER_CURSOR");
    await expect(collectProviderSnapshot({ source: "GMAIL", readPage: async () => ({ hashes: ["bad"], nextCursor: null }) }, () => now)).rejects.toThrow("INVALID_PROVIDER_PAGE");
    await expect(collectProviderSnapshot({ source: "GMAIL", readPage: async () => { throw new Error("UNAVAILABLE"); } }, () => now)).rejects.toThrow("UNAVAILABLE");
  });
});
