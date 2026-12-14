"use client";

import { useRef, useState } from "react";
import { DatePicker } from "@/components/date-picker";
import type { UiLocale } from "@/lib/ui-locale-values";
import {
  customerText, maxServices, parseDzd, priceText, quote, quoteWords, stayLength, units, type Service,
} from "@/lib/travel-desk";
import { copy } from "./copy";
import { CustomerEstimate } from "./customer-estimate";
import s from "./tools.module.css";

const emptyRow = (id: number) => ({ id, label: "", quantity: "1", sale: "", cost: "" });

export function TravelDesk({locale}: {locale:UiLocale}) {
  const t = copy[locale], words = quoteWords[locale];
  const next = useRef(1), preview = useRef<HTMLElement>(null);
  const [rows, setRows] = useState([emptyRow(0)]);
  const [dates, setDates] = useState({arrival:"", departure:""});
  const [notice, setNotice] = useState({text:"", message:""});
  const [touched, setTouched] = useState<Record<string,boolean>>({});
  const stay = stayLength(dates.arrival, dates.departure);
  const dateIssue = stay || (!dates.arrival && !dates.departure) ? "" :
    dates.arrival && dates.departure ? t.invalid : t.oneDate;
  const result = quote(rows);
  const client = result && !dateIssue ? customerText(result,locale,dates) : "";
  const money = (n:number) => priceText(n,locale);
  const focusName = (id:number) => requestAnimationFrame(()=>document.getElementById("name-"+id)?.focus());

  async function copyQuote() {
    const current = preview.current;
    try {
      await navigator.clipboard.writeText(client);
      setNotice({text:client,message:t.copied});
    } catch {
      if (!current || current !== preview.current) return;
      current.focus();
      window.getSelection()?.selectAllChildren(current);
      setNotice({text:client,message:t.fallback});
    }
  }

  return <div className={s.layout}>
    <div className={s.editor} onChange={()=>setNotice({text:"",message:""})}>
      <section>
        <h2>{t.dates} <small>{t.optional}</small></h2>
        <div className={s.dates}>
          {(["arrival","departure"] as const).map(key => <div key={key}>
            <label htmlFor={key}>{t[key]}</label>
            <DatePicker name={key} id={key} locale={locale} ariaLabel={t[key]} displayDayFirst
              placeholder={{fr:"JJ/MM/AAAA",en:"DD/MM/YYYY",ar:"يوم/شهر/سنة"}[locale]}
              invalid={dateIssue===t.invalid}
              min={key==="departure" && stayLength(dates.arrival,dates.arrival) ? dates.arrival : undefined}
              onValueChange={value=>{setNotice({text:"",message:""});setDates(prev=>({...prev,[key]:value}));}}/>
          </div>)}
          <div className={s.duration} role="status">
            {stay && <><span>{words.days} <strong>{stay.days}</strong></span><span>{words.nights} <strong>{stay.nights}</strong></span></>}
          </div>
        </div>
        <p id="stay-note" className={dateIssue===t.invalid ? s.error : s.muted} aria-live="polite">{dateIssue || t.stay}</p>
      </section>
      <section>
        <h2>{t.services} <small>DZD</small></h2>
        {rows.map((row,index)=>{
          const quantity = units(row.quantity), sale = parseDzd(row.sale);
          function field(key:keyof Service, title:string, error:string) {
            const id = (key==="label" ? "name" : key)+"-"+row.id;
            const message = row[key] || touched[id] ? error : "";
            return <label className={s[key]}>
              {title}{key==="cost" ? <small> · {t.optional}</small> : null}
              <input id={id} name={key} autoComplete="off" dir={key==="label"?"auto":"ltr"}
                inputMode={key==="label"?"text":key==="quantity"?"numeric":"decimal"}
                maxLength={key==="label"?90:24} placeholder={key==="label"?t.sample:undefined}
                value={row[key]} aria-invalid={!!message} aria-describedby={message?id+"-error":undefined}
                onBlur={()=>setTouched(prev=>({...prev,[id]:true}))}
                onChange={e=>setRows(rows.map(r=>r.id===row.id ? {...r,[key]:e.target.value} : r))}/>
              {message && <small className={s.error} id={id+"-error"}>{message}</small>}
            </label>;
          }
          return <fieldset key={row.id} className={s.row}>
            <legend className="sr-only">{t.service} {index+1}</legend>
            {field("label",t.service, row.label.trim() && !/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(row.label) ? "" : t.labelError)}
            {field("quantity",t.qty,quantity?"":t.unitsError)}
            {field("sale",t.sale,sale===null?t.amountError:"")}
            {field("cost",t.cost,row.cost.trim() && parseDzd(row.cost)===null?t.amountError:"")}
            <div className={s.line}>
              <span>{t.line} <bdi>{quantity && sale!==null ? money(quantity*sale) : "—"}</bdi></span>
              {rows.length>1 && <button type="button" aria-label={t.remove+" "+(index+1)} onClick={()=>{
                setRows(rows.filter(r=>r.id!==row.id));
                focusName((rows[index+1]??rows[index-1])!.id);
              }}>{t.remove}</button>}
            </div>
          </fieldset>;
        })}
        {rows.length<maxServices ? <button className={s.add} type="button" onClick={()=>{
          const id=next.current++;
          setRows([...rows,emptyRow(id)]);
          focusName(id);
        }}>
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h14M10 3v14" stroke="currentColor" strokeWidth="1.75"/></svg>{t.add}
        </button> : <p>{t.limit}</p>}
        <div className={s.summary} aria-live="polite">
          <div><strong>{words.total}</strong><strong><bdi>{result?money(result.total):"—"}</bdi></strong></div>
          {result?.margin!=null ? <><div><span>{t.margin}</span><bdi>{money(result.margin)}</bdi></div>
            {result.margin<0 && <p className={s.error}>{t.loss}</p>}</> : <p>{t.noMargin}</p>}
        </div>
      </section>
    </div>
    <section className={s.output}>
      <h2>{t.client}</h2>
      {result && client ? <>
        <CustomerEstimate ref={preview} locale={locale} dates={dates} result={result} />
        <p>{t.private}</p>
        <div className={s.actions}>
          <button className="btn-primary" type="button" onClick={copyQuote}>{t.copy}</button>
          <button className="btn-secondary" type="button" onClick={()=>window.print()}>{t.print}</button>
        </div>
        <p role="status">{notice.text===client?notice.message:""}</p>
      </> : <p>{rows.length===1&&!rows[0]?.label&&!rows[0]?.sale ? t.empty : t.incomplete}</p>}
    </section>
  </div>;
}
