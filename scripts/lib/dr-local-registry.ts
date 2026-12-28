import { copyFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import review from "../../docs/operations/vfs-china-review.json";
import { requiredDrTables } from "./dr-safety";

// Synthetic drills only. File selection never runs SQL or modifies the live ledger.
export async function prepareLocalDrRegistry(scratch: string) {
  const root = path.resolve("migrations");
  const baseline = path.join(scratch, "before-vfs");
  const delta = path.join(scratch, "vfs-only");
  const names = new Map<string, string>();
  const vfs = path.join(root, "vfs-china");
  const pending = Object.keys(review.pendingInOrder);
  for (const directory of [root, path.join(root, "candidates"), vfs]) {
    for (const name of await readdir(directory)) {
      if (!name.endsWith(".sql")) continue;
      if (!(directory === vfs ? pending : review.registryNames).includes(name)) {
        throw new Error("Unreviewed SQL filename or location in the synthetic registry");
      }
      if (names.has(name)) throw new Error("Duplicate SQL filename in the synthetic registry");
      names.set(name, path.join(directory, name));
    }
  }
  if (names.size !== 44 || pending.length !== 4 || review.registryNames.length !== 40) throw new Error("Unreviewed synthetic migration set");
  requiredDrTables([...names.keys()]);
  await mkdir(baseline);
  await mkdir(delta);
  for (const [name, source] of names) {
    const directory = review.registryNames.includes(name) ? baseline : delta;
    await copyFile(source, path.join(directory, name));
  }
  return { baseline, delta, hashes: review.pendingInOrder };
}
