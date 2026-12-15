"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import styles from "./home-workspace.module.css";

export type CaseView = {
  id: "attention" | "recent" | "decisions";
  label: string;
  count?: number;
  panel: ReactNode;
};

// Only the selector is interactive. The server renders the authorised rows and links.
export function HomeCaseViews({ label, views, rtl }: {
  label: string;
  views: CaseView[];
  rtl: boolean;
}) {
  const id = useId();
  const tabs = useRef<HTMLButtonElement[]>([]);
  const [selected, setSelected] = useState<CaseView["id"]>(
    views.some(view => view.id === "attention" && view.count) ? "attention" : "recent",
  );
  const current = views.find(view => view.id === selected) ?? views[0];

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    const next = event.key === "Home" ? 0
      : event.key === "End" ? views.length - 1
      : event.key === forward ? (index + 1) % views.length
      : event.key === back ? (index + views.length - 1) % views.length
      : null;
    if (next === null || !views[next]) return;
    event.preventDefault();
    setSelected(views[next].id);
    tabs.current[next]?.focus();
  }

  return <>
    <div role="tablist" aria-label={label} className={styles.tabs}>
      {views.map((view, index) => (
        <button key={view.id} type="button" role="tab"
          ref={button => { if (button) tabs.current[index] = button; }}
          id={id + "-" + view.id} aria-controls={id + "-panel-" + view.id}
          aria-selected={view === current} tabIndex={view === current ? 0 : -1}
          onKeyDown={event => navigate(event, index)} onClick={() => setSelected(view.id)}>
          {view.label}
          {view.count !== undefined && <bdi data-pending={view.count > 0}>{view.count}</bdi>}
        </button>
      ))}
    </div>
    {views.map(view => (
      <div key={view.id} id={id + "-panel-" + view.id} role="tabpanel"
        aria-labelledby={id + "-" + view.id} hidden={view !== current}>
        {view === current && view.panel}
      </div>
    ))}
  </>;
}
