"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeNavigationHref } from "./workspace-route";

export interface NavItem {
  href: string;
  label: string;
  badge?: number;
  comingSoon?: string;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export function useNavUnreadCount(initialUnread: number) {
  const [unread, setUnread] = useState(initialUnread);
  useEffect(() => { setUnread(initialUnread); }, [initialUnread]);
  useEffect(() => { const receive = (e: Event) => setUnread((e as CustomEvent<number>).detail); window.addEventListener("essafaria-notifications", receive); return () => window.removeEventListener("essafaria-notifications", receive); }, []);
  return unread;
}

export function NavList({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  const initialUnread = sections.flatMap((s) => s.items).find((i) => i.href.endsWith("/notifications"))?.badge ?? 0;
  const unread = useNavUnreadCount(initialUnread);
  const activeHref = activeNavigationHref(sections.flatMap((s) => s.items), pathname);
  const dashboardLabels: Record<string,string> = { "Tableau de bord":"Accueil", "Dashboard":"Home", "لوحة التحكم":"الرئيسية", "Portefeuille & transactions":"Portefeuille", "Wallet & Transactions":"Wallet", "المحفظة والمعاملات":"المحفظة", "Communications":"Messages", "المراسلات":"الرسائل" };
  return (
    <>
      {sections.map((section) => (
        <div key={section.title}>
          <p className="px-4 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-white/60">
            {section.title}
          </p>
          <div className="space-y-1">
            {section.items.map((source) => { const item = source.href.endsWith("/notifications") ? { ...source, badge: unread } : source; const shortLabel = (pathname === "/portal" || pathname.startsWith("/portal/")) ? dashboardLabels[item.label] ?? item.label : item.label; return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={activeHref === item.href ? "page" : undefined}
                title={shortLabel!==item.label?item.label:undefined}
                className={`workspace-nav-link flex min-h-11 items-center justify-between rounded-md px-4 py-2 text-base ${
                  activeHref === item.href
                    ? "font-semibold text-white"
                    : "text-white/70 hover:bg-white/8 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2"><NavIcon href={item.href} /><span className={item.comingSoon?"workspace-nav-coming-soon-label":undefined}>{shortLabel}{item.comingSoon?<small className="workspace-nav-coming-soon">{item.comingSoon}</small>:null}</span></span>
                {item.badge ? (
                  <span
                    className={`badge tabular-nums ${
                      activeHref === item.href ? "bg-gold-500 text-navy-950" : "bg-white/15 text-white"
                    }`}
                  >
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </Link>
            ); })}
          </div>
        </div>
      ))}
    </>
  );
}

export function NavIcon({ href }: { href: string }) {
  const path = href.endsWith("/portal") || href.endsWith("/admin") ? "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"
    : href.endsWith("/academy") ? "M2 9l10-5 10 5-10 5-10-5Zm4 2v6c4 3 8 3 12 0v-6m4-2v7"
    : href.endsWith("/partners") ? "M3 12l5-5 4 2 4-2 5 5-7 7a2 2 0 0 1-3 0l-8-7Zm5-5 4 5 2-2 4 4"
    : href.includes("wallet") || href.includes("billing") ? "M3 6h17v14H3V6Zm0 0V4h14v2m0 5h4v5h-4Z"
    : href.includes("users") || href.includes("profile") || href.includes("agencies") ? "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2"
    : href.includes("communications") || href.includes("notifications") ? "M4 4h16v12H9l-5 4V4Z"
    : href.includes("config") || href.includes("settings") ? "M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6"
    : "M6 3h8l4 4v14H6V3Zm8 0v5h4M9 12h6m-6 4h6";
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="workspace-nav-icon shrink-0" aria-hidden="true"><path d={path} /></svg>;
}
