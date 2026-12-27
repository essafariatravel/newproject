"use client";

import {useId, useRef, useState} from "react";
import {useFormStatus} from "react-dom";
import {requestCancellationAction} from "@/app/actions/cancellations";

const copy = {
  fr: {
    trigger: "Demander l’annulation", title: "Demande d’annulation", close: "Fermer",
    effect: "Le dossier reste ouvert pendant l’examen de votre demande par ESSAFARIA. Le remboursement n’est pas garanti.",
    paid: "Montant net payé", label: "Motif de la demande", hint: "8 caractères minimum",
    prompt: "Précisez la raison ou choisissez un motif ci-dessus.",
    choices: ["Demande du voyageur", "Changement de dates", "Erreur de saisie"],
    keep: "Conserver le dossier", send: "Envoyer la demande", pending: "Envoi…",
  },
  en: {
    trigger: "Request cancellation", title: "Cancellation request", close: "Close",
    effect: "The application stays open while ESSAFARIA reviews your request. A refund is not guaranteed.",
    paid: "Net amount paid", label: "Reason for cancellation", hint: "At least 8 characters",
    prompt: "Explain your request or select a reason above.",
    choices: ["Traveller request", "Change of dates", "Data entry error"],
    keep: "Keep application", send: "Send request", pending: "Sending…",
  },
  ar: {
    trigger: "طلب الإلغاء", title: "طلب إلغاء الملف", close: "إغلاق",
    effect: "يبقى الملف مفتوحاً أثناء دراسة أسفارية لطلبكم. استرداد المبلغ غير مضمون.",
    paid: "صافي المبلغ المدفوع", label: "سبب طلب الإلغاء", hint: "8 أحرف على الأقل",
    prompt: "اكتبوا السبب أو اختاروا أحد الأسباب أعلاه.",
    choices: ["طلب المسافر", "تغيير التواريخ", "خطأ في البيانات"],
    keep: "إبقاء الملف", send: "إرسال الطلب", pending: "جارٍ الإرسال…",
  },
} as const;

type Props = {
  id:string;
  locale:keyof typeof copy;
  reference:string;
  summary:string;
  netPaid:string|null;
};

function RequestFields({locale,close}:Pick<Props,"locale">&{close:()=>void}) {
  const t=copy[locale];
  const {pending}=useFormStatus();
  const [reason,setReason]=useState("");
  const uid=useId();
  const length=reason.trim().length;
  return <>
    <div className="withdraw-reason">
      <label htmlFor={uid}>{t.label} *</label>
      <div className="withdraw-choices">
        {t.choices.map(value=><button key={value} type="button" aria-pressed={reason===value}
          disabled={pending} onClick={()=>setReason(value)}>{value}</button>)}
      </div>
      <textarea id={uid} name="reason" rows={3} className="input" value={reason} required minLength={8} maxLength={1000}
        readOnly={pending} onChange={e=>setReason(e.currentTarget.value)}
        placeholder={t.prompt} aria-describedby={uid+"-help"} aria-invalid={length>0&&length<8||undefined}/>
      <div id={uid+"-help"} className="withdraw-help">
        <span data-short={Boolean(reason)&&length<8}>{t.hint}</span><bdi>{reason.length}/1000</bdi>
      </div>
    </div>
    <footer className="cancellation-dialog-footer">
      <button type="button" className="btn-secondary" disabled={pending} onClick={close}>{t.keep}</button>
      <button type="submit" className="btn-primary" disabled={length<8||pending} aria-busy={pending}>
        {pending?t.pending:t.send}
      </button>
    </footer>
  </>;
}

/** Agency requests only. The server checks access, status and pending requests under a lock. */
export function CancellationRequest({id,locale,reference,netPaid,summary}:Props) {
  const t=copy[locale];
  const uid=useId();
  const trigger=useRef<HTMLButtonElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const [pending,setPending]=useState(false);
  const [revision,setRevision]=useState(0);
  const close=()=>{if(!pending)dialog.current?.close()};
  return <>
    <button type="button" className="case-cancel-request" ref={trigger} aria-haspopup="dialog"
      onClick={()=>{setRevision(n=>n+1);dialog.current?.showModal()}}>{t.trigger}</button>
    <dialog ref={dialog} className="cancellation-dialog case-request-dialog" dir={locale==="ar"?"rtl":"ltr"}
      aria-labelledby={uid+"-title"} aria-describedby={uid+"-effect"}
      onCancel={e=>{if(pending)e.preventDefault()}} onClose={()=>trigger.current?.focus({preventScroll:true})}>
      <div className="cancellation-dialog-inner">
        <header>
          <div><small><bdi>{reference}</bdi></small><h2 id={uid+"-title"}>{t.title}</h2></div>
          <button type="button" disabled={pending} className="btn-secondary" aria-label={t.close} onClick={close}>×</button>
        </header>
        <div className="withdraw-subject">
          <strong><bdi>{summary}</bdi></strong>
          {netPaid!==null&&<div><span>{t.paid}</span><strong><bdi>{netPaid}</bdi></strong></div>}
        </div>
        <p id={uid+"-effect"}>{t.effect}</p>
        <form action={async data=>{
          if(pending)return;
          setPending(true);
          try {await requestCancellationAction(data)}
          finally {setPending(false);dialog.current?.close()}
        }}>
          <input type="hidden" name="applicationId" value={id}/>
          <RequestFields key={revision} locale={locale} close={close}/>
        </form>
      </div>
    </dialog>
  </>;
}
