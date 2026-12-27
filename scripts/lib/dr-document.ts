import { createHash } from "node:crypto";

type ExpectedDocument = { size: number; sha256: string | null; mime: string };

/** HTTP can omit Content-Length. Check the actual decoded stream against the
 * authenticated database restore and never write or log a private document. */
export async function verifiedRecoveryDocument(response: Response, expected: ExpectedDocument): Promise<boolean> {
  const stated = response.headers.get("content-length");
  const mime = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (response.status !== 200 || !response.body || !Number.isSafeInteger(expected.size) || expected.size <= 0 ||
      !expected.sha256 || !/^[0-9a-f]{64}$/.test(expected.sha256) || !expected.mime || mime !== expected.mime.toLowerCase() ||
      (stated !== null && stated !== String(expected.size))) {
    await response.body?.cancel().catch(()=>undefined);
    return false;
  }
  const reader = response.body.getReader();
  const digest = createHash("sha256");
  let count = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > expected.size) return false;
      digest.update(value);
    }
    return count === expected.size && digest.digest("hex") === expected.sha256;
  } catch {
    return false;
  } finally {
    await reader.cancel().catch(()=>undefined);
    reader.releaseLock();
  }
}
