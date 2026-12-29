import "./staff-workspace.css";
import { canReadMailActivity } from "@/lib/visa-os-gmail/activity";
import { groupEnabled } from "@/lib/group-policy";
import { LiveNotifications } from "@/components/live-notifications";
import { contentT } from "@/lib/i18n-content";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { unreadNotificationCount } from "@/lib/queries";
import { pendingRegistrationCount } from "@/lib/registrations";
import { AppShell, type NavSection } from "@/components/app-shell";
import { readBranding, brandLogoUrl } from "@/lib/branding";
import { chromeT, getUiLocale } from "@/lib/ui-i18n";
import { UiLanguageSwitcher } from "@/components/ui-language-switcher";
import { StaffSearch } from "@/components/staff-search";
import type { Metadata } from "next";
import { buildNoIndexMetadata } from "@/lib/seo";

export const metadata: Metadata = buildNoIndexMetadata("Staff workspace");
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user, "admin.access")) {
    redirect("/portal"); // agency users go to their portal instead
  }
  const unread = await unreadNotificationCount(user.id);
  const pendingRegistrations = hasPermission(user, "registrations.view")
    ? await pendingRegistrationCount().catch(() => 0)
    : 0;
  const locale = await getUiLocale();
  const tr = chromeT(locale);

  const nav: NavSection[] = [
    {
      title: tr("Overview"),
      items: [
        { href: "/admin", label: tr("Dashboard")},
        { href: "/admin/notifications", label: tr("Notifications"), badge: unread },
      ],
    },
    {
      title: tr("Operations"),
      items: [
        { href: "/admin/applications", label: tr("Applications")},
        ...(groupEnabled()&&hasPermission(user,"applications.view.all")&&hasPermission(user,"applicants.view.all")?[{href:"/admin/applications/groups",label:{fr:"Groupes",en:"Groups",ar:"المجموعات"}[locale]}]:[]),
        ...(hasPermission(user, "documents.view.all") ? [{href: "/admin/documents", label: {fr:"Documents",en:"Documents",ar:"المستندات"}[locale]}] : []),
        ...(hasPermission(user, "applicants.view.all") ? [{href: "/admin/applicants", label: {fr:"Voyageurs",en:"Travellers",ar:"المسافرون"}[locale]}] : []),
        ...(hasPermission(user, "communications.view.all") ? [{href: "/admin/communications", label: tr("Communications")}] : []),
      ],
    },
    {
      title: tr("Partners"),
      items: [
        { href: "/admin/registrations", label: tr("Agency Registrations"), badge: pendingRegistrations },
        { href: "/admin/agencies", label: tr("Agencies")},
        ...(!user.agencyId && ["SUPER_ADMIN", "ADMIN"].includes(user.role) && hasPermission(user, "agencies.manage") && hasPermission(user, "registrations.view") && hasPermission(user, "reports.view") ? [{ href: "/admin/agency-growth", label: { en: "B2B growth", fr: "Développement B2B", ar: "تطوير الشبكة" }[locale] }] : []),
        { href: "/admin/users", label: tr("Users")},
      ],
    },
    {
      title: tr("Finance"),
      items: [
        { href: "/admin/billing", label: tr("Wallets & Billing")},
        ...(["SUPER_ADMIN","ADMIN"].includes(user.role) ? [{href:"/admin/reconciliation",label:{en:"Reconciliation",fr:"Régularisation",ar:"التسوية"}[locale]}] : []),
      ],
    },
    {
      title: tr("Configuration"),
      items: [
        { href: "/admin/config/countries", label: tr("Countries")},
        { href: "/admin/config/visa-categories", label: tr("Visa Categories")},
        { href: "/admin/config/visa-types", label: tr("Visa Types")},
        { href: "/admin/config/document-types", label: tr("Document Types")},
        { href: "/admin/config/statuses", label: tr("Statuses & Transitions")},
        { href: "/admin/settings", label: tr("Settings")},
        { href: "/admin/config/priorities", label: tr("Priorities")},
      ],
    },
    {
      title: tr("Insights"),
      items: [
        { href: "/admin/reports", label: tr("Reports")},
        ...(canReadMailActivity(user) ? [{href:"/admin/emails",label:{fr:"E-mails transactionnels",en:"Transactional email",ar:"البريد الآلي"}[locale]}] : []),
        ...(!user.agencyId && user.role==="SUPER_ADMIN" && hasPermission(user,"config.manage") ? [{href:"/admin/academy",label:{fr:"Academy Studio",en:"Academy Studio",ar:"استوديو الأكاديمية"}[locale]}]:[]),
        ...(hasPermission(user, "audit.view") ? [{href: "/admin/audit", label: tr("Audit Logs")}] : []),
      ],
    },
    {
      title: {fr:"Compte",en:"Account",ar:"الحساب"}[locale],
      items: [
        { href: "/admin/security", label: {en:"Account security",fr:"Sécurité du compte",ar:"أمان الحساب"}[locale]},
      ],
    },
  ];

  const platformBranding = await readBranding().catch(() => null);

  return (
    <AppShell
      surface="staff"
      t={tr}
      user={user}
      locale={locale}
      nav={nav}
      brandSuffix={tr("Back Office")}
      platformLogoUrl={platformBranding ? brandLogoUrl(platformBranding) : null}
      brandName={platformBranding?.name}
      headerExtras={
        <>
          <StaffSearch label={tr("Search")} placeholder={tr("Search…")} />
          <LiveNotifications initialCount={unread} href="/admin/notifications" label={tr("Notifications")} soundLabel={contentT(locale)("Notification sounds")} closeLabel={contentT(locale)("Close")} />
          <UiLanguageSwitcher locale={locale} compact />
        </>
      }
    >
      {children}
    </AppShell>
  );
}
