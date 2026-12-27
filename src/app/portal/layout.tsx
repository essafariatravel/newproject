import { portalFeatureOpen } from "@/lib/portal-feature-access";
import { comingSoonLabel } from "@/lib/portal-feature-policy";
import {canAccessGroups} from "@/lib/group-access";
import {safeTravellerRenewals} from "@/lib/traveller-renewals";

import "./agency-v2.css";
import "./agency-workspace.css";
import "./agency-choice.css";
import "./panorama.css";
import "./panorama-services.css";
import "./panorama-connected.css";
import {AgencyNavigation, AgencyWallet} from "./agency-navigation";
import { AgencyCommand } from "./applications/agency-command";
import { hasPermission } from "@/lib/rbac";
import { AgencyPopoverController } from "@/components/agency-popover-controller";
import { LiveNotifications } from "@/components/live-notifications";
import { contentT } from "@/lib/i18n-content";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getPageSessionUser } from "@/lib/page-auth";
import { coreTimed } from "@/lib/core-timing";
import { agencyNotificationScope } from "@/lib/notification-scope";
import { isAgencyRole } from "@/lib/types";
import { agencyBellEvents } from "@/lib/agency-notification-bell";
import { unreadNotificationCount } from "@/lib/queries";
import { AppShell, type NavSection } from "@/components/app-shell";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { agencies } from "@/db/schema";
import { agencyLogoUrl, brandLogoUrl, readBranding } from "@/lib/branding";
import { chromeT, getUiLocale } from "@/lib/ui-i18n";
import type { Metadata } from "next";
import { buildNoIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = buildNoIndexMetadata("Agency workspace");
export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await getPageSessionUser();
  if (!user) redirect("/login");
  if (!isAgencyRole(user.role)) redirect("/admin"); // staff belong in the Back Office
  if (!user.agencyId) redirect("/login");

  const agencyId=user.agencyId;
  const locale=await getUiLocale();
  const groups=canAccessGroups(user);
  const financial=hasPermission(user,"wallet.view.own")&&hasPermission(user,"transactions.view.own");
  const scope=process.env.VERCEL_ENV==="preview"&&process.env.ESSAFARIA_NOTIFICATION_SHARING!=="false"?agencyNotificationScope(user,locale,financial):null;
  const tr=chromeT(locale);
  await safeTravellerRenewals(user);
  const [unread,initialEvents,agencyRows,platformBranding]=await coreTimed("agency.shell.read",()=>Promise.all([
    unreadNotificationCount(user.id),
    agencyBellEvents(user.id,agencyId,locale,financial),
    db.select({logoKey:agencies.logoKey,logoUploadedAt:agencies.logoUploadedAt,...(financial?{balance:agencies.balance}:{})}).from(agencies).where(eq(agencies.id,agencyId)).limit(1),
    readBranding().catch(()=>null),
  ]));
  const agencyLogo = agencyRows[0]
    ? agencyLogoUrl({ id: user.agencyId, logoKey: agencyRows[0].logoKey, logoUploadedAt: agencyRows[0].logoUploadedAt })
    : null;

  const [academyOpen,partnersOpen]=await Promise.all([portalFeatureOpen("academy"),portalFeatureOpen("partners")]);
  const nav: NavSection[] = [
    {
      title: tr("Your agency"),
      items: [
        { href: "/portal", label: ({fr:"Accueil",en:"Home",ar:"الرئيسية"})[locale]},
        { href: "/portal/applications", label: tr("Applications")},
        ...(groups?[{href:"/portal/applications/groups",label:({fr:"Dossiers groupés",en:"Group applications",ar:"الطلبات الجماعية"})[locale]}]:[]),
        ...(hasPermission(user,"applicants.view.all")?[{href:"/portal/applicants",label:({fr:"Voyageurs",en:"Travellers",ar:"المسافرون"})[locale]}]:[]),
        ...(hasPermission(user,"documents.view.all")?[{href:"/portal/documents",label:({fr:"Documents",en:"Documents",ar:"الوثائق"})[locale]}]:[]),
        {href:"/portal/catalogue-updates",label:({fr:"Actualités visas",en:"Visa updates",ar:"مستجدات التأشيرات"})[locale]},
        ...(hasPermission(user,"applications.create")?[{ href: "/portal/applications/new", label: tr("New Application")}]:[]),
      ],
    },
    {
      title: tr("Finance"),
      items: [{ href: "/portal/wallet", label: tr("Wallet & Transactions")}],
    },
    {
      title: tr("Workspace"),
      items: [
        { href: "/portal/notifications", label: tr("Notifications"), badge: unread },
        { href: "/portal/communications", label: ({fr:"Messages",en:"Messages",ar:"الرسائل"})[locale]},
        { href: "/portal/profile", label: tr("Profile")},
        { href:"/portal/academy",label:({fr:"Academy",en:"Academy",ar:"الأكاديمية"})[locale],comingSoon:academyOpen?undefined:comingSoonLabel[locale]},
        { href:"/portal/partners",label:({fr:"Programme partenaires",en:"Partner programme",ar:"برنامج الشركاء"})[locale],comingSoon:partnersOpen?undefined:comingSoonLabel[locale]},
      ],
    },
  ];


  return (
    <AppShell
      surface="agency"
      agencyNavigation={<AgencyNavigation sections={nav} locale={locale} canWallet={financial} canCreate={hasPermission(user,"applications.create")}/>}
      t={tr}
      user={user}
      locale={locale}
      nav={nav}
      brandSuffix={tr("Agency Portal")}
      agencyLogoUrl={agencyLogo}
      platformLogoUrl={platformBranding ? brandLogoUrl(platformBranding) : null}
      brandName={platformBranding?.name}
      headerExtras={<>
        <AgencyCommand canDirectory={hasPermission(user,"applicants.view.all")} canTopup={financial&&user.role==="AGENCY_ADMIN"} key={user.id+":"+agencyId} draftScope={user.id+":"+agencyId} canGroup={groups} scope={user.id} locale={locale} canCreate={hasPermission(user,"applications.create")} canUpload={hasPermission(user,"documents.upload.own")} canWallet={hasPermission(user,"wallet.view.own")} />
        {financial && agencyRows[0]?.balance != null && <AgencyWallet balance={String(agencyRows[0].balance)} locale={locale} canTopup={user.role==="AGENCY_ADMIN"} />}
        <LiveNotifications key={scope??user.id} notificationScope={scope} initialEvents={initialEvents} agencyLocale={locale} refreshFirstEvent initialCount={unread} href="/portal/notifications" label={tr("Notifications")} soundLabel={contentT(locale)("Notification sounds")} closeLabel={contentT(locale)("Close")} />
      </>}
    >
      <AgencyPopoverController />
      {children}
    </AppShell>
  );
}
