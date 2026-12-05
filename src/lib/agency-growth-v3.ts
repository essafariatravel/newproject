import { elapsedDays, FOLLOW_UP_DAYS, type GrowthAction, type GrowthStage } from "./agency-growth";

export const GROWTH_VIEWS = ["network", "campaign", "quality"] as const;
export type GrowthView = typeof GROWTH_VIEWS[number];
export const GROWTH_QUEUES = ["all", "attention", "waiting", "suppressed"] as const;
export type GrowthQueue = typeof GROWTH_QUEUES[number];
export type GrowthSort = "priority" | "name" | "activity";
export function growthView(value: unknown, legacyFlag?: unknown): GrowthView {
  if (value === "campaign" || value === "quality" || value === "network") return value;
  return legacyFlag === "1" ? "quality" : "network";
}
export function growthQueue(value: unknown): GrowthQueue {
  return value === "attention" || value === "waiting" || value === "suppressed" ? value : "all";
}
export function growthSort(value: unknown): GrowthSort {
  return value === "name" || value === "activity" ? value : "priority";
}
export function actionQueue(action: GrowthAction): Exclude<GrowthQueue, "all"> {
  if (action === "blocked") return "suppressed";
  if (action === "cooldown" || action === "newAccount") return "waiting";
  return "attention";
}
export function followUpDate(lastContact: Date | null, now: Date): Date | null {
  const elapsed = elapsedDays(lastContact, now);
  if (elapsed === null || elapsed < 0 || elapsed >= FOLLOW_UP_DAYS || !lastContact) return null;
  return new Date(lastContact.getTime() + FOLLOW_UP_DAYS * 86_400_000);
}
export function latestActivity(...dates: (Date | null)[]): Date | null {
  return dates.reduce<Date | null>((latest,d)=>d && Number.isFinite(d.getTime()) && (!latest || d > latest) ? d : latest,null);
}
export type GrowthListRow = { id:string; name:string; priority:number; latestActivity:Date|null; stage:GrowthStage; queue:Exclude<GrowthQueue,"all"> };
export function sortGrowthRows<T extends GrowthListRow>(rows:T[], sort:GrowthSort, locale:string):T[] {
  const cmpName=(a:T,b:T)=>a.name.localeCompare(b.name,locale)||a.id.localeCompare(b.id);
  return [...rows].sort((a,b)=>{
    if (sort==="priority") return b.priority-a.priority || (a.latestActivity?.getTime()??0)-(b.latestActivity?.getTime()??0)||cmpName(a,b);
    if(sort==="activity")return (b.latestActivity?.getTime()??0)-(a.latestActivity?.getTime()??0)||cmpName(a,b);
    return cmpName(a,b);
  });
}
export function campaignDisplay(imported:number, eligible:number, observed:number) {
  return { pending:Math.max(0,93-imported), measurable:imported>0, rate:imported>0&&eligible>0?observed/eligible:null };
}
