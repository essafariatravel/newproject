/** One bounded read. A timeout, unlike a null result, can never authorize a retry. */
export async function readReceiptOnce<T>(
  read: () => Promise<T | null>,
  timeoutMs = 12000,
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Receipt timeout")), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

type Outcome<T> =
  | {state:"received"; receipt:T}
  | {state:"missing" | "unavailable" | "offline" | "stopped"};

/** Never resubmit here. An in-flight commit can be invisible to the first lookup. */
export async function reconcileReceipt<T>(
  read: () => Promise<T | null>,
  online: () => boolean,
  signal: AbortSignal,
  intervals: readonly number[] = [0, 1500, 3000],
): Promise<Outcome<T>> {
  for (const delay of intervals) {
    if (signal.aborted) return {state:"stopped"};
    if (!online()) return {state:"offline"};
    if (delay) {
      await new Promise<void>(resolve => {
        const timer = setTimeout(done, delay);
        function done() {
          clearTimeout(timer);
          signal.removeEventListener("abort", done);
          resolve();
        }
        signal.addEventListener("abort", done, {once:true});
      });
    }
    if (signal.aborted) return {state:"stopped"};
    if (!online()) return {state:"offline"};
    try {
      const receipt = await readReceiptOnce(read);
      if (signal.aborted) return {state:"stopped"};
      if (receipt !== null) return {state:"received", receipt};
    } catch {
      if (signal.aborted) return {state:"stopped"};
      return {state: online() ? "unavailable" : "offline"};
    }
  }
  return {state:"missing"};
}
