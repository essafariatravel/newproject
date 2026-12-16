"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { UiLocale } from "@/lib/ui-locale-values";
import { seoLocalizedPublicPath } from "@/lib/seo-manifest";
import { matchQuestions, type PublicQuestion } from "./search";

const messages = {
  fr: { find: "Rechercher une question", clear: "Effacer la recherche", shown: "Questions affichées", none: "Aucune question correspondante.", all: "Afficher toutes les questions", help: "Besoin de précisions ?", contact: "Contacter le service visas" },
  en: { find: "Search questions", clear: "Clear search", shown: "Questions shown", none: "No matching questions.", all: "Show all questions", help: "Need more information?", contact: "Contact the visa desk" },
  ar: { find: "البحث عن سؤال", clear: "مسح البحث", shown: "الأسئلة المعروضة", none: "لا توجد أسئلة مطابقة.", all: "عرض جميع الأسئلة", help: "هل تحتاجون إلى توضيح؟", contact: "الاتصال بمكتب التأشيرات" },
} as const;

export function Questions({ locale, title, intro, items, resources }: {
  locale: UiLocale; title: string; intro: string; items: PublicQuestion[];
  resources: { href: string; label: string };
}) {
  const copy = messages[locale];
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const matches = matchQuestions(items, query);
  useEffect(() => {
    function revealAnswer() {
      const target = document.querySelector<HTMLDetailsElement>("#faq-answers details:target");
      if (target) target.open = true;
    }
    revealAnswer();
    window.addEventListener("hashchange", revealAnswer);
    return () => window.removeEventListener("hashchange", revealAnswer);
  }, []);
  function clear() {
    setQuery("");
    input.current?.focus();
  }
  return <div className="info-width info-questions">
    <header className="info-hero-copy">
      <h1 id="faq-heading">{title}</h1>
      <p className="info-lead">{intro}</p>
      <Link prefetch={false} className="info-link mt-4" href={resources.href}>{resources.label}</Link>
      <div className="info-find" role="search" aria-label={copy.find}>
        <label className="sr-only" htmlFor="find">{copy.find}</label>
        <div className="info-find-field">
          <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10.4" cy="10.4" r="6.4" /><path d="m15.3 15.3 5 5" /></svg>
          <input type="search" id="find" placeholder={copy.find} ref={input} autoComplete="off" value={query}
            aria-controls="faq-answers" onChange={event => setQuery(event.target.value)} />
          {query && <button type="button" onClick={clear} aria-label={copy.clear}>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m5 5 14 14M19 5 5 19" /></svg>
          </button>}
        </div>
        <p className="info-count" role="status">{query && <>{copy.shown} <bdi>{new Intl.NumberFormat(locale).format(matches.length)}</bdi></>}</p>
      </div>
      <noscript><style>{".info-find{display:none}"}</style></noscript>
    </header>
    <div>
      <div id="faq-answers">
        {matches.map(item => <details className="info-question" key={item.question} id={item.anchor} open={matches.length === 1 || item === items[0]}>
          <summary><h2>{item.question}</h2></summary>
          <p>{item.answer}</p>
          {item.action && <Link className="info-link" prefetch={false} href={item.action.href}>{item.action.label}</Link>}
        </details>)}
        {!matches.length && <div className="info-no-results"><p>{copy.none}</p><button type="button" className="info-link" onClick={clear}>{copy.all}</button></div>}
      </div>
      <div className="info-help"><p>{copy.help}</p><Link className="info-link" href={seoLocalizedPublicPath("contact", locale)}>{copy.contact}</Link></div>
    </div>
  </div>;
}
