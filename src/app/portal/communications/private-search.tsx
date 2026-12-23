"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

type Locale = "fr" | "en" | "ar";
type Terms = { inbox: string; picker: string };
type Field = keyof Terms;
type SearchAction = (inbox: string, picker: string) => Promise<ReactNode>;

const copy = {
  fr: { clear: "Effacer la recherche", retry: "Réessayer", failed: "Recherche interrompue. Les résultats précédents restent affichés.", searching: "Recherche en cours…" },
  en: { clear: "Clear search", retry: "Retry", failed: "Search interrupted. Previous results are still visible.", searching: "Searching…" },
  ar: { clear: "مسح البحث", retry: "إعادة المحاولة", failed: "توقف البحث. لا تزال النتائج السابقة معروضة.", searching: "جارٍ البحث…" },
};
const Context = createContext<{
  update: (field: Field, value: string) => void;
  pending: boolean;
  terms: Terms;
} | null>(null);

// Terms live only in this page's client component. Links carry navigation state,
// never traveller names or message text. Server-side checks run on every search.
export function PrivateSearch({ children, searchAction, locale, picking = false }: {
  children: ReactNode; searchAction: SearchAction; locale: Locale; picking?: boolean;
}) {
  const [terms, setTerms] = useState<Terms>({ inbox: "", picker: "" });
  const [result, setResult] = useState<{ source: ReactNode; view: ReactNode } | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const router = useRouter();
  const picker = picking ? terms.picker : "";
  const filtering = !!(terms.inbox || picker);
  const pending = filtering && !error && result?.source !== children;
  const t = copy[locale];
  useEffect(() => {
    if (!picking) setTerms(old => old.picker ? { ...old, picker: "" } : old);
  }, [picking]);
  useEffect(() => {
    let active = true;
    if (terms.inbox || picker) {
      searchAction(terms.inbox, picker).then(view => {
        if (active) { setResult({ source: children, view }); setError(false); }
      }).catch(() => { if (active) setError(true); });
    }
    return () => { active = false; };
  }, [terms.inbox, picker, children, searchAction, retry]);
  function update(field: Field, value: string) {
    const params = new URLSearchParams(window.location.search);
    const pageKey = field === "picker" ? "cp" : "page";
    if (Number(params.get(pageKey)) > 1) {
      params.delete(pageKey);
      params.delete("q");
      params.delete("caseQ");
      router.replace(window.location.pathname + (params.size ? "?" + params : ""), { scroll: false });
    }
    // Enter retries the same query after a failure, without clearing the draft.
    if (terms[field] === value) {
      if (error) { setError(false); setRetry(n => n + 1); }
      return;
    }
    setError(false);
    setTerms(old => ({ ...old, [field]: value }));
    setResult(old => !value && !terms[field === "picker" ? "inbox" : "picker"] ? null : old ? { ...old, source: null } : null);
  }
  return <Context.Provider value={{ terms, update, pending }}>
    {error && <div className="agency-search-error" role="alert">{t.failed}
      <button type="button" onClick={() => { setError(false); setRetry(n => n + 1); }}>{t.retry}</button>
    </div>}
    {filtering && result && (result.source === children || result.source === null) ? result.view : children}
    <span className="sr-only" role="status">{pending ? t.searching : ""}</span>
  </Context.Provider>;
}

export function SearchField({ locale, label, placeholder, field = "inbox", className }: {
  locale: Locale; label: string; placeholder?: string; field?: Field; className: string;
}) {
  const { terms, update, pending } = useContext(Context)!;
  const [value, setValue] = useState(terms[field]);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const current = terms[field];
  useEffect(() => {
    if (!current) setValue("");
  }, [current]);
  function apply(text: string) {
    clearTimeout(timer.current);
    update(field, text.trim());
  }
  function edit(text: string, composing: boolean) {
    setValue(text);
    clearTimeout(timer.current);
    if (!composing) timer.current = setTimeout(() => apply(text), 280);
  }
  function clear() {
    setValue(""); apply(""); input.current?.focus({ preventScroll: true });
  }
  return <form role="search" className={className} aria-busy={pending} aria-label={label}
    onSubmit={event => { event.preventDefault(); apply(value); }}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>
    </svg>
    <input ref={input} type="search" autoComplete="off" spellCheck={false} dir="auto" maxLength={160}
      value={value} placeholder={placeholder ?? label} aria-label={label}
      onCompositionStart={() => clearTimeout(timer.current)}
      onCompositionEnd={event => edit(event.currentTarget.value, false)}
      onChange={event => edit(event.currentTarget.value, (event.nativeEvent as InputEvent).isComposing)}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing || !value) return;
        event.preventDefault(); event.stopPropagation(); clear();
      }}/>
    {value && <button type="button" aria-label={copy[locale].clear} onClick={clear}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
    </button>}
  </form>;
}

export function ClearSearch({ field = "inbox", children }: { field?: Field; children: ReactNode }) {
  const { update } = useContext(Context)!;
  return <button type="button" className="agency-clear-search" onClick={() => update(field, "")}>{children}</button>;
}
