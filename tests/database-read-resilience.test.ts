import { describe, expect, it, vi } from "vitest";
import { databaseConnectionFailure, retryDatabaseRead } from "@/lib/database-read-resilience";

describe("Database read resilience", () => {
  it("recognizes a Drizzle-wrapped PostgreSQL connection failure", () => {
    const cause = Object.assign(new Error("Failed to connect to database: {:error, :timeout}"), { code: "08006" });
    expect(databaseConnectionFailure(new Error("Failed query: select count(*)", { cause }))).toBe("08006");
  });
  it("never treats permissions, schema errors or statement timeouts as connectivity failures", () => {
    for (const code of ["42501", "42P01", "23505", "57014", "28P01"]) {
      expect(databaseConnectionFailure({ code })).toBeNull();
    }
    expect(databaseConnectionFailure({ message: "arbitrary timeout" })).toBeNull();
    const cycle: { cause?: unknown } = {}; cycle.cause = cycle;
    expect(databaseConnectionFailure(cycle)).toBeNull();
  });
  it("retries a fast read failure once, with a bounded jitter", async () => {
    const read = vi.fn().mockRejectedValueOnce({ cause: { code: "08006" } }).mockResolvedValueOnce(12);
    const sleep = vi.fn(async (_ms: number) => {});
    const onRetry = vi.fn();
    expect(await retryDatabaseRead(read, { now: () => 0, sleep, onRetry, random: () => 0.5 })).toBe(12);
    expect(read).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(300);
    expect(onRetry).toHaveBeenCalledWith("08006");
  });
  it("does not retry a slow failure, a permanent failure, or a second failure", async () => {
    const slow = vi.fn().mockRejectedValue({ code: "08006" });
    let t = 0;
    await expect(retryDatabaseRead(slow, { now: () => (t += 5000) })).rejects.toEqual({ code: "08006" });
    expect(slow).toHaveBeenCalledTimes(1);
    const permanent = vi.fn().mockRejectedValue({ code: "42501" });
    await expect(retryDatabaseRead(permanent)).rejects.toEqual({ code: "42501" });
    expect(permanent).toHaveBeenCalledTimes(1);
    const down = vi.fn().mockRejectedValue({ code: "08006" });
    await expect(retryDatabaseRead(down, { now: () => 0, sleep: async () => {} })).rejects.toEqual({ code: "08006" });
    expect(down).toHaveBeenCalledTimes(2);
  });
});
