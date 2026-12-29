import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const after = vi.fn<(fn: () => Promise<void>) => void>();
const worker = vi.fn();
const check = vi.fn();
const log = vi.fn();
const readiness = vi.fn();
let dispatch: typeof import("@/app/api/visa-os-mail-dispatch/route").GET;
const cron = "synthetic-cron-test-only".repeat(2);
const counters = { claimed: 1, accepted: 1, failed: 0, uncertain: 0, cancelled: 0, ready: 0 };
const request = (key = cron) => new Request("https://example.invalid/api/visa-os-mail-dispatch", {
  headers: { authorization: "Bearer " + key },
});

beforeAll(async () => {
  // These mocks must stay local. The rest of the suite shares a module registry.
  vi.resetModules();
  vi.doMock("next/server", () => ({ after }));
  vi.doMock("@/lib/visa-os-gmail/worker", () => ({ runMailWorker: worker }));
  vi.doMock("@/lib/visa-os-gmail/gmail.mjs", () => ({ gmailReadiness: readiness }));
  vi.doMock("@/lib/integrity", () => ({ runIntegrityChecks: check }));
  vi.doMock("@/lib/observability", () => ({ logEvent: log }));
  dispatch = (await import("@/app/api/visa-os-mail-dispatch/route")).GET;
});
afterAll(() => {
  vi.doUnmock("next/server");
  vi.doUnmock("@/lib/visa-os-gmail/worker");
  vi.doUnmock("@/lib/visa-os-gmail/gmail.mjs");
  vi.doUnmock("@/lib/integrity");
  vi.doUnmock("@/lib/observability");
  vi.resetModules();
});
beforeEach(() => {
  for (const mock of [after, worker, check, log, readiness]) mock.mockReset();
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("DATABASE_SCHEMA", "visa_os");
  vi.stubEnv("HEALTHCHECK_TOKEN", "x".repeat(48));
  vi.stubEnv("CRON_SECRET", cron);
  readiness.mockReturnValue({ ready: true });
  worker.mockResolvedValue(counters);
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("the existing authenticated mail tick", () => {
  it.each(["unknown caller", "preview", "unconfigured mail", "weak cron key"])(
    "leaves both operations untouched for %s", async scenario => {
      if (scenario === "preview") vi.stubEnv("VERCEL_ENV", "preview");
      if (scenario === "unconfigured mail") readiness.mockReturnValue({ ready: false });
      if (scenario === "weak cron key") vi.stubEnv("CRON_SECRET", "tiny");
      const response = await dispatch(request(scenario === "unknown caller" ? "z".repeat(cron.length) : scenario === "weak cron key" ? "tiny" : cron));
      expect(response.status).toBe(404);
      expect(worker).not.toHaveBeenCalled();
      expect(after).not.toHaveBeenCalled();
      expect(check).not.toHaveBeenCalled();
    },
  );

  it.each(["wrong schema", "missing operator key", "short operator key"])(
    "does not schedule a read with %s", async scenario => {
      if (scenario === "wrong schema") vi.stubEnv("DATABASE_SCHEMA", "visa_os_preview");
      else vi.stubEnv("HEALTHCHECK_TOKEN", scenario === "short operator key" ? "tiny" : undefined);
      expect((await dispatch(request())).status).toBe(200);
      expect(after).not.toHaveBeenCalled();
      expect(check).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["healthy", "info"], ["degraded", "warning"], ["violation", "critical"], ["unavailable", "error"],
  ])("logs the separate %s result after the response", async (status, severity) => {
    check.mockResolvedValue({ status, checks: { privateTest: "do-not-log" } });
    const response = await dispatch(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual(counters);
    expect(worker).toHaveBeenCalledExactlyOnceWith(true);
    expect(after).toHaveBeenCalledTimes(1);
    expect(check).not.toHaveBeenCalled();
    await after.mock.calls[0]![0]();
    expect(check).toHaveBeenCalledExactlyOnceWith();
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      eventName: "integrity.scheduled", result: status, severity, durationMs: expect.any(Number),
    }));
    expect(JSON.stringify(log.mock.calls)).not.toContain("do-not-log");
    expect(worker).toHaveBeenCalledTimes(1);
  });

  it("keeps the mail failure response and still checks integrity", async () => {
    worker.mockRejectedValue(new Error("do-not-log"));
    check.mockResolvedValue({ status: "healthy" });
    const response = await dispatch(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "dispatch_unavailable" });
    await after.mock.calls[0]![0]();
    expect(check).toHaveBeenCalledTimes(1);
    expect(worker).toHaveBeenCalledTimes(1);
  });

  it("reports only a safe failure if a probe throws", async () => {
    check.mockRejectedValue(new Error("do-not-log"));
    expect((await dispatch(request())).status).toBe(200);
    await after.mock.calls[0]![0]();
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ result: "unavailable", severity: "error" }));
    expect(JSON.stringify(log.mock.calls)).not.toContain("do-not-log");
    expect(worker).toHaveBeenCalledTimes(1);
  });

  it("keeps a successful response if scheduling fails", async () => {
    after.mockImplementation(() => { throw new Error("do-not-log"); });
    const response = await dispatch(request());
    expect(await response.json()).toEqual(counters);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ result: "unavailable", severity: "error" }));
    expect(JSON.stringify(log.mock.calls)).not.toContain("do-not-log");
    expect(check).not.toHaveBeenCalled();
  });

  it("never lets a logging failure reject the background job", async () => {
    log.mockImplementation(() => { throw new Error("unavailable"); });
    check.mockResolvedValue({ status: "healthy" });
    expect((await dispatch(request())).status).toBe(200);
    await expect(after.mock.calls[0]![0]()).resolves.toBeUndefined();
    expect(worker).toHaveBeenCalledTimes(1);
  });
});
