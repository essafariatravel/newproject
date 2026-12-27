import { GROUP_MIN, GROUP_MAX } from "@/lib/group-policy";
import { uuid } from "@/lib/traveller-hub-policy";

export type GroupReceipt = {applicationId:string; reference:string}[];

/** The initial response and a later lookup must satisfy the same contract. */
export function isGroupReceipt(rows:unknown, count?:number): rows is GroupReceipt {
  if (!Array.isArray(rows) || rows.length < GROUP_MIN || rows.length > GROUP_MAX
      || (count !== undefined && rows.length !== count)) return false;
  const ids = new Set<string>();
  const references = new Set<string>();
  for (const row of rows) {
    if (!uuid(row?.applicationId) || typeof row.reference !== "string" || !row.reference.trim()) return false;
    ids.add(row.applicationId.toLowerCase());
    references.add(row.reference.trim());
  }
  return ids.size === rows.length && references.size === rows.length;
}

/** Keep the deadline active through body decoding, including on browsers
 * with AbortController but no static AbortSignal.timeout implementation. */
export function requestTimeout(ms:number): AbortSignal {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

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
