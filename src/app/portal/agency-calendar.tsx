"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import type { DatePickerProps } from "@/components/date-picker";
import { algeriaToday } from "@/lib/travel-deadline";
import { civilDate } from "@/lib/traveller-hub-policy";
import {
  addDays, addMonths, clampDay, displayDate, draftDate, formatCivilDate, localeName,
  mondayOffset, monthStart, nextInterval, intervalIssue, utcDate, type CalendarLocale, type Interval,
} from "./civil-calendar";
import css from "./agency-calendar.module.css";

const copy = {
  fr: {
    period: "Période", start: "Début", end: "Fin", clear: "Effacer", apply: "Appliquer", close: "Fermer",
    prev: "Mois précédent", next: "Mois suivant", month: "Mois", year: "Année", choose: "Choisir la date",
    today: "Aujourd’hui", week: "7 derniers jours", last: "30 derniers jours", hint: "JJ/MM/AAAA",
    incomplete: "Choisissez une date de fin.", invalid: "Vérifiez la date.", reversed: "La fin précède le début.",
  },
  en: {
    period: "Date range", start: "Start", end: "End", clear: "Clear", apply: "Apply", close: "Close",
    prev: "Previous month", next: "Next month", month: "Month", year: "Year", choose: "Choose date",
    today: "Today", week: "Last 7 days", last: "Last 30 days", hint: "DD/MM/YYYY",
    incomplete: "Choose an end date.", invalid: "Check the date.", reversed: "End precedes start.",
  },
  ar: {
    period: "الفترة", start: "البداية", end: "النهاية", clear: "مسح", apply: "تطبيق", close: "إغلاق",
    prev: "الشهر السابق", next: "الشهر التالي", month: "الشهر", year: "السنة", choose: "اختيار التاريخ",
    today: "اليوم", week: "آخر 7 أيام", last: "آخر 30 يومًا", hint: "DD/MM/YYYY",
    incomplete: "اختر تاريخ النهاية.", invalid: "تحقق من التاريخ.", reversed: "النهاية تسبق البداية.",
  },
};

type Options = {
  presets?: {value:string; label:string}[]; onPreset?: (id:string)=>void;
  locale: CalendarLocale; label?: string; todayValue?: string; min?: string; max?: string; disabled?: boolean;
};
type RangeProps = Options & {
  from?: string; to?: string; fromName?: string; toName?: string; onChange?: (from: string, to: string) => void;
};
type PanelProps = Options & {
  trigger: RefObject<HTMLButtonElement | null>; initial: Interval; range?: boolean;
  onClose: () => void; accept: (value: Interval) => void;
};

function CalendarIcon() {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18M8 14h1m3 0h1M8 17h1"/>
  </svg>;
}

function valid(day: string, min: string, max: string) {
  return !!civilDate(day) && day >= min && day <= max;
}

function Panel({ locale, label, todayValue, min = "1900-01-01", max = "2100-12-31", range, initial, trigger, onClose, accept, presets, onPreset }: PanelProps) {
  const t = copy[locale], rtl = locale === "ar";
  const today = civilDate(todayValue) ?? algeriaToday();
  const [draft, setDraft] = useState(initial);
  const [cursor, setCursor] = useState(() => clampDay(civilDate(initial.from) ?? today, min, max));
  const [wide, setWide] = useState(() => !!range && window.innerWidth >= 752);
  const [anchor, setAnchor] = useState(() => monthStart(cursor));
  // Keep the last selectable month in view without showing a fully disabled future month.
  const first = !wide ? monthStart(cursor) : anchor === monthStart(max) && monthStart(min) < anchor ? addMonths(anchor, -1) : anchor;
  const ref = useRef<HTMLDialogElement>(null);
  const requestFocus = useRef(true);
  const second = addMonths(first, 1);
  const months = wide ? [first, second] : [first];
  const [year, month] = [Number(first.slice(0, 4)), Number(first.slice(5, 7))];
  const monthName = new Intl.DateTimeFormat(localeName(locale), { month: "long", timeZone: "UTC", calendar: "gregory" });
  const monthYear = new Intl.DateTimeFormat(localeName(locale), { month: "long", year: "numeric", timeZone: "UTC", calendar: "gregory" });
  const weekday = new Intl.DateTimeFormat(localeName(locale), { weekday: "short", timeZone: "UTC" });
  const weekdayFull = new Intl.DateTimeFormat(localeName(locale), { weekday: "long", timeZone: "UTC" });
  const digits = new Intl.NumberFormat(localeName(locale), { useGrouping: false });

  // A native dialog keeps the calendar above clipped menus and nested drawers.
  useLayoutEffect(() => {
    const dialog = ref.current!, button = trigger.current!;
    requestFocus.current = true;
    if (!button.matches(":focus-visible") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) dialog.dataset.animate = "true";
    dialog.showModal();
    function place() {
      const rect = button.getBoundingClientRect();
      const width = window.innerWidth, height = window.innerHeight;
      const mobile = width < 560;
      const enoughAbove = rect.top > height - rect.bottom;
      const x = rtl ? rect.left : rect.right - dialog.offsetWidth;
      const y = enoughAbove ? rect.top - 6 - dialog.offsetHeight : rect.bottom + 6;
      dialog.style.left = mobile ? "0" : Math.max(8, Math.min(width - dialog.offsetWidth - 8, x)) + "px";
      dialog.style.top = mobile ? "auto" : Math.max(8, Math.min(height - dialog.offsetHeight - 8, y)) + "px";
      dialog.style.transformOrigin = mobile ? "bottom" : (rtl ? "left " : "right ") + (enoughAbove ? "bottom" : "top");
      setWide(!!range && width >= 752);
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(dialog);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      dialog.close();
      if (button.isConnected) button.focus({ preventScroll: true });
    };
  }, [trigger, range, rtl]);

  useLayoutEffect(() => {
    if (!requestFocus.current) return;
    const button = ref.current?.querySelector<HTMLButtonElement>('[data-day="' + cursor + '"]');
    if (button) {
      requestFocus.current = false;
      button.focus({ preventScroll: true });
      button.scrollIntoView({ block: "nearest" });
    }
  }, [first, cursor, wide]);

  function jump(day: string, focus = false, align = false) {
    const target = clampDay(day, min, max);
    if (!wide || align || !months.includes(monthStart(target))) setAnchor(monthStart(target));
    requestFocus.current = focus;
    setCursor(target);
  }
  function pick(day: string) {
    if (!range) return accept({ from: day, to: "" });
    setDraft(nextInterval(draft, day));
    jump(day);
  }
  function move(event: KeyboardEvent, date: string) {
    const day = mondayOffset(date);
    const delta = ({ ArrowUp: -7, ArrowDown: 7, ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, Home: -day, End: 6-day } as Record<string, number>)[event.key];
    const n = event.shiftKey ? 12 : 1;
    if (delta !== undefined) jump(addDays(date, delta), true);
    else if (event.key === "PageUp" || event.key === "PageDown") jump(addMonths(date, event.key === "PageUp" ? -n : n), true);
    else return;
    event.preventDefault();
  }
  const bad = (value: string) => !!value && !valid(value, min, max);
  const issue = intervalIssue(draft,min,max);
  const error = issue ? t[issue] : "";

  return <dialog ref={ref} className={css.panel} dir={rtl ? "rtl" : "ltr"} data-wide={wide}
    aria-label={label || t.choose}
    onClick={e => {
      if (e.target !== ref.current) return;
      const box = e.currentTarget.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose();
    }}
    onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } }}
    onCancel={e => { e.preventDefault(); onClose(); }}>
    <div className={css.bar}>
      <strong>{label || t.choose}</strong>
      <button type="button" onClick={onClose} aria-label={t.close}>
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="m4 4 12 12m0-12L4 16"/></svg>
      </button>
    </div>
    {range && <>
      <div className={css.bounds}>{(["from","to"] as const).map(k =>
        <label key={k}>{k === "from" ? t.start : t.end}
          <input type="text" dir="ltr" autoComplete="off" inputMode="numeric" placeholder={t.hint}
            value={displayDate(draft[k])} aria-invalid={bad(draft[k]) || undefined}
            onKeyDown={e=>{if(e.key==="Enter") e.preventDefault();}}
            onChange={e => {
              const val = draftDate(e.target.value);
              setDraft({ ...draft, [k]: val });
              if (valid(val, min, max)) jump(val);
            }} />
        </label>
      )}</div>
      <div className={css.quick}>
        {presets && onPreset ? presets.map(p => <button type="button" key={p.value} onClick={()=>{onClose();onPreset(p.value);}}>{p.label}</button>) : [[1,t.today],[7,t.week],[30,t.last]].map(([days, title]) =>
          <button type="button" key={days} disabled={!valid(today, min, max)} onClick={() => {
            const from = clampDay(addDays(today, 1 - Number(days)), min, max);
            setDraft({ from, to: today }); jump(from, false, true);
          }}>{title}</button>
        )}
      </div>
    </>}
    <span className="sr-only" aria-live="polite">{months.map(d => monthYear.format(utcDate(d))).join(" – ")}</span>
    <div className={css.calendars}>
      {months.map((start, index) => {
        const offset = mondayOffset(start);
        const count = utcDate(addDays(addMonths(start, 1), -1)).getUTCDate();
        return <div key={index}>
          <div className={css.month}>
            {index === 0 && <>
              <button type="button" aria-label={t.prev} disabled={first <= monthStart(min)} onClick={() => jump(addMonths(first,-1),false,true)}>
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m13 4-6 6 6 6"/></svg>
              </button>
              <select aria-label={t.month} value={month} onChange={e=>jump(addMonths(first,Number(e.target.value)-month),false,true)}>
                {Array.from({length:12}, (_,i)=>{
                  const day = addMonths(first, i+1-month);
                  return <option key={i} value={i+1} disabled={day < monthStart(min) || day > max}>{monthName.format(utcDate(day))}</option>;
                })}
              </select>
              <select aria-label={t.year} value={year} onChange={e=>jump(addMonths(first,12*(Number(e.target.value)-year)),false,true)}>
                {Array.from({length:Number(max.slice(0,4))-Number(min.slice(0,4))+1},(_,i)=>i+Number(min.slice(0,4))).map(y=>
                  <option key={y} value={y}>{digits.format(y)}</option>)}
              </select>
            </>}
            {index === 1 && <strong>{monthYear.format(utcDate(start))}</strong>}
            {index === months.length-1 && <button type="button" aria-label={t.next} disabled={addMonths(first,months.length)>max} onClick={()=>jump(second,false,true)}>
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m7 4 6 6-6 6"/></svg>
            </button>}
          </div>
          <div role="grid" aria-label={monthYear.format(utcDate(start))} aria-multiselectable={!!range}>
            <div role="row" className={css.weekdays}>
              {Array.from({length:7},(_,i)=>{
                const d = utcDate(addDays("2024-01-01",i));
                return <span key={i} role="columnheader" aria-label={weekdayFull.format(d)}>{locale === "ar" ? ["إث","ثل","أر","خم","جم","سب","أح"][i] : weekday.format(d).slice(0,2)}</span>;
              })}
            </div>
            {Array.from({length:6}, (_,week) =>
              <div key={week} className={css.week} role="row">
                {Array.from({length:7}, (_,col) => {
                  const day = 7*week+col+1-offset;
                  if(day<1 || day>count) return <span key={col} role="gridcell"/>;
                  const date = start.slice(0,8)+String(day).padStart(2,"0");
                  const edge = date===draft.from || date===draft.to;
                  const inside = date>draft.from && date<draft.to;
                  return <div key={col} role="gridcell" aria-selected={edge || inside} data-edge={edge}
                    data-side={draft.from && draft.to && draft.from!==draft.to ? date===draft.from?"start":date===draft.to?"end":undefined : undefined}>
                    <button type="button" data-day={date} tabIndex={date===cursor?0:-1}
                      disabled={date<min || date>max} aria-current={date===today?"date":undefined}
                      aria-label={formatCivilDate(date, locale)} onClick={()=>pick(date)} onKeyDown={e=>move(e,date)}>
                      {digits.format(day)}
                    </button>
                  </div>;
                })}
              </div>
            )}
          </div>
        </div>;
      })}
    </div>
    <div className={css.footer}>
      <button type="button" onClick={() => { if(range) setDraft({from:"",to:""}); else accept({from:"",to:""}); }}>{t.clear}</button>
      {range ? <>
        <span role="status">{error || (draft.from ? formatCivilDate(draft.from,locale,true)+" – "+formatCivilDate(draft.to,locale,true) : "")}</span>
        <button type="button" className={css.apply} onClick={()=>accept(draft)} disabled={!!error}>{t.apply}</button>
      </> : <button type="button" disabled={!valid(today,min,max)} onClick={()=>pick(today)}>{t.today}</button>}
    </div>
  </dialog>;
}

export function AgencyDateRange({ from="", to="", fromName, toName, onChange, ...props }: RangeProps) {
  const [open, setOpen] = useState(false);
  const [saved,setSaved] = useState({from,to});
  const selected = onChange ? { from, to } : saved;
  const trigger = useRef<HTMLButtonElement>(null);
  const { locale } = props;
  const title = props.label || copy[locale].period;
  const dates = [selected.from,selected.to].map(day=>day?formatCivilDate(day,locale,true):"…").join(" – ");
  return <>
    {fromName && <input type="hidden" name={fromName} value={selected.from} disabled={props.disabled}/>}
    {toName && <input type="hidden" name={toName} value={selected.to} disabled={props.disabled}/>}
    <button type="button" ref={trigger} className={css.trigger} disabled={props.disabled} aria-haspopup="dialog"
      aria-expanded={open} onClick={()=>setOpen(true)}>
      <CalendarIcon/>{selected.from || selected.to ? <span><span className="sr-only">{title} </span><bdi>{dates}</bdi></span> : title}
    </button>
    {open && <Panel {...props} label={title} range trigger={trigger} initial={selected} onClose={()=>setOpen(false)}
      accept={value=>{setOpen(false);setSaved(value);onChange?.(value.from,value.to);}}/>}
  </>;
}

export function DatePicker(props: DatePickerProps) {
  const { locale="en", name, id, min="1900-01-01", max="2100-12-31" } = props;
  const [open,setOpen] = useState(false);
  const [draft,setDraft] = useState(props.defaultValue ?? "");
  const [blurred,setBlurred] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [fieldName,setFieldName] = useState("");
  const value = draftDate(draft);
  const error = !!value && !valid(value,min,max);
  const t = copy[locale];
  useLayoutEffect(()=>{ field.current?.setCustomValidity(error ? t.invalid : ""); },[error,t]);
  const title = props.ariaLabel || fieldName || t.choose;
  function update(next: string) {
    setDraft(next);
    setBlurred(false);
    props.onValueChange?.(draftDate(next));
  }
  return <div className={css.field}>
    <input type="hidden" name={name} value={error ? "" : value} disabled={props.disabled} />
    <input ref={field} type="text" id={id} inputMode="numeric" dir="ltr" autoComplete="off"
      placeholder={props.placeholder ?? t.hint} value={displayDate(draft)}
      disabled={props.disabled} required={props.required} aria-label={props.ariaLabel}
      onChange={e=>update(e.target.value)} onBlur={()=>{setBlurred(true);if(!error)setDraft(value);}}
      className={"input " + (props.className ?? "")} aria-invalid={props.invalid || (blurred && error) || undefined}/>
    <button ref={trigger} type="button" className={css.trigger} disabled={props.disabled} aria-haspopup="dialog"
      aria-label={[t.choose,props.ariaLabel,valid(value,min,max)?formatCivilDate(value,locale):""].filter(Boolean).join(" · ")}
      aria-expanded={open} onClick={()=>{setFieldName(field.current?.labels?.[0]?.textContent ?? "");setOpen(true);}}><CalendarIcon/></button>
    {blurred && error && !props.invalid && <span className={css.error} role="alert">{t.invalid} {t.hint}</span>}
    {open && <Panel {...props} locale={locale} label={title} initial={{from:value,to:""}} trigger={trigger}
      onClose={()=>setOpen(false)} accept={day=>{update(day.from);setOpen(false);}}/>}
  </div>;
}
