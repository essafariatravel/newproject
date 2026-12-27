"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { nextChoice, typeaheadChoice } from "./choice-navigation";

type Option = { value: string; label: string };
type Props = {
  id: string;
  name: string;
  label: string;
  options: Option[];
  value?: string;
  defaultValue?: string;
  compact?: boolean;
  icon?: ReactNode;
  onChange?: (value: string, form: HTMLFormElement | null) => void;
};

// Focus stays on the trigger. The active option is provisional until committed.
export function CaseSelectField({id, name, label, options, value, defaultValue = "", compact, icon, onChange}: Props) {
  const [internal, setInternal] = useState(defaultValue);
  const [active, setActive] = useState<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const typed = useRef({text: "", time: 0});
  const chosen = Math.max(0, options.findIndex(o => o.value === (value ?? internal)));
  const current = options[chosen];
  const open = active !== null;
  const highlight = active !== null && options[active] ? active : chosen;
  const listId = id + "-list";

  useLayoutEffect(() => {
    const button = trigger.current, list = panel.current;
    if (!open || !list || !button) return;
    // An ordinary absolutely positioned list would be clipped by the filter
    // dialog, the wallet toolbar and every ancestor with overflow:auto.
    list.showPopover?.();
    const modal = button.closest("dialog");
    const dismiss = () => setActive(null);
    const outside = (event: Event) => {
      if (event.target instanceof Node && !list.contains(event.target) && !button.contains(event.target)) dismiss();
    };
    const position = () => {
      const r = button.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = window.visualViewport?.height ?? innerHeight;
      const top = window.visualViewport?.offsetTop ?? 0;
      const bottom = top + vh;
      const limit = modal?.getBoundingClientRect();
      if (r.bottom <= Math.max(top,limit?.top ?? top) || r.top >= Math.min(bottom,limit?.bottom ?? bottom)) {
        dismiss();
        return;
      }
      const width = Math.min(vw - 16, Math.max(r.width, 238));
      const start = getComputedStyle(button).direction === "rtl" ? r.right - width : r.left;
      list.style.width = width + "px";
      list.style.left = Math.max(8, Math.min(vw - width - 8, start)) + "px";
      const above = r.top - top - 14, below = bottom - r.bottom - 14;
      const desired = Math.min(312, list.scrollHeight + 2);
      const up = below < desired && above > below;
      list.style.maxHeight = Math.max(44, Math.min(312, up ? above : below)) + "px";
      list.style.top = Math.max(top + 8, up ? r.top - list.offsetHeight - 6 : r.bottom + 6) + "px";
      list.dataset.up = String(up);
    };
    position();
    const reposition = (event: Event) => { if (event.target !== list) position() };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("scroll", reposition, true);
    modal?.addEventListener("close", dismiss);
    window.addEventListener("resize", position);
    window.visualViewport?.addEventListener("resize", position);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("scroll", reposition, true);
      modal?.removeEventListener("close", dismiss);
      window.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("resize", position);
      if (list.isConnected && list.matches(":popover-open")) list.hidePopover();
    };
  }, [open, options.length]);

  useLayoutEffect(() => {
    const list = panel.current;
    const item = list?.children[highlight] as HTMLElement | undefined;
    if (!list || !item || !open) return;
    // Only scroll the options, never the surrounding dialog or document.
    if (item.offsetTop < list.scrollTop + 6) list.scrollTop = item.offsetTop - 6;
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight - 6) {
      list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight + 6;
    }
  }, [open, highlight]);

  function choose(index: number) {
    const choice = options[index];
    if (!choice) return;
    setInternal(choice.value);
    setActive(null);
    trigger.current?.focus({preventScroll: true});
    if (current?.value !== choice.value) onChange?.(choice.value, trigger.current?.form ?? null);
  }
  function toggle() {
    typed.current = {text: "", time: 0};
    trigger.current?.focus({preventScroll: true});
    setActive(open ? null : chosen);
  }
  function key(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return;
    const k = event.key;
    if (k === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setActive(null);
    } else if (k === "Tab") setActive(null);
    else if (k === "Enter" || k === " ") {
      event.preventDefault();
      if (open) choose(highlight); else toggle();
    } else if (["ArrowDown", "ArrowUp", "End", "Home", "PageUp", "PageDown"].includes(k)) {
      event.preventDefault();
      typed.current = {text: "", time: 0};
      if (event.altKey && k === "ArrowUp") setActive(null);
      else setActive(nextChoice(k, active, chosen, options.length));
    } else if (k.length === 1 && !event.altKey) {
      const now = Date.now();
      const prefix = open && now - typed.current.time < 750 ? typed.current.text : "";
      const next = typeaheadChoice(options, highlight, prefix, k);
      if (next) {
        event.preventDefault();
        typed.current = {text: next.text, time: now};
        setActive(next.index);
      }
    }
  }
  return <div className={"case-select-field" + (compact ? " case-select-compact" : "")}>
    <input type="hidden" name={name} value={current?.value ?? ""} />
    <button ref={trigger} id={id} className="case-select-trigger" type="button" role="combobox"
      disabled={!current} aria-label={label} aria-expanded={open} aria-controls={open ? listId : undefined}
      aria-activedescendant={open ? listId + "-" + highlight : undefined} onClick={toggle} onKeyDown={key}>
      {icon}<span>{current?.label ?? "—"}</span>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5"/></svg>
    </button>
    {open && <div popover="manual" className="case-select-panel" role="listbox" id={listId} aria-label={label} ref={panel}>
      {options.map((item,i) => <div key={item.value} id={listId + "-" + i} role="option"
        aria-selected={i === chosen} data-active={i === highlight}
        onMouseDown={e => e.preventDefault()} onClick={() => choose(i)}>
        <span>{item.label}</span>
        {i === chosen && <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m4 10 4 4 8-8"/></svg>}
      </div>)}
    </div>}
  </div>;
}
