"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function StaffSearch({ label, placeholder }: { label: string; placeholder: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const path = usePathname();
  const [shortcut, setShortcut] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut("⌘ K");
    function focusSearch(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
        !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])') ||
        (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable=true]"))) return;
      const input = document.getElementById("global-search") ?? ref.current;
      if (!(input instanceof HTMLInputElement) || !input.getClientRects().length) return;
      event.preventDefault();
      input.focus();
      input.select();
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);
  if (path === "/admin/search") return null;
  return (
    <>
      <form action="/admin/search" method="get" role="search" className="hidden sm:block">
        <label className="sr-only" htmlFor="staff-search">
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            aria-keyshortcuts="Control+k Meta+k"
            id="staff-search"
            name="q"
            type="search"
            autoComplete="off"
            placeholder={placeholder}
            data-testid="header-search-input"
            className="h-11 w-44 rounded-lg border border-line bg-white ps-8 pe-4 text-base text-navy-900 outline-none transition-colors placeholder:text-slate-400 focus:border-navy-700 lg:w-64"
          />
          <svg
            className="pointer-events-none absolute inset-y-0 start-2.5 my-auto h-3.5 w-3.5 text-slate-400"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden
          >
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <kbd className="ops-shortcut" aria-hidden="true">{shortcut}</kbd>
        </div>
      </form>
      <Link
        href="/admin/search"
        aria-label={label}
        data-testid="header-search-link"
        className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-white text-slate-500 sm:hidden"
      >
        <svg viewBox="0 0 16 16" fill="none" aria-hidden width="20" height="20">
          <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </Link>
    </>
  );
}
