import "server-only";
import { getSiteSettings } from "@/lib/settings";
import { AppError } from "@/lib/types";
import { featureIsOpen,type PortalFeature } from "./portal-feature-policy";
export async function portalFeatureOpen(feature:PortalFeature){return featureIsOpen(await getSiteSettings(),feature)}
export async function requireOpenPortalFeature(feature:PortalFeature){if(!await portalFeatureOpen(feature))throw new AppError("FORBIDDEN","This service is coming soon.")}
