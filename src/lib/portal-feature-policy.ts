/** A pair of independent, opt-in availability switches. Missing/malformed settings remain closed. */
export const portalFeatures=["academy","partners"] as const;
export type PortalFeature=typeof portalFeatures[number];
export const portalFeatureKey=(feature:PortalFeature)=>"portal.features."+feature;
export function isPortalFeature(value:unknown):value is PortalFeature{return typeof value==="string"&&(portalFeatures as readonly string[]).includes(value)}
export function featureIsOpen(settings:Record<string,unknown>,feature:PortalFeature){return settings[portalFeatureKey(feature)]===true}
export function parseFeatureAvailability(feature:unknown,available:unknown){return isPortalFeature(feature)&&(available==="true"||available==="false")?{feature,available:available==="true"}:null}
export const comingSoonLabel={fr:"Bientôt disponible",en:"Coming soon",ar:"قريبًا"} as const;
