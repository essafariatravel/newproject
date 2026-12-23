"use client";

import {useRef,useState} from "react";

const words={
 fr:{heading:"Préparer un e-mail",reference:"Référence du dossier (facultatif)",legal:"Nouvelle raison sociale souhaitée",billing:"Correction de facturation souhaitée",text:"Votre message",to:"Destinataire",copy:"Copier le message",done:"Copié",error:"Sélectionnez le texte pour le copier.",mail:"Ouvrir la messagerie",close:"Fermer",prompt:"Bonjour,\n\nPouvez-vous m’aider sur le point suivant ?\n\nMerci.",change:"Bonjour,\n\nPouvez-vous vérifier cette demande de correction et me confirmer les justificatifs nécessaires ?\n\nMerci.",note:"Aucune donnée ne sera modifiée. Vérifiez le message dans votre messagerie avant de l’envoyer."},
 en:{heading:"Prepare an email",reference:"Case reference (optional)",legal:"Requested legal name",billing:"Requested billing correction",text:"Your message",to:"Recipient",copy:"Copy message",done:"Copied",error:"Select the text to copy it.",mail:"Open email app",close:"Close",prompt:"Hello,\n\nCould you help with the following?\n\nThank you.",change:"Hello,\n\nCould you review this correction and let me know which supporting documents you need?\n\nThank you.",note:"No records will be changed. Review the message in your email app before sending."},
 ar:{heading:"تحضير بريد إلكتروني",reference:"مرجع الطلب (اختياري)",legal:"الاسم القانوني الجديد المطلوب",billing:"تصحيح بيانات الفوترة المطلوب",text:"رسالتكم",to:"المستلم",copy:"نسخ الرسالة",done:"تم النسخ",error:"حددوا النص لنسخه.",mail:"فتح تطبيق البريد",close:"إغلاق",prompt:"مرحبًا،\n\nهل يمكنكم مساعدتي في الموضوع التالي؟\n\nشكرًا.",change:"مرحبًا،\n\nيرجى مراجعة طلب التعديل وإبلاغي بالوثائق المطلوبة.\n\nشكرًا.",note:"لن تتغير أي بيانات. راجعوا رسالتكم في تطبيق البريد قبل إرسالها."}
};
type Props={locale:keyof typeof words;category:string;label:string;email:string;legal?:boolean;billing?:boolean};
export function SupportMessage({locale,category,label,email,legal,billing}:Props){
 const t=words[locale],change=legal||billing;
 const dialog=useRef<HTMLDialogElement>(null),[fields,setFields]=useState<Record<string,{value:string;text:string}>>({});
 const [feedback,setFeedback]=useState("");
 const data=fields[category]??{value:"",text:change?t.change:t.prompt};
 function update(part:Partial<typeof data>){
   setFields(old=>({...old,[category]:{...data,...part}}));setFeedback("");
 }
 const field=legal?t.legal:billing?t.billing:t.reference;
 const subject="ESSAFARIA VISA OS — "+category.replace(/[\r\n]/g," ");
 const body=(data.value.trim()?field+" · "+data.value.trim()+"\n\n":"")+data.text.trim();
 const valid=Boolean(data.text.trim()&&(!change||data.value.trim()));
 const href=/^[^@\s?&#]+@[^@\s?&#]+$/.test(email)?"mailto:"+email+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body):"";
 return <>
   <button className={change?"profile-text-action":"btn-primary"} aria-haspopup="dialog" type="button" onClick={()=>{setFeedback("");dialog.current?.showModal()}}>{label}</button>
   <dialog className="p36-panel" ref={dialog} aria-label={t.heading}>
     <header><h2>{t.heading}</h2><button className="p36-command" type="button" aria-label={t.close} onClick={()=>dialog.current?.close()}>×</button></header>
     <p>{t.to} · <bdi>{email}</bdi></p>
     <strong>{category}</strong>
     <label>{field}<input className="input" autoComplete="off" dir="auto" maxLength={160} required={!!change} value={data.value} onChange={e=>update({value:e.target.value})}/></label>
     <label>{t.text}<textarea className="input" dir="auto" rows={6} maxLength={1500} value={data.text} onChange={e=>update({text:e.target.value})}/></label>
     <small>{t.note}</small>
     <footer>
       <button type="button" className="btn-secondary" disabled={!valid} onClick={async()=>{
         try{await navigator.clipboard.writeText(subject+"\n\n"+body);setFeedback(t.done)}
         catch{setFeedback(t.error)}
       }}>{t.copy}</button>
       {href&&<a className="btn-primary" aria-disabled={!valid} href={valid?href:undefined}>{t.mail}</a>}
     </footer>
     <p role="status">{feedback}</p>
   </dialog>
 </>;
}

