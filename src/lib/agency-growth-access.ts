import { requirePermission } from "@/lib/rbac";
import { AppError, type AuthUser } from "@/lib/types";
import { canAccessGrowth } from "@/lib/agency-growth";

export function requireGrowthAccess(user: AuthUser): void {
  if (!canAccessGrowth(user) || user.userStatus !== "ACTIVE" || user.mustChangePassword || user.mfaPending) throw new AppError("FORBIDDEN", "You are not authorized to access this area.");
  requirePermission(user, "admin.access");
  requirePermission(user, "agencies.manage");
  requirePermission(user, "registrations.view");
  requirePermission(user, "reports.view");
}
export function growthWritesAllowed(env = process.env): boolean {
  // This commercial workspace is read-only on hosted previews and fails closed for unknown hosted targets.
  return env.VERCEL === "1" && env.VERCEL_ENV === "production" && env.DATABASE_SCHEMA === "visa_os" &&
    (!env.VERCEL_TARGET_ENV || env.VERCEL_TARGET_ENV === "production");
}
export function requireGrowthWrite(user: AuthUser): void {
  requireGrowthAccess(user);
  if (!growthWritesAllowed()) throw new AppError("FORBIDDEN", "Preview is read-only. No commercial records were changed.");
}
