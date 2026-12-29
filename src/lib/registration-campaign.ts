/**
 * Public creative labels, never unique to a recipient. New campaigns must be
 * registered explicitly. A forwarded link can carry the same label, so this
 * is a declaration only, not evidence of delivery or permission to contact.
 */
const campaignLabels = new Map<string, {
  campaign: string;
  channel: string;
  creativeLocale: string;
  version: string;
}>();

for (const channel of ["fb", "ig", "wa", "email"]) {
  for (const creativeLocale of ["fr", "ar"]) {
    campaignLabels.set(`dz01-${channel}-${creativeLocale}-v1`, {
      campaign: "VOS-DZ-INSCRIPTION-01", channel, creativeLocale, version: "v1",
    });
  }
}

/** Accept one exact known string only. Never coerce or trim user input. */
export function registrationCampaignCode(value: unknown): string | undefined {
  return typeof value === "string" && campaignLabels.has(value) ? value : undefined;
}

export function singleCampaignCode(values: readonly unknown[]): string | undefined {
  return values.length === 1 ? registrationCampaignCode(values[0]) : undefined;
}

/** Called at the transactional audit boundary. Never persist raw form data. */
export function registrationCampaignMetadata(value: unknown) {
  const label = typeof value === "string" ? campaignLabels.get(value) : undefined;
  return label ? { registrationCampaign: { ...label, evidence: "link_declared" } } : {};
}
