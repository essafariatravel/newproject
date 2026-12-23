"use client";

import { useEffect, useRef, useState } from "react";
import { uuid } from "@/lib/traveller-hub-policy";
import { reconcileReceipt } from "./receipt-recovery";
import { workflowCopy } from "./workflow-copy";

type Row = {applicationId:string; reference:string};

export async function readGroupReceipt(id:string, count?:number): Promise<Row[] | null> {
  if (!uuid(id)) throw Error("Invalid attempt");
  const response = await fetch("/api/agency/groups", {
    method:"POST", cache:"no-store", signal:AbortSignal.timeout(12000),
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:"receipt", id}),
  });
  if (!response.ok) throw Error("Receipt unavailable");
  const {applications: rows} = await response.json();
  if (rows === null) return null;
  if (!Array.isArray(rows) || rows.length < 2 || (count !== undefined && rows.length !== count)
    || !rows.every(row => uuid(row?.applicationId) && typeof row.reference === "string")
    || new Set(rows.map(row => row.applicationId)).size !== rows.length) throw Error("Incomplete receipt");
  return rows as Row[];
}

const messages = {
  fr: {
    offline:"Connexion interrompue. La vérification reprendra dès votre retour en ligne.",
    unavailable:"Réception impossible à vérifier. Aucun nouvel envoi n’a été lancé.",
    missing:"Pas encore de confirmation. Consultez vos dossiers avant de réessayer.",
    retry:"Renvoyer la même demande",
  },
  en: {
    offline:"You’re offline. We’ll check again when you reconnect.",
    unavailable:"We couldn’t check receipt. Nothing was sent again.",
    missing:"No confirmation yet. Check your applications before retrying.",
    retry:"Resend the same request",
  },
  ar: {
    offline:"انقطع الاتصال. سنعاود التحقق عند عودته.",
    unavailable:"تعذر التحقق من الاستلام. لم يُعَد إرسال الطلب.",
    missing:"لم يتأكد الاستلام بعد. راجعوا ملفاتكم قبل إعادة المحاولة.",
    retry:"إعادة إرسال الطلب نفسه",
  },
};

type Props<T> = {
  locale: keyof typeof messages;
  attempt: string;
  group?: boolean;
  read: (attempt:string) => Promise<T | null>;
  received: (receipt:T) => void;
  dismiss?: () => void;
  retry?: () => void;
  amount?: string;
};

/** A single recovery path for a lost response, an offline tab and a reload.
 * Only the explicit retry button is allowed to invoke the payment flow. */
export function RequestRecovery<T>(props:Props<T>) {
  const {attempt,locale,group,dismiss,retry,amount} = props;
  const copy = workflowCopy[locale];
  const text = messages[locale];
  const [status,setStatus] = useState<"checking"|"offline"|"missing"|"unavailable">("checking");
  const [revision,setRevision] = useState(0);
  const handlers = useRef(props);
  const dismissOnNextCheck = useRef(false);
  useEffect(() => { handlers.current = props; });
  useEffect(() => {
    let current: AbortController | undefined;
    function check() {
      current?.abort();
      const dismissIfMissing = dismissOnNextCheck.current;
      dismissOnNextCheck.current = false;
      const controller = new AbortController();
      current = controller;
      setStatus("checking");
      void reconcileReceipt(
        () => handlers.current.read(attempt),
        () => navigator.onLine !== false,
        controller.signal,
        dismissIfMissing ? [0] : undefined,
      ).then(result => {
        if (controller.signal.aborted) return;
        switch (result.state) {
          case "received": handlers.current.received(result.receipt); break;
          case "missing":
            // Never release the saved attempt on a stale, failed or offline lookup.
            if (dismissIfMissing && handlers.current.dismiss) handlers.current.dismiss();
            else setStatus("missing");
            break;
          case "offline": setStatus("offline"); break;
          case "unavailable": setStatus("unavailable"); break;
          case "stopped": break;
        }
      }).catch(() => { if (!controller.signal.aborted) setStatus("unavailable"); });
    }
    // Defer the first read to avoid duplicate calls from a discarded React mount.
    const timer = window.setTimeout(check, 0);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      current?.abort();
      window.clearTimeout(timer);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  },[attempt,revision]);

  return <section className="recovery-check">
    <h2>{copy.last}</h2>
    <p role="status" aria-live="polite">{status === "checking" ? copy.checking : text[status]}</p>
    <div>
      {status !== "checking" && <button type="button" className="btn-primary"
        onClick={() => {setStatus("checking"); setRevision(n=>n+1);}}>{copy.check}</button>}
      <a className="btn-secondary" target="_blank" rel="noopener noreferrer"
        href={group ? "/portal/applications/groups" : "/portal/applications"}>{copy.activity} ↗</a>
      {status === "missing" && retry && <button type="button" className="btn-secondary"
        onClick={retry}>{text.retry}{amount && <> · <bdi>{amount}</bdi></>}</button>}
      {status === "missing" && dismiss && <button type="button" className="booking-link"
        onClick={() => {
          if (!window.confirm(copy.leave)) return;
          dismissOnNextCheck.current = true;
          setStatus("checking");
          setRevision(n=>n+1);
        }}>{copy.dismiss}</button>}
    </div>
  </section>;
}
