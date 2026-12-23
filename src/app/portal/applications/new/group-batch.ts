import {fileNameProblem} from "@/lib/filename";
import {groupWithinBudget} from "@/lib/group-policy";

export function groupFileIssue(files: File[]) {
  if (files.length > 3 || files.some(f => f.size < 1 || f.size > 2097152)) return "limit";
  if (files.some(f => !/\.(pdf|jpe?g|png|webp|docx?)$/i.test(f.name) || fileNameProblem(f.name))) return "format";
  return null;
}

type Owner = {key:number; files:Record<string,File[]>};
export type BatchRow = {file: File; owner: number | null};

// Explicit, distinct recipients only. Never infer identity from a filename or list order.
// Build the next roster atomically. The normal server ownership check still applies.
export function assignGroupFiles<T extends Owner>(members:T[], type:string, rows:BatchRow[]) {
  const plan = new Map<number,File>();
  const oldFiles = members.flatMap(member => Object.values(member.files).flat());
  const seen = new Set(oldFiles);
  let bytes = oldFiles.reduce((sum, file) => sum + file.size, 0);
  if (!rows.length) return {error:"missing"} as const;
  for (const {file,owner} of rows) {
    const member = members.find(m => m.key === owner);
    if (!member || plan.has(member.key) || member.files[type]?.length) return {error:"missing"} as const;
    const issue = groupFileIssue([file]);
    if (issue) return {error:issue} as const;
    if (seen.has(file)) return {error:"conflict"} as const;
    plan.set(member.key, file);
    seen.add(file);
    bytes += file.size;
  }
  if (!groupWithinBudget(members.length, oldFiles.length + plan.size, bytes)) return {error:"bounds"} as const;
  const next = members.map(member => {
    const file = plan.get(member.key);
    return file ? {...member, files:{...member.files, [type]:[file]}} : member;
  });
  return {members:next} as const;
}
