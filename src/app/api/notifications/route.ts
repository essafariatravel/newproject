import { databaseConnectionFailure, retryDatabaseRead } from "@/lib/database-read-resilience";
import { logEvent, withObservabilityContext } from "@/lib/observability";
import { pool } from "@/lib/db";
import {safeTravellerRenewals} from "@/lib/traveller-renewals";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { notificationBellEventsForUser, unreadNotificationCount } from "@/lib/queries";
import { businessLabel } from "@/lib/business-labels";
import { agencyBellEvents } from "@/lib/agency-notification-bell";
import { hasPermission } from "@/lib/rbac";
import { getUiLocale } from "@/lib/ui-i18n";
import { agencyNotificationScope } from "@/lib/notification-scope";
import { coreTimed } from "@/lib/core-timing";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };
function read<T>(operation: string, run: () => PromiseLike<T>): Promise<T> {
  return retryDatabaseRead(run, { onRetry: code => logEvent({
    eventName: "database.read.retry", severity: "warning", classification: "SAFE_PREVENTION",
    route: "/api/notifications", action: operation, result: "retry_scheduled", errorCode: code,
    metadata: { pool_total: pool.totalCount, pool_idle: pool.idleCount, pool_waiting: pool.waitingCount },
  }) });
}

export async function GET(request?:Request) {
  return withObservabilityContext({ action: "notifications.read" }, async () => {
    try {
      return await readNotifications(request);
    } catch (error) {
      const code = databaseConnectionFailure(error);
      logEvent({
        eventName: "notifications.read.failed", severity: "error", classification: "BUSINESS_FAILURE",
        route: "/api/notifications", result: "technical_failed", errorCode: code ?? "NOTIFICATION_READ_FAILED",
        metadata: { pool_total: pool.totalCount, pool_idle: pool.idleCount, pool_waiting: pool.waitingCount },
      });
      return NextResponse.json({ code: code ? "SERVICE_UNAVAILABLE" : "INTERNAL_ERROR" }, {
        status: code ? 503 : 500, headers: { ...noStore, ...(code ? { "Retry-After": "30" } : {}) },
      });
    }
  });
}

async function readNotifications(request?: Request) {
  const user = await read("session.read", () => getSessionUser({ propagateDatabaseFailure: true }));
  if (!user) return NextResponse.json({ code: "UNAUTHENTICATED" }, { status: 401, headers: noStore });
  if (user.mustChangePassword) return NextResponse.json({ code: "PASSWORD_CHANGE_REQUIRED" }, { status: 403, headers: noStore });
  const locale = await getUiLocale();
  const expected=request?.headers.get("X-Essafaria-Notification-Scope");
  const probe=request?.headers.get("X-Essafaria-Notification-Probe")==="1";
  if(process.env.VERCEL_ENV==="production"&&(expected||probe))return NextResponse.json({code:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"private, no-store"}});
  if(user.agencyId){
    const financial=hasPermission(user,"wallet.view.own")&&hasPermission(user,"transactions.view.own");
    const scope=agencyNotificationScope(user,locale,financial);
    if((expected!==null&&expected!==undefined&&(!scope||expected!==scope))||(probe&&(!scope||expected!==scope)))return NextResponse.json({code:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"private, no-store"}});
    if(probe)return NextResponse.json({scope},{headers:{"Cache-Control":"private, no-store"}});
    await safeTravellerRenewals(user);
    const [events,unread]=await coreTimed("agency.notifications.read",()=>Promise.all([agencyBellEvents(user.id,user.agencyId!,locale,financial,read),read("unread.count", () => unreadNotificationCount(user.id))]));
    return NextResponse.json({unread,events},{headers:{"Cache-Control":"private, no-store"}});
  }
  if(expected||probe)return NextResponse.json({code:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"private, no-store"}});
  const [rows, unread] = await Promise.all([read("staff.feed.read", () => notificationBellEventsForUser(user.id,user.agencyId??undefined)), read("unread.count", () => unreadNotificationCount(user.id))]);
  return NextResponse.json({ unread, events: rows.map((n) => ({
    id: n.id, title: businessLabel(n.type, locale), link: user.agencyId&&(n.type.includes('WALLET')||n.type==='TOPUP_REQUESTED')&&!hasPermission(user,'wallet.view.own')?null:n.link,
    createdAt: n.createdAt.toISOString(),
  })) }, { headers: { "Cache-Control": "private, no-store" } });
}
