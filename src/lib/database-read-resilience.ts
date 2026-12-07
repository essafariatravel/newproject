/** Only for explicitly idempotent reads; never wrap a write or transaction. */
const transientCodes = new Set(["08000","08001","08003","08006","08007","57P01","57P02","57P03","53300","ECONNRESET","ECONNREFUSED","ETIMEDOUT","EPIPE","EAI_AGAIN"]);
const connectionTimeout = /^(?:timeout exceeded when trying to connect|connection terminated due to connection timeout|connection terminated unexpectedly|failed to connect to database: \{:error, :timeout\})$/i;

export function databaseConnectionFailure(error: unknown): string | null {
  const seen = new Set<object>();
  let current = error;
  for (let depth = 0; depth < 8 && current && typeof current === "object"; depth++) {
    if (seen.has(current)) break;
    seen.add(current);
    const value = current as { code?: unknown; message?: unknown; cause?: unknown };
    if (typeof value.code === "string" && transientCodes.has(value.code)) return value.code;
    if (typeof value.message === "string" && connectionTimeout.test(value.message.trim())) return "DB_CONNECTION_TIMEOUT";
    current = value.cause;
  }
  return null;
}

type RetryOptions = {
  onRetry?: (code: string) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

export async function retryDatabaseRead<T>(read: () => PromiseLike<T>, options: RetryOptions = {}): Promise<T> {
  const now = options.now ?? Date.now;
  const start = now();
  try {
    return await read();
  } catch (error) {
    const code = databaseConnectionFailure(error);
    // Do not queue another attempt after a slow failure. The client backs off
    // instead, and no parallel timeout races leave abandoned queries running.
    if (!code || now() - start >= 4_000) throw error;
    options.onRetry?.(code);
    const delay = 200 + Math.floor((options.random ?? Math.random)() * 200);
    await (options.sleep ?? (ms => new Promise<void>(resolve => setTimeout(resolve, ms))))(delay);
    return await read();
  }
}
