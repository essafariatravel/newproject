"use client";

import { useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { fileNameProblem } from "@/lib/filename";
import { MAX_UPLOAD_BYTES } from "@/lib/types";
import { bytes, formatAmount } from "@/lib/format";

const copy = {
  fr: {
    intro:"Transmettez le justificatif de votre virement. ESSAFARIA vérifie les fonds avant de créditer votre solde. Aucun paiement en ligne.",
    bank:"Coordonnées pour le virement", missing:"Coordonnées bancaires indisponibles.",
    help:"Contacter ESSAFARIA avant tout virement", amount:"Montant du virement (DZD)", quick:"Montants proposés en DZD",
    note:"Référence ou note (facultatif)", example:"Référence de votre virement", file:"Justificatif de virement",
    formats:"PDF, JPG ou PNG · 2 Mo maximum", keep:"Garder le fichier précédent", choose:"Joindre le justificatif", remove:"Retirer", replace:"Remplacer",
    current:"Solde disponible", estimate:"Solde estimé après confirmation", pending:"Envoi…", submit:"Envoyer la demande de recharge",
    invalid:"Saisissez un montant positif avec deux décimales au maximum.", large:"Au-delà de 100 000 000 DZD, contactez ESSAFARIA.",
    oversized:"Le fichier dépasse 2 Mo. Choisissez un fichier plus léger.", empty:"Ce fichier est vide. Choisissez un autre justificatif.",
    badName:"Renommez le fichier avec un nom simple de 200 caractères maximum.", checking:"Lecture du fichier…",
    wrongType:"Choisissez un PDF, JPG ou PNG dont le format correspond à l’extension.", unreadable:"Lecture impossible. Choisissez à nouveau le fichier.",
  },
  en: {
    intro:"Attach your bank transfer receipt. ESSAFARIA checks the funds before crediting your balance. No online payment is taken.",
    bank:"Transfer details", missing:"Bank details unavailable.",
    help:"Contact ESSAFARIA before making a transfer", amount:"Transfer amount (DZD)", quick:"Suggested amounts in DZD",
    note:"Reference or note (optional)", example:"Bank transfer reference", file:"Bank transfer receipt",
    formats:"PDF, JPG or PNG · 2 MB maximum", keep:"Keep previous file", choose:"Attach receipt", remove:"Remove", replace:"Replace",
    current:"Available balance", estimate:"Estimated balance after confirmation", pending:"Sending…", submit:"Send top-up request",
    invalid:"Enter a positive amount with up to two decimal places.", large:"Contact ESSAFARIA for amounts above 100,000,000 DZD.",
    oversized:"This file exceeds 2 MB. Choose a smaller file.", empty:"This file is empty. Choose another receipt.",
    badName:"Rename the file using a simple name of up to 200 characters.", checking:"Reading file…",
    wrongType:"Choose a PDF, JPG or PNG whose format matches its extension.", unreadable:"Unable to read the file. Select it again.",
  },
  ar: {
    intro:"أرفق إيصال التحويل البنكي. تتحقق السفارية من وصول المبلغ قبل إضافته إلى الرصيد. لا يوجد دفع إلكتروني هنا.",
    bank:"بيانات التحويل البنكي", missing:"البيانات البنكية غير متاحة.",
    help:"تواصل مع السفارية قبل أي تحويل", amount:"مبلغ التحويل (دج)", quick:"مبالغ مقترحة بالدينار الجزائري",
    note:"المرجع أو ملاحظة (اختياري)", example:"مرجع التحويل البنكي", file:"إيصال التحويل البنكي",
    formats:"PDF أو JPG أو PNG بحد أقصى ٢ ميغابايت", keep:"الاحتفاظ بالملف السابق", choose:"إرفاق الإيصال", remove:"إزالة", replace:"استبدال",
    current:"الرصيد المتاح", estimate:"الرصيد المتوقع بعد التأكيد", pending:"جارٍ الإرسال…", submit:"إرسال طلب الشحن",
    invalid:"أدخل مبلغًا موجبًا بمنزلتين عشريتين على الأكثر.", large:"تواصل مع السفارية للمبالغ التي تتجاوز 100 000 000 دج.",
    oversized:"الملف أكبر من ٢ ميغابايت. اختر ملفًا أصغر.", empty:"الملف فارغ. اختر إيصالًا آخر.",
    badName:"اختر اسمًا بسيطًا للملف لا يتجاوز ٢٠٠ حرف.", checking:"جارٍ قراءة الملف…",
    wrongType:"اختر ملف PDF أو JPG أو PNG بتنسيق يطابق امتداده.", unreadable:"تعذّرت قراءة الملف. اختره من جديد.",
  },
};

type Locale = keyof typeof copy;

// Screen obvious mistakes before submission. The server verifies the original file again.
async function proofIssue(file:File, t:typeof copy.fr) {
  if (!file.size) return t.empty;
  if (file.size > MAX_UPLOAD_BYTES) return t.oversized;
  if (fileNameProblem(file.name)) return t.badName;
  const signature = file.type==="application/pdf" && /\.pdf$/i.test(file.name) ? [37,80,68,70,45]
    : file.type==="image/jpeg" && /\.jpe?g$/i.test(file.name) ? [255,216,255]
    : file.type==="image/png" && /\.png$/i.test(file.name) ? [137,80,78,71,13,10,26,10] : null;
  if (!signature) return t.wrongType;
  const head = new Uint8Array(await file.slice(0,signature.length).arrayBuffer());
  return signature.every((byte,i)=>head[i]===byte) ? "" : t.wrongType;
}

function FundingFields({balance,locale,onProof}: {
  balance:string; locale:Locale; onProof:(file:File|null)=>void;
}) {
  const t=copy[locale], {pending}=useFormStatus();
  const input=useRef<HTMLInputElement>(null), generation=useRef(0);
  const [file,setFile]=useState<File|null>(null);
  const [checking,setChecking]=useState(false);
  const [drag,setDrag]=useState(false);
  const [issue,setIssue]=useState("");
  const [raw,setAmount]=useState("");
  const [blurred,setBlurred]=useState(false);
  const amount=Number(raw);
  const valid=/^\d+(?:\.\d{1,2})?$/.test(raw) && amount>0 && amount<=100_000_000;
  const amountIssue=valid ? "" : amount>100_000_000 ? t.large : blurred || raw.length>0 && !/^\d+\.?$/.test(raw) ? t.invalid : "";
  const after=(Math.round(Number(balance)*100)+Math.round(amount*100))/100;

  async function select(candidate:File) {
    const id=++generation.current;
    setChecking(true);
    setIssue("");
    const error=await proofIssue(candidate,t).catch(()=>t.unreadable);
    if(generation.current!==id)return;
    setChecking(false);
    setIssue(error);
    if (!error) {setFile(candidate);onProof(candidate);}
  }
  function remove() {
    ++generation.current;
    setChecking(false);
    setIssue("");
    setFile(null);
    onProof(null);
    input.current?.focus();
  }
  return <fieldset disabled={pending} className="funding-fields">
    <div>
      <label htmlFor="topup-amount">{t.amount}</label>
      <input id="topup-amount" name="amount" className="input" type="text" dir="ltr" inputMode="decimal"
        required maxLength={15} autoComplete="off" value={raw} placeholder="0.00"
        aria-invalid={Boolean(amountIssue)} aria-describedby={amountIssue?"funding-amount-error":undefined}
        onChange={e=>{setBlurred(false);setAmount(e.target.value.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace(/[ \u00a0\u202f٬]/g,"").replace(/[,٫]/g,"."));}}
        onBlur={()=>setBlurred(true)}/>
      {amountIssue && <p id="funding-amount-error" role="alert">{amountIssue}</p>}
      <div className="funding-amounts" role="group" aria-label={t.quick}>
        {[10000,20000,25000,50000,100000].map(n=><button key={n} type="button" aria-pressed={valid&&amount===n}
          aria-label={formatAmount(n)} onClick={()=>setAmount(String(n))}><bdi dir="ltr">{formatAmount(n).replace(" DZD","")}</bdi></button>)}
      </div>
    </div>
    <div>
      <label htmlFor="topup-proof">{t.file}</label>
      <div className="funding-proof" data-attached={!!file} data-drag={drag}
        onDragOver={e=>{e.preventDefault();if(!pending)setDrag(true)}}
        onDragLeave={e=>{if(!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)))setDrag(false)}}
        onDrop={e=>{
          e.preventDefault();setDrag(false);if(pending)return;
          const files=e.dataTransfer.files,candidate=files[0];
          if(!candidate||files.length!==1){
            ++generation.current;setChecking(false);setIssue({fr:"Déposez un seul justificatif.",en:"Drop only one receipt.",ar:"أرفقوا إيصالاً واحداً فقط."}[locale]);return;
          }
          void select(candidate);
        }}>
        {file && <div className="funding-file"><bdi>{file.name}</bdi><small><bdi>{bytes(file.size)}</bdi></small></div>}
        <label className="funding-picker">
          {file?t.replace:t.choose}
          <input id="topup-proof" ref={input} type="file" name="proof" accept=".pdf,.jpg,.jpeg,.png"
            aria-describedby="topup-proof-help funding-check" aria-invalid={!!issue}
            onChange={e=>{const next=e.target.files?.[0];if(next)void select(next);e.target.value="";}}/>
        </label>
        {file && <button type="button" onClick={remove}>{t.remove}</button>}
      </div>
      <p id="topup-proof-help">{t.formats}</p>
      <p id="funding-check" className="sr-only" role="status">{checking?t.checking:file?<bdi>{file.name}</bdi>:""}</p>
      {issue && <p role="alert">{issue} {file && <button type="button" onClick={()=>setIssue("")}>{t.keep}</button>}</p>}
    </div>
    <div>
      <label htmlFor="topup-note">{t.note}</label>
      <input className="input" id="topup-note" name="note" placeholder={t.example} dir="auto" maxLength={500}/>
    </div>
    <dl className="funding-summary">
      <div><dt>{t.current}</dt><dd><bdi dir="ltr">{formatAmount(balance)}</bdi></dd></div>
      <div><dt>{t.estimate}</dt><dd aria-live="polite"><bdi dir="ltr">{valid?formatAmount(after):"—"}</bdi></dd></div>
    </dl>
    <button type="submit" className="btn-primary" disabled={!file||checking||!valid||pending||Boolean(issue)}>{pending?t.pending:t.submit}</button>
  </fieldset>;
}

export function FundingForm({balance,locale,action,bank,back}:{
  balance:string;locale:Locale;action:(data:FormData)=>Promise<void>;bank?:ReactNode;back:string;
}) {
  const t=copy[locale],proof=useRef<File|null>(null);
  const [key]=useState(()=>crypto.randomUUID());
  return <div className="funding">
    <p>{t.intro}</p>
    {bank?<details><summary>{t.bank}</summary>{bank}</details>:
      <p className="funding-contact">{t.missing} <a href="/portal/profile?tab=support&category=finance">{t.help}</a></p>}
    <form id="topup" onSubmit={event=>{if(event.currentTarget.querySelector("button[type=submit]:disabled"))event.preventDefault();}} action={async data=>{
      if(!proof.current)return;
      data.set("proof",proof.current);
      await action(data);
    }}>
      <input type="hidden" name="back" value={back}/>
      <input type="hidden" name="idempotencyKey" value={key} suppressHydrationWarning/>
      <FundingFields balance={balance} locale={locale} onProof={file=>{proof.current=file;}}/>
    </form>
  </div>;
}
