"use client";

/**
 * Wallet top-up UI — §10/§11.
 *
 * One client component for both sides of the flow:
 *   - TopupRequestForm: agency raises a request (amount + optional note) with a
 *     live preview of the resulting balance,
 *   - TopupProcessForm: authorised staff credit or reject a pending request,
 *     with the exact balance movement shown before confirming.
 *
 * Neither form decides anything: all validation, authorisation and money
 * movement happen server-side in the top-up service.
 */
import { useState,useRef,useEffect } from "react";
import {useRouter} from "next/navigation";
import {isTerminalTopup,parseTopupState,type TopupDecisionState} from "@/lib/topup-decision-state";
import { SubmitButton } from "@/components/forms";
import { formatAmount } from "@/lib/format";
import { contentT } from "@/lib/i18n-content";
import { MAX_UPLOAD_BYTES } from "@/lib/types";

export interface TopupCopy {
  amountLabel: string;
  amountPlaceholder: string;
  noteLabel: string;
  notePlaceholder: string;
  submit: string;
  sending: string;
  resultingBalance: string;
  currentBalance: string;
  creditLabel: string;
  rejectLabel: string;
  reasonLabel: string;
  reasonPlaceholder: string;
  confirmCredit: string;
  confirmReject: string;
  processing: string;
  requestedAmount: string;
  creditedAmount: string;
  maxNote: string;
}

export function TopupRequestForm({
  action,
  back,
  currentBalance,
  locale,
  copy,
  disabled,
  disabledReason,
  smart = false,
}: {
  action: (formData: FormData) => Promise<void>;
  back: string;
  currentBalance: string;
  locale: "en" | "fr" | "ar";
  copy: TopupCopy;
  disabled?: boolean;
  disabledReason?: string;
  smart?: boolean;
}) {
  const [amount, setAmount] = useState("");
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [proofError, setProofError] = useState<string | null>(null);
  const [proofName,setProofName]=useState("");
  const smartCopy={fr:{quick:"Montants suggérés",choose:"Choisir le justificatif",change:"Remplacer le justificatif"},en:{quick:"Suggested amounts",choose:"Choose receipt",change:"Replace receipt"},ar:{quick:"مبالغ مقترحة",choose:"اختيار الإيصال",change:"استبدال الإيصال"}}[locale];
  const ct = contentT(locale);
  const numeric = Number(amount);
  const valid = Number.isFinite(numeric) && numeric > 0;
  const after = valid ? Number(currentBalance) + numeric : null;

  return (
    <form action={action} className="space-y-4" id="topup">
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} suppressHydrationWarning />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="topup-amount">
            {copy.amountLabel} *
          </label>
          <input
            id="topup-amount"
            name="amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            className="input tabular-nums"
            placeholder={copy.amountPlaceholder}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          {smart?<div className="wallet-quick-amounts" aria-label={smartCopy.quick}>{[10000,25000,50000,100000].map(n=><button key={n} type="button" aria-pressed={numeric===n} onClick={()=>setAmount(String(n))}>{formatAmount(String(n),"DZD",locale)}</button>)}</div>:null}
        </div>
        <div>
          <label className="label" htmlFor="topup-note">
            {copy.noteLabel}
          </label>
          <input
            id="topup-note"
            name="note"
            maxLength={500}
            className="input"
            placeholder={copy.notePlaceholder}
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="topup-proof">{ct("Bank transfer receipt")} *</label>
        <div className={smart?"wallet-proof":undefined}>{smart?<label className="wallet-proof-picker" htmlFor="topup-proof"><strong>{proofName?smartCopy.change:smartCopy.choose}</strong>{proofName?<span dir="auto">{proofName}</span>:null}</label>:null}<input id="topup-proof" name="proof" type="file" required accept=".pdf,.jpg,.jpeg,.png" className={smart?"wallet-proof-input":"input"} aria-describedby="topup-proof-help"
          onChange={(event) => {const file=event.target.files?.[0];setProofName(file?.name??"");setProofError(file&&file.size>MAX_UPLOAD_BYTES?ct("Files must be 2 MB or smaller."):null)}} /></div>
        <p id="topup-proof-help" className="mt-1 text-base text-slate-500">{ct("PDF, JPG or PNG, up to 2 MB. Your balance changes only after ESSAFARIA confirms the transfer.")}</p>
        {proofError ? <p role="alert" className="mt-1 text-base text-red-700">{proofError}</p> : null}
      </div>

      <dl className="grid grid-cols-1 gap-2 rounded-lg border border-line/70 bg-ivory-50/60 p-4 text-base sm:grid-cols-2">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate-500">{copy.currentBalance}</dt>
          <dd className="font-semibold tabular-nums text-navy-900">
            {formatAmount(currentBalance, "DZD", locale)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate-500">{ct("Balance after confirmation")}</dt>
          <dd className="font-semibold tabular-nums text-navy-900">
            {after === null ? "—" : formatAmount(after.toFixed(2), "DZD", locale)}
          </dd>
        </div>
      </dl>

      {disabled ? (
        <p className="rounded-lg border border-gold-200 bg-gold-50 px-4 py-2 text-base text-gold-800">{disabledReason}</p>
      ) : null}

      <SubmitButton className="btn-primary" pendingLabel={copy.sending} disabled={disabled || Boolean(proofError) || (smart&&(!valid||!proofName))}>
        {copy.submit}
      </SubmitButton>
    </form>
  );
}

export function TopupProcessForm({
  action,
  back,
  requestId,
  requestedAmount,
  agencyBalance,
  locale,
  copy,
  proofAvailable = false,
}: {
  action: (formData: FormData) => Promise<void>;
  back: string;
  requestId: string;
  requestedAmount: string;
  agencyBalance: string;
  locale: "en" | "fr" | "ar";
  copy: TopupCopy;
  proofAvailable?: boolean;
}) {
  const ct = contentT(locale);
  const [decision, setDecision] = useState<"CREDIT" | "REJECT">("CREDIT");
  const [amount, setAmount] = useState(requestedAmount);
  const numeric = Number(amount);
  const valid = Number.isFinite(numeric) && numeric > 0 && numeric<=Number(requestedAmount);
  const after = valid ? Number(agencyBalance) + numeric : null;
  const router=useRouter();
  const busyRef=useRef(false);
  const terminalRef=useRef<TopupDecisionState|null>(null);
  const [phase,setPhase]=useState<"idle"|"processing"|"verifying"|"uncertain"|"done">("idle");
  const [result,setResult]=useState<TopupDecisionState|null>(null);
  const [message,setMessage]=useState("");
  const [elapsed,setElapsed]=useState(0);
  const text={fr:{processing:"Validation sécurisée du crédit…",verifying:"Vérification du registre financier…",uncertain:"Confirmation non reçue. Vérifiez le statut avant de recommencer.",check:"Vérifier le statut",pending:"Demande toujours en attente. Vous pouvez réessayer si nécessaire.",credited:"Recharge confirmée",rejected:"Demande refusée",cancelled:"Demande annulée",refresh:"Actualiser les finances",error:"Opération non confirmée. Vérifiez le statut.",balance:"Solde après transaction"},en:{processing:"Secure transaction processing…",verifying:"Checking the financial ledger…",uncertain:"Confirmation not received. Check status before trying again.",check:"Check status",pending:"Request still pending. Retry if necessary.",credited:"Credit confirmed",rejected:"Request rejected",cancelled:"Request cancelled",refresh:"Refresh billing",error:"Operation not confirmed. Check status.",balance:"Balance after transaction"},ar:{processing:"جارٍ التحقق من المعاملة المالية…",verifying:"جارٍ التحقق من السجل المالي…",uncertain:"لم يصل التأكيد. تحققوا من الحالة قبل المحاولة مجدداً.",check:"التحقق من الحالة",pending:"الطلب لا يزال قيد الانتظار. يمكن إعادة المحاولة عند الحاجة.",credited:"تم تأكيد الرصيد",rejected:"تم رفض الطلب",cancelled:"تم إلغاء الطلب",refresh:"تحديث المالية",error:"لم يتم تأكيد العملية. تحققوا من الحالة.",balance:"الرصيد بعد المعاملة"}}[locale];
  useEffect(()=>{if(phase!=="processing"&&phase!=="verifying")return;const start=Date.now();setElapsed(0);const timer=setInterval(()=>setElapsed(Math.floor((Date.now()-start)/1000)),1000);return()=>clearInterval(timer)},[phase]);
  function finish(state:TopupDecisionState){if(terminalRef.current)return;terminalRef.current=state;setResult(state);setPhase("done");setMessage("");}
  useEffect(()=>{if(!result)return;const timer=setTimeout(()=>router.refresh(),3000);return()=>clearTimeout(timer)},[result,router]);
  async function timedFetch(url:string,init:RequestInit,timeout:number){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeout);try{return await fetch(url,{...init,signal:controller.signal});}finally{clearTimeout(timer)}}
  async function recover(manual=false){
    setPhase("verifying");
    for(let n=0;n<(manual?1:4);n++){
      try{
        const response=await timedFetch("/api/admin/topup-decision?requestId="+encodeURIComponent(requestId),{cache:"no-store"},7000);
        if(response.ok){const state=parseTopupState(await response.json());if(!state)continue;if(isTerminalTopup(state)){finish(state);return;}if(manual&&state.status==="PENDING"){setPhase("idle");setMessage(text.pending);return;}}
        else if(response.status===401||response.status===403)break;
      }catch{/* A read-only check is safe to repeat. */}
      if(n<3&&!manual)await new Promise(resolve=>setTimeout(resolve,1500));
    }
    setPhase("uncertain");setMessage(text.uncertain);
  }
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busyRef.current||phase!=="idle"||(decision==="CREDIT"&&(!valid||!proofAvailable)))return;
    busyRef.current=true;
    const form=new FormData(event.currentTarget);
    setPhase("processing");setMessage("");
    // Independently verify the committed ledger while a slow response is pending.
    // Polling only reads; the POST is never automatically repeated.
    let stopped=false,checking=false;
    const probe=setInterval(async()=>{if(stopped||checking||terminalRef.current)return;checking=true;try{const response=await timedFetch("/api/admin/topup-decision?requestId="+encodeURIComponent(requestId),{cache:"no-store"},5000);if(response.ok&&!stopped){const state=parseTopupState(await response.json());if(state&&isTerminalTopup(state)&&!stopped)finish(state);}}catch{}finally{checking=false}},3000);
    try{
      const response=await timedFetch("/api/admin/topup-decision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId,decision,amount:decision==="CREDIT"?numeric:undefined,decisionNote:String(form.get("decisionNote")??"")})},20000);
      stopped=true;clearInterval(probe);if(terminalRef.current)return;
      const data=await response.json().catch(()=>null);
      const state=parseTopupState(data);if(response.ok&&state&&isTerminalTopup(state)){finish(state);return;}
      if(response.status===400&&data?.error){setMessage(data.error);setPhase("idle");return;}
      await recover();
    }catch{stopped=true;clearInterval(probe);if(!terminalRef.current)await recover();}finally{stopped=true;clearInterval(probe);busyRef.current=false;}
  }
  const locked=phase!=="idle";
  if(result)return <div className="space-y-2 border-t border-line pt-4" role="status"><strong className="text-navy-900">{result.status==="PROCESSED"?text.credited:result.status==="REJECTED"?text.rejected:text.cancelled}</strong><p className="text-sm text-slate-600">{result.reference}{result.walletReference?" · "+result.walletReference:""}</p>{result.balanceAfter!==null?<p className="tabular-nums">{text.balance}: <strong>{formatAmount(result.balanceAfter,"DZD",locale)}</strong></p>:null}<button type="button" className="btn-secondary btn-sm" onClick={()=>router.refresh()}>{text.refresh}</button></div>;

  return (
    <form action={action} onSubmit={submit} className="space-y-4" aria-busy={phase==="processing"||phase==="verifying"}>
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="decision" value={decision} />
      {message?<p role="status" className="text-sm text-slate-700">{message}</p>:null}
      <fieldset disabled={locked} className="space-y-4">

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setDecision("CREDIT")}
          className={decision === "CREDIT" ? "btn-primary btn-sm" : "btn-secondary btn-sm"}
          aria-pressed={decision === "CREDIT"}
        >
          {copy.creditLabel}
        </button>
        <button
          type="button"
          onClick={() => setDecision("REJECT")}
          className={decision === "REJECT" ? "btn-danger btn-sm" : "btn-secondary btn-sm"}
          aria-pressed={decision === "REJECT"}
        >
          {copy.rejectLabel}
        </button>
      </div>

      {decision === "CREDIT" ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`amount-${requestId}`}>
                {copy.creditedAmount} *
              </label>
              <input
                id={`amount-${requestId}`}
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                max={requestedAmount}
                required
                className="input tabular-nums"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor={`note-${requestId}`}>
                {copy.noteLabel}
              </label>
              <input id={`note-${requestId}`} name="decisionNote" maxLength={500} className="input" placeholder={copy.notePlaceholder} />
            </div>
          </div>
          <dl className="grid grid-cols-1 gap-2 rounded-lg border border-line/70 bg-ivory-50/60 p-4 text-base sm:grid-cols-3">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">{copy.requestedAmount}</dt>
              <dd className="font-semibold tabular-nums text-navy-900">{formatAmount(requestedAmount, "DZD", locale)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">{copy.currentBalance}</dt>
              <dd className="font-semibold tabular-nums text-navy-900">{formatAmount(agencyBalance, "DZD", locale)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">{copy.resultingBalance}</dt>
              <dd className="font-semibold tabular-nums text-navy-900">
                {after === null ? "—" : formatAmount(after.toFixed(2), "DZD", locale)}
              </dd>
            </div>
          </dl>
          <button type="submit" className="btn-primary btn-sm" disabled={!proofAvailable||!valid||locked}>{copy.confirmCredit}</button>
        </>
      ) : (
        <>
          <div>
            <label className="label" htmlFor={`reason-${requestId}`}>
              {copy.reasonLabel} *
            </label>
            <input
              id={`reason-${requestId}`}
              name="decisionNote"
              required
              minLength={3}
              maxLength={500}
              className="input"
              placeholder={copy.reasonPlaceholder}
            />
          </div>
          <button type="submit" className="btn-danger btn-sm" disabled={locked}>{copy.confirmReject}</button>
        </>
      )}
      </fieldset>
      {phase==="processing"||phase==="verifying"?<p role="status" className="text-sm tabular-nums text-slate-600">{phase==="processing"?text.processing:text.verifying} · {elapsed}s</p>:null}
      {phase==="uncertain"?<button type="button" className="btn-secondary btn-sm" onClick={()=>{if(busyRef.current)return;busyRef.current=true;void recover(true).finally(()=>{busyRef.current=false})}}>{text.check}</button>:null}
    </form>
  );
}
