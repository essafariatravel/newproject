// Agency assistance is optional. A choice never authorizes marketing messages.
export const JOURNEY_STAGES = [
  "destination", "price", "visa", "start", "documents", "review", "pause", "resume",
] as const;
type Stage = typeof JOURNEY_STAGES[number];
export type JourneySignal = { stage: Stage; countryId: string; visaTypeId?: string };
export type JourneyCommand =
  | { action: "status" }
  | { action: "choice"; revision: string; enabled: boolean }
  | { action: "signal"; revision: string; signal: JourneySignal };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Reject unknown and repeated fields, including actor, tenant, URL, price and free text.
export function journeyCommand(form: FormData): JourneyCommand | null {
  const size = Array.from(form.keys()).length;
  const field = (key: string) => {
    const values = form.getAll(key);
    return values.length === 1 && typeof values[0] === "string" ? values[0] : "";
  };
  const action = field("action");
  if (action === "status" && size === 1) return { action };
  const revision = field("revision");
  if (action === "choice" && size === 3 && (revision === "none" || uuid.test(revision))) {
    const value = field("enabled");
    if (value === "on" || value === "off") return { action, revision, enabled: value === "on" };
  }
  if (action !== "signal" || !uuid.test(revision)) return null;
  const stage = JOURNEY_STAGES.find(s => s === field("stage"));
  const countryId = field("countryId");
  if (!stage || !uuid.test(countryId)) return null;
  if (stage === "destination") return size === 4 ? { action, revision, signal: { stage, countryId } } : null;
  const visaTypeId = field("visaTypeId");
  return size === 5 && uuid.test(visaTypeId)
    ? { action, revision, signal: { stage, countryId, visaTypeId } } : null;
}

export type JourneyChoice = { id: string; actor_id: string | null; metadata: unknown };
export function currentJourneyChoice(row: JourneyChoice | undefined, actorId: string) {
  const data = row?.metadata;
  const enabled = row?.actor_id === actorId && !!data && typeof data === "object" &&
    "version" in data && data.version === "v1" && "enabled" in data && data.enabled === true;
  return { revision: row?.id ?? "none", enabled };
}
