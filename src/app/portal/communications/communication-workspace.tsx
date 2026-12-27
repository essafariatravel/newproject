"use client";
import {useEffect,useLayoutEffect,useRef,useState,useTransition,type ReactNode} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useFormStatus} from "react-dom";
import {postMessageAction} from "@/app/actions/communications";
import {CaseMessagesRead} from "../applications/case-messages-read";

type Locale="fr"|"en"|"ar";
const labelsByLocale={
 fr:{replace:"Remplacer",provide:"Ajouter",unread:"Non lu",sent:"Message envoyé",list:"Choisissez un voyageur pour consulter ses échanges.",view:"Voir le dossier",all:"Documents demandés",templates:"Réponses rapides",back:"Retour aux conversations",received:"Dernier message d’ESSAFARIA",details:"Dossier"},
 en:{replace:"Replace",provide:"Add",unread:"Unread",sent:"Message sent",list:"Choose a traveller to review their conversation.",view:"View case",all:"Requested documents",templates:"Quick replies",back:"Back to conversations",received:"Last message from ESSAFARIA",details:"Case"},
 ar:{replace:"استبدال",provide:"إضافة",unread:"غير مقروءة",sent:"تم إرسال الرسالة",list:"اختر مسافرًا لقراءة المحادثة.",view:"عرض الطلب",all:"الوثائق المطلوبة",templates:"ردود سريعة",back:"العودة إلى المحادثات",received:"آخر رسالة من السفارية",details:"الطلب"}
} as const;
const translations={
 fr:{search:"Voyageur, référence ou message…",send:"Envoyer",sending:"Envoi…",write:"Écrire à ESSAFARIA…",privacy:"Visible uniquement par votre agence et ESSAFARIA.",templates:"Réponses rapides",refresh:"Actualiser",bottom:"Derniers messages",draft:"Brouillon",items:[["Suivi du dossier","Bonjour, pourriez-vous nous communiquer l’état d’avancement de ce dossier ? Merci."],["Documents requis","Bonjour, pourriez-vous nous préciser les documents complémentaires nécessaires ? Merci."],["Délai","Bonjour, pourriez-vous nous indiquer le délai estimé de traitement ? Merci."],["Confirmation","Bonjour, nous confirmons la réception de votre message. Merci."],["Précisions","Bonjour, pourriez-vous nous apporter quelques précisions à ce sujet ? Merci."]]},
 en:{search:"Traveller, reference or message…",send:"Send",sending:"Sending…",write:"Write to ESSAFARIA…",privacy:"Visible only to your agency and ESSAFARIA.",templates:"Quick replies",refresh:"Refresh",bottom:"Latest messages",draft:"Draft",items:[["Case update","Hello, could you provide an update on this case? Thank you."],["Documents","Hello, could you clarify which additional documents are required? Thank you."],["Processing time","Hello, could you provide an estimated processing time? Thank you."],["Confirmation","Hello, we confirm receipt of your message. Thank you."],["Clarification","Hello, could you clarify this matter? Thank you."]]},
 ar:{search:"المسافر أو المرجع أو الرسالة…",send:"إرسال",sending:"جارٍ الإرسال…",write:"اكتبوا إلى السفارية…",privacy:"مرئية لوكالتكم وفريق السفارية فقط.",templates:"ردود سريعة",refresh:"تحديث",bottom:"أحدث الرسائل",draft:"مسودة",items:[["متابعة الطلب","مرحبًا، هل يمكنكم إبلاغنا بمستجدات الطلب؟ شكرًا."],["الوثائق المطلوبة","مرحبًا، ما الوثائق الإضافية المطلوبة؟ شكرًا."],["مدة المعالجة","مرحبًا، هل يمكنكم تحديد مدة المعالجة المتوقعة؟ شكرًا."],["تأكيد","مرحبًا، نؤكد استلام رسالتكم. شكرًا."],["استفسار","مرحبًا، هل يمكنكم توضيح هذا الأمر؟ شكرًا."]]}
} as const;
const signature={
 fr:{replace:"Remplacer le brouillon ?",keep:"Conserver",confirm:"Remplacer",clear:"Effacer le brouillon",clearQuestion:"Effacer le texte rédigé ?",shortcut:"Ctrl + Entrée pour envoyer",newMessages:"Nouveaux messages",lastOut:"Dernier message envoyé par votre agence",lastIn:"Dernier message reçu d’ESSAFARIA",outside:"Conversation ouverte hors du filtre actuel",actions:"Actions requises",noAction:"Aucune action signalée",searchCase:"Rechercher un dossier",empty:"Sélectionnez un dossier pour commencer."},
 en:{replace:"Replace the draft?",keep:"Keep",confirm:"Replace",clear:"Clear draft",clearQuestion:"Clear the text?",shortcut:"Ctrl + Enter to send",newMessages:"New messages",lastOut:"Last message from your agency",lastIn:"Last message from ESSAFARIA",outside:"Open conversation is outside the current filter",actions:"Required actions",noAction:"No action flagged",searchCase:"Find a case",empty:"Select a case to begin."},
 ar:{replace:"استبدال المسودة؟",keep:"احتفاظ",confirm:"استبدال",clear:"مسح المسودة",clearQuestion:"مسح النص المكتوب؟",shortcut:"Ctrl + Enter للإرسال",newMessages:"رسائل جديدة",lastOut:"آخر رسالة من وكالتكم",lastIn:"آخر رسالة من السفارية",outside:"المحادثة المفتوحة خارج عامل التصفية الحالي",actions:"الإجراءات المطلوبة",noAction:"لا توجد إجراءات محددة",searchCase:"البحث عن طلب",empty:"اختر طلبًا للبدء."}
} as const;
function CommIcon({name}:{name:"refresh"|"zap"|"trash"|"lock"|"folder"|"message"}){
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name==="refresh"?<><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></>:name==="zap"?<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>:name==="trash"?<><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></>:name==="lock"?<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>:name==="folder"?<path d="M3 6h7l2 2h9v12H3z"/>:<path d="M21 11a9 9 0 0 1-9 9H4l2-4a9 9 0 1 1 15-5Z"/>}</svg>;
}
// Drafts stay in the current browser tab's memory, scoped by user and case.
const drafts=new Map<string,{body:string;at:number;reference:string}>();
const outgoing=new Map<string,number>();
const ttl=10*60*1000;
function ComposerFields({locale,scope,reference,posted,latest,requested=false,terminal=false}:{locale:Locale;scope:string;reference:string;posted:boolean;latest:string;requested?:boolean;terminal?:boolean}){
 const t=translations[locale], labels=signature[locale], [replacement,setReplacement]=useState<string|null>(null), template=useRef<string|null>(null), items=requested?[t.items[1],t.items[0],t.items[2],t.items[3],t.items[4]]:terminal?[t.items[3],t.items[4],t.items[0]]:t.items,{pending}=useFormStatus(),[body,setBody]=useState(""),input=useRef<HTMLTextAreaElement>(null),[open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),keep=useRef<HTMLButtonElement>(null),lastPosted=useRef("");
 useEffect(()=>{for(const [k,v] of drafts)if(Date.now()-v.at>ttl){drafts.delete(k);outgoing.delete(k)}setBody(drafts.get(scope)?.body??"")},[scope]);
 useEffect(()=>{if(!posted||!latest||lastPosted.current===latest||!outgoing.has(scope)||outgoing.get(scope)!==drafts.get(scope)?.at)return;outgoing.delete(scope);lastPosted.current=latest;drafts.delete(scope);window.dispatchEvent(new Event("comm-drafts"));setBody("");const url=new URL(window.location.href);url.searchParams.delete("ok");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash)},[scope,posted,latest]);
 useEffect(()=>{
   if(!open)return;
   const outside=(e:PointerEvent|FocusEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};
   const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();setOpen(false);trigger.current?.focus()}};
   document.addEventListener("pointerdown",outside);
   document.addEventListener("focusin",outside);
   document.addEventListener("keydown",escape);
   return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("focusin",outside);document.removeEventListener("keydown",escape)};
 },[open]);
 useLayoutEffect(()=>{
   if(open) root.current?.querySelector<HTMLButtonElement>(".comm-template-menu button")?.focus({preventScroll:true});
   if(replacement!==null) keep.current?.focus({preventScroll:true});
 },[open,replacement]);
 useEffect(()=>{const el=input.current;if(el){el.style.height="auto";el.style.height=Math.min(el.scrollHeight,108)+"px"}},[body]);
 function change(v:string){setReplacement(null);setBody(v);if(!v.trim()){drafts.delete(scope);outgoing.delete(scope);}else{if(drafts.size>=20&&!drafts.has(scope)){const first=drafts.keys().next().value;if(first){drafts.delete(first);outgoing.delete(first)}}drafts.set(scope,{body:v,at:Date.now(),reference})}window.dispatchEvent(new Event("comm-drafts"))}
 function choose(message:string){setOpen(false);if(body.trim()&&body!==template.current){setReplacement(message);return}template.current=message;change(message);input.current?.focus()}
 return <><div className="comm-compose-footer"><small><CommIcon name="lock"/> {t.privacy}</small>{body.trim()&&!pending?<small>{t.draft}</small>:null}</div>
 {replacement!==null?<div className="comm-replace-confirm" onKeyDown={event=>{if(event.key==="Escape"){setReplacement(null);input.current?.focus()}}} role="group" aria-label={replacement?labels.replace:labels.clearQuestion}><span>{replacement?labels.replace:labels.clearQuestion}</span><button ref={keep} type="button" onClick={()=>{setReplacement(null);input.current?.focus()}}>{labels.keep}</button><button type="button" onClick={()=>{template.current=replacement;change(replacement);input.current?.focus()}}>{replacement?labels.confirm:labels.clear}</button></div>:null}
 <div className="comm-compose-input comm-signature-compose"><textarea ref={input} name="body" dir="auto" value={body} onChange={e=>change(e.target.value)} aria-label={t.write} placeholder={t.write} rows={1} minLength={2} maxLength={4000} required readOnly={pending} onKeyDown={e=>{if(!e.nativeEvent.isComposing&&!e.repeat&&(e.ctrlKey||e.metaKey)&&e.key==="Enter"&&replacement===null&&!pending&&body.trim().length>=2){e.preventDefault();e.currentTarget.form?.requestSubmit()}}}/><div className="comm-compose-tools"><div ref={root} className="comm-template-anchor"><button type="button" ref={trigger} className="comm-text-action" aria-expanded={open} disabled={pending} onClick={()=>setOpen(v=>!v)}><CommIcon name="message"/> {labelsByLocale[locale].templates}</button>{open?<div role="group" aria-label={t.templates} className="comm-template-menu" onKeyDown={event=>{
  const buttons=Array.from(event.currentTarget.querySelectorAll("button"));
  const index=buttons.findIndex(button=>button===document.activeElement);
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){
    event.preventDefault();buttons[(index+(event.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length]?.focus();
  }
 }}>{items.map(([label,message])=><button key={label} type="button" disabled={pending} onClick={()=>choose(message)}>{label}</button>)}</div>:null}</div><kbd className="p36-send-shortcut" dir="ltr">{locale==="fr"?"Ctrl + Entrée":"Ctrl + Enter"}</kbd><div className="comm-send-actions">{body.trim()?<button type="button" className="comm-icon-button" aria-label={labels.clear} title={labels.clear} disabled={pending} onClick={()=>{setOpen(false);setReplacement("")}}><CommIcon name="trash"/></button>:null}<button className="comm-send" type="submit" disabled={pending||replacement!==null||body.trim().length<2}>{pending?t.sending:t.send}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className="directional"><path d="m3 3 18 9-18 9 4-9-4-9Zm4 9h14"/></svg></button></div></div></div><div className="comm-compose-footer"><small className="comm-shortcut">{labels.shortcut}</small>{body.length>3600?<small>{body.length}/4000</small>:null}</div></>;

}
export function ConversationComposer({locale,applicationId,userId,reference="",back,posted,latest,requested=false,terminal=false}:{locale:Locale;applicationId:string;userId:string;reference?:string;back:string;posted:boolean;latest:string;requested?:boolean;terminal?:boolean}){
 return <form className="comm-composer" action={postMessageAction} onSubmit={event=>{
  const scope=userId+":"+applicationId;
  const draft=drafts.get(scope);
  if(draft&&new FormData(event.currentTarget).get("body")===draft.body){
    if(outgoing.size>=20)outgoing.clear();
    outgoing.set(scope,draft.at);
  }
 }}><input type="hidden" name="applicationId" value={applicationId}/><input type="hidden" name="back" value={back}/><ComposerFields reference={reference} key={userId+":"+applicationId} scope={userId+":"+applicationId} locale={locale} posted={posted} latest={latest} requested={requested} terminal={terminal}/></form>;
}

export type CommMessage={id:string;applicationId:string;body:string;author:string;side:"staff"|"agency";day:string;dayKey:string;time:string;iso:string};
export type CommCase={id:string;name:string;country:string;reference:string;visa:string;status:string;requested:boolean;requests:{id:string;name:string;replacement:boolean}[];terminal:boolean;unread:boolean;needsReply:boolean;documentCount:number};
type PaneProps={preview?:boolean;selected:CommCase|null;messages:CommMessage[];locale:Locale;userId:string;q:string;older:boolean;olderHref:string|null;latestHref:string;back:string;posted:boolean;canPost:boolean;outsideFilter?:boolean;nextHref?:string};
const paneCopy={
 fr:{choose:"Sélectionnez une conversation",empty:"Aucun message sur ce dossier.",context:"Dossier associé",open:"Voir le dossier",docs:"Documents",status:"Statut du dossier",visa:"Type de visa",action:"Documents complémentaires demandés",reply:"Réponse attendue de votre agence",older:"Messages précédents",back:"Conversations",close:"Fermer",search:"Correspondances dans cette page",next:"Correspondance suivante",newThread:"Commencez un échange depuis Nouveau message.",none:"Aucune correspondance dans les messages affichés",privacy:"Conversation privée"},
 en:{choose:"Select a conversation",empty:"No messages on this case.",context:"Linked case",open:"View case",docs:"Documents",status:"Case status",visa:"Visa type",action:"Additional documents requested",reply:"Reply expected from your agency",older:"Older messages",back:"Conversations",close:"Close",search:"Matches on this page",next:"Next match",newThread:"Start a conversation using New message.",none:"No match in displayed messages",privacy:"Private conversation"},
 ar:{choose:"اختر محادثة",empty:"لا توجد رسائل لهذا الطلب.",context:"الطلب المرتبط",open:"عرض الطلب",docs:"الوثائق",status:"حالة الطلب",visa:"نوع التأشيرة",action:"وثائق إضافية مطلوبة",reply:"الرد مطلوب من وكالتكم",older:"الرسائل السابقة",back:"المحادثات",close:"إغلاق",search:"النتائج في هذه الصفحة",next:"النتيجة التالية",newThread:"ابدأوا محادثة عبر رسالة جديدة.",none:"لا توجد نتائج في الرسائل المعروضة",privacy:"محادثة خاصة"}
} as const;
// A single stable client boundary renders plain data, never server-rendered thread children.
export function activeMessages(id:string,messages:CommMessage[]):CommMessage[]{
 const seen=new Set<string>();return messages.filter(m=>{if(m.applicationId!==id||seen.has(m.id))return false;seen.add(m.id);return true});
}
export function Highlight({value,q}:{value:string;q:string}){
 const term=q.trim();if(!term)return <>{value}</>;
 const lower=value.toLowerCase(),needle=term.toLowerCase();const nodes:ReactNode[]=[];let at=0,found=lower.indexOf(needle);while(found>=0){nodes.push(value.slice(at,found),<mark key={found}>{value.slice(found,found+term.length)}</mark>);at=found+term.length;found=lower.indexOf(needle,at)}nodes.push(value.slice(at));return <>{nodes}</>;
}
export function DraftIndicator({scope,locale,body,q}:{scope:string;locale:Locale;body:string;q:string}){
 const [draft,setDraft]=useState("");
 useEffect(()=>{let timer:ReturnType<typeof setTimeout>|undefined; const read=()=>{clearTimeout(timer);const d=drafts.get(scope);setDraft(d&&Date.now()-d.at<=ttl?d.body.trim():"");if(d&&Date.now()-d.at<=ttl)timer=setTimeout(read,d.at+ttl-Date.now()+1)};read();window.addEventListener("comm-drafts",read); return()=>{window.removeEventListener("comm-drafts",read);clearTimeout(timer)}},[scope]);
 return <span className="comm-preview" dir="auto">{draft?<><span className="comm-draft-indicator">{translations[locale].draft} : </span>{draft}</>:<Highlight value={body} q={q}/>}</span>;
}
export function WorkspaceFit(){
 useLayoutEffect(()=>{const el=document.querySelector<HTMLElement>(".essafaria-communication .comm-workspace");if(!el)return;const fit=()=>{const top=el.getBoundingClientRect().top;const vv=window.visualViewport;const main=el.closest("main");const pad=main?parseFloat(getComputedStyle(main).paddingBottom)||0:0;const bottom=Math.min(window.innerHeight,(vv?.height??window.innerHeight)+(vv?.offsetTop??0));const available=bottom-top-pad-8;el.style.setProperty("--comm-height",Math.max(240,Math.floor(available))+"px")};fit();window.addEventListener("resize",fit);window.visualViewport?.addEventListener("resize",fit);window.visualViewport?.addEventListener("scroll",fit);const observer=new ResizeObserver(fit);const section=el.parentElement;if(section)for(const child of Array.from(section.children))if(child!==el&&child instanceof HTMLElement&&child.tagName!=="STYLE")observer.observe(child);return()=>{window.removeEventListener("resize",fit);window.visualViewport?.removeEventListener("resize",fit);window.visualViewport?.removeEventListener("scroll",fit);observer.disconnect()}},[]);return null;
}
export function ConversationPane({preview=false,selected,messages,locale,userId,q,older,olderHref,latestHref,back,posted,canPost,outsideFilter=false,nextHref}:PaneProps){
 const lc=labelsByLocale[locale],t=paneCopy[locale],u=translations[locale],labels=signature[locale],router=useRouter(),id=selected?.id??"";
 const safe=activeMessages(id,messages),latest=safe.at(-1)?.id??"",root=useRef<HTMLDivElement>(null),near=useRef(true),prev=useRef(""),[atEnd,setAtEnd]=useState(true),[newBelow,setNewBelow]=useState(false),lastSeen=useRef(""),[pending,startTransition]=useTransition(),dialog=useRef<HTMLDialogElement>(null),contextTrigger=useRef<HTMLButtonElement>(null),matchIndex=useRef(-1),[matchPosition,setMatchPosition]=useState(0);
 const matches=q.trim()?safe.filter(m=>m.body.toLowerCase().includes(q.trim().toLowerCase())):[];
 const bottom=()=>{if(root.current)root.current.scrollTop=root.current.scrollHeight;near.current=true;setAtEnd(true);setNewBelow(false)};
 useLayoutEffect(()=>{if(!id)return;const changed=prev.current!==id+":"+older;prev.current=id+":"+older;if(changed){dialog.current?.close();matchIndex.current=-1;near.current=true;setNewBelow(false)}if(older){if(root.current)root.current.scrollTop=0}else if(changed||near.current)bottom();else if(lastSeen.current&&lastSeen.current!==latest)setNewBelow(true);lastSeen.current=latest},[id,latest,older]);
 useEffect(()=>{matchIndex.current=-1;setMatchPosition(0)},[q,id,older]);
 useEffect(()=>{if(!id||older)return;let last=Date.now();const refresh=()=>{if(document.visibilityState==="visible"&&Date.now()-last>=30000){last=Date.now();router.refresh()}};window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);return()=>{window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh)}},[router,id,older]);
 function jump(direction=1){if(!matches.length)return;matchIndex.current=(matchIndex.current<0?(direction>0?0:matches.length-1):(matchIndex.current+direction+matches.length)%matches.length);setMatchPosition(matchIndex.current+1);const messageId=matches[matchIndex.current]?.id;const element=Array.from(root.current?.querySelectorAll<HTMLElement>("[data-message-id]")??[]).find(e=>e.dataset.messageId===messageId);element?.scrollIntoView({block:"nearest"});element?.focus({preventScroll:true})}
 if(!selected)return <div className="comm-empty"><CommIcon name="message"/><h2>{t.choose}</h2><p>{lc.list}</p></div>;
 const base="/portal/applications/"+id;
 const requests=selected.requests.map(req=><Link key={req.id} className="comm-request-link" href={base+"?tab=documents#request-"+req.id} prefetch={false} onClick={()=>dialog.current?.close()}>
    <span>{locale==="fr"?<><bdi>{req.name}</bdi> {req.replacement?"à remplacer":"à ajouter"}</>:<>{req.replacement?lc.replace:lc.provide} <bdi>{req.name}</bdi></>}</span>
    <svg className="directional" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>
 </Link>);
 return <div className="comm-active-pane" data-active-thread={id}>
 <header className="comm-header"><Link href={back} scroll={false} className="comm-back" aria-label={lc.back}><svg className="directional" width="20" height="20" viewBox="0 0 24 24" strokeWidth="1.75" stroke="currentColor" fill="none" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg></Link><div className="comm-identity"><h2><Link href={base}><bdi>{selected.name}</bdi></Link></h2><p><bdi>{selected.country}</bdi> · <bdi dir="ltr">{selected.reference}</bdi> · {selected.status}</p>
 </div><div className="comm-context-actions">
 {requests.length>0&&<Link className="comm-request-link" href={base+"?tab=documents"+(requests.length===1?"#request-"+selected.requests[0]?.id:"")}>
   <CommIcon name="folder"/>{{fr:"Compléter",en:"Complete",ar:"استكمال"}[locale]}
 </Link>}
 {nextHref&&<Link className="p36-command" href={nextHref} scroll={false} prefetch={false}>{{fr:"Suivant",en:"Next",ar:"التالي"}[locale]} <span aria-hidden="true">{locale==="ar"?"←":"→"}</span></Link>}
 <button ref={contextTrigger} className="comm-text-action" type="button" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}><CommIcon name="folder"/> {lc.details}</button><button type="button" className="comm-refresh" title={u.refresh} aria-label={u.refresh} disabled={pending} onClick={()=>startTransition(()=>router.refresh())}><CommIcon name="refresh"/></button></div></header>
 <div className="comm-stream-shell"><div ref={root} className="comm-stream" tabIndex={0} data-thread-id={id} onScroll={()=>{const el=root.current;if(el){near.current=el.scrollHeight-el.scrollTop-el.clientHeight<100;setAtEnd(near.current);if(near.current)setNewBelow(false)}}}>
 {outsideFilter?<div className="comm-filter-notice" role="status">{labels.outside}</div>:null}<div className="comm-history-nav">{olderHref?<Link href={olderHref} scroll={false}>{t.older} ↑</Link>:null}{older?<Link href={latestHref} scroll={false}>{u.bottom} ↓</Link>:null}</div>
 {q.trim()?<div className="comm-match-bar">{matches.length?<><span role="status">{t.search}: <bdi>{matchPosition||"–"} / {matches.length}</bdi></span><button type="button" onClick={()=>jump(-1)} aria-label={({fr:"Correspondance précédente",en:"Previous match",ar:"النتيجة السابقة"}[locale])}>↑</button><button type="button" onClick={()=>jump(1)} aria-label={t.next}>↓</button></>:<span>{t.none}</span>}</div>:null}
 <div className="comm-message-stack" role="log" aria-label={selected.name}>{safe.length?safe.map((m,i)=>{const previous=safe[i-1],next=safe[i+1];const newDay=!previous||previous.dayKey!==m.dayKey;const first=newDay||previous?.author!==m.author||previous?.side!==m.side;const last=!next||next.dayKey!==m.dayKey||next.author!==m.author||next.side!==m.side||next.time!==m.time;return <div key={m.id} className="comm-message-group" data-message-id={m.id} tabIndex={-1}><article className="comm-message" data-side={m.side} data-continued={!first}><div className="comm-bubble" dir="auto"><Highlight value={m.body} q={q}/></div>{last?<time dateTime={m.iso}><bdi>{m.author}</bdi> · {m.day} · <bdi>{m.time}</bdi></time>:null}</article></div>}):<p className="comm-no-messages">{t.empty}</p>}</div></div>
 {!preview&&selected.unread&&!older&&atEnd&&safe.length?<CaseMessagesRead key={id+":"+latest} id={id}/>:null}
 {!atEnd&&!older?<div className="comm-stream-actions"><button type="button" onClick={bottom}>{newBelow?labels.newMessages:u.bottom} ↓</button></div>:null}</div>
 {canPost?<ConversationComposer reference={selected.reference} key={id} locale={locale} applicationId={id} userId={userId} back={latestHref} posted={posted} latest={latest} requested={selected.requested} terminal={selected.terminal}/>:null}
 <dialog ref={dialog} className="comm-context-dialog" aria-label={t.context} onClose={()=>{if(contextTrigger.current?.isConnected)contextTrigger.current.focus({preventScroll:true})}} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}><div className="comm-context-panel"><header><h2>{t.context}</h2><button type="button" aria-label={t.close} onClick={()=>dialog.current?.close()}>×</button></header><div className="comm-context-identity"><h3><bdi>{selected.name}</bdi></h3><p><bdi>{selected.country}</bdi> · <bdi dir="ltr">{selected.reference}</bdi></p><span className="comm-context-status">{selected.status}</span></div><dl><div><dt>{t.visa}</dt><dd>{selected.visa}</dd></div><div><dt>{t.docs}</dt><dd>{selected.documentCount}</dd></div></dl><section className="comm-context-attention"><h3>{labels.actions}</h3>{requests}{selected.needsReply?<p className="comm-context-alert">{lc.received}</p>:null}{!selected.requested&&!selected.needsReply?<p>{labels.noAction}</p>:null}{safe.length&&!older&&!selected.needsReply?<small>{labels.lastOut}</small>:null}</section><Link className={selected.requested?"btn-secondary":"btn-primary"} href={base+"?tab=overview"} onClick={()=>dialog.current?.close()}>{t.open}</Link><Link className={selected.requested?"btn-primary":"btn-secondary"} href={base+"?tab=documents"} onClick={()=>dialog.current?.close()}>{t.docs}</Link></div></dialog>
 </div>;
}

function ownDrafts(userId:string,now:number){
 const prefix=userId+":";
 return [...drafts.entries()].filter(([key,d])=>key.startsWith(prefix)&&now-d.at<ttl)
  .map(([key,d])=>({id:key.slice(prefix.length),...d})).sort((a,b)=>b.at-a.at);
}
export function MessageDrafts({locale,userId}:{locale:Locale;userId:string}){
 const [list,setList]=useState<ReturnType<typeof ownDrafts>>([]);
 const panel=useRef<HTMLDialogElement>(null);
 const title={fr:"Brouillons",en:"Drafts",ar:"المسودات"}[locale];
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  function read(){
   clearTimeout(timer);
   const now=Date.now(), visible=ownDrafts(userId,now);
   setList(visible);
   const oldest=visible.at(-1);
   if(oldest)timer=setTimeout(read,oldest.at+ttl-now+1);
  }
  read();window.addEventListener("comm-drafts",read);
  return()=>{clearTimeout(timer);window.removeEventListener("comm-drafts",read)};
 },[userId]);
 return <div className="p36-drafts">
   <button type="button" className="p36-command" aria-haspopup="dialog" onClick={()=>panel.current?.showModal()}>{title}{list.length?<bdi> · {list.length}</bdi>:null}</button>
   <dialog ref={panel} className="comm-context-dialog" aria-label={title} onClick={e=>{if(e.target===e.currentTarget)panel.current?.close()}}>
     <div className="comm-context-panel">
       <header><h2>{title}</h2><button type="button" aria-label={paneCopy[locale].close} onClick={()=>panel.current?.close()}>×</button></header>
       <p>{{fr:"Brouillons conservés 10 minutes dans cet onglet, jusqu’à son actualisation.",en:"Drafts stay in this tab for 10 minutes or until you reload.",ar:"تُحفظ المسودات هنا لمدة عشر دقائق أو حتى إعادة تحميل الصفحة."}[locale]}</p>
       {!list.length&&<p>{{fr:"Aucun brouillon dans cet onglet.",en:"No drafts in this tab.",ar:"لا توجد مسودات في علامة التبويب هذه."}[locale]}</p>}
       <ul>{list.map(d=><li key={d.id}><Link href={"/portal/communications?thread="+encodeURIComponent(d.id)} prefetch={false} scroll={false} onClick={()=>panel.current?.close()}>
         <strong><bdi>{d.reference||translations[locale].draft}</bdi></strong><span dir="auto">{d.body}</span>
       </Link></li>)}</ul>
     </div>
   </dialog>
 </div>;
}
