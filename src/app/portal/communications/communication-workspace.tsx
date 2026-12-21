"use client";
import {useEffect,useLayoutEffect,useRef,useState,useTransition,type ReactNode} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useFormStatus} from "react-dom";
import {postMessageAction} from "@/app/actions/communications";
import {CaseMessagesRead} from "../applications/case-messages-read";

type Locale="fr"|"en"|"ar";
const translations={
 fr:{search:"Voyageur, référence ou message…",send:"Envoyer",sending:"Envoi…",write:"Écrire à ESSAFARIA…",privacy:"Visible uniquement par votre agence et ESSAFARIA.",templates:"Réponses rapides",refresh:"Actualiser",bottom:"Derniers messages",draft:"Brouillon",items:[["Suivi du dossier","Bonjour, pourriez-vous nous communiquer l’état d’avancement de ce dossier ? Merci."],["Documents requis","Bonjour, pourriez-vous nous préciser les documents complémentaires nécessaires ? Merci."],["Délai","Bonjour, pourriez-vous nous indiquer le délai estimé de traitement ? Merci."],["Confirmation","Bonjour, nous confirmons la réception de votre message. Merci."],["Précisions","Bonjour, pourriez-vous nous apporter quelques précisions à ce sujet ? Merci."]]},
 en:{search:"Traveller, reference or message…",send:"Send",sending:"Sending…",write:"Write to ESSAFARIA…",privacy:"Visible only to your agency and ESSAFARIA.",templates:"Quick replies",refresh:"Refresh",bottom:"Latest messages",draft:"Draft",items:[["Case update","Hello, could you provide an update on this case? Thank you."],["Documents","Hello, could you clarify which additional documents are required? Thank you."],["Processing time","Hello, could you provide an estimated processing time? Thank you."],["Confirmation","Hello, we confirm receipt of your message. Thank you."],["Clarification","Hello, could you clarify this matter? Thank you."]]},
 ar:{search:"المسافر أو المرجع أو الرسالة…",send:"إرسال",sending:"جارٍ الإرسال…",write:"اكتبوا إلى السفارية…",privacy:"مرئية لوكالتكم وفريق السفارية فقط.",templates:"ردود سريعة",refresh:"تحديث",bottom:"أحدث الرسائل",draft:"مسودة",items:[["متابعة الطلب","مرحبًا، هل يمكنكم إبلاغنا بمستجدات الطلب؟ شكرًا."],["الوثائق المطلوبة","مرحبًا، ما الوثائق الإضافية المطلوبة؟ شكرًا."],["مدة المعالجة","مرحبًا، هل يمكنكم تحديد مدة المعالجة المتوقعة؟ شكرًا."],["تأكيد","مرحبًا، نؤكد استلام رسالتكم. شكرًا."],["استفسار","مرحبًا، هل يمكنكم توضيح هذا الأمر؟ شكرًا."]]}
} as const;
export function InboxSearch({locale,q,filter}:{locale:Locale;q:string;filter:string}){
 const router=useRouter(),[value,setValue]=useState(q),[pending,startTransition]=useTransition(),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{if(timer.current)clearTimeout(timer.current);setValue(q)},[q,filter]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[]);
 function search(v:string){if(timer.current)clearTimeout(timer.current);const p=new URLSearchParams(window.location.search);p.delete("page");p.delete("messagesBefore");p.delete("ok");p.delete("error");if(v.trim())p.set("q",v.trim());else p.delete("q");if(filter==="all")p.delete("filter");else p.set("filter",filter);startTransition(()=>router.replace("/portal/communications"+(p.size?"?"+p.toString():""),{scroll:false}))}
 return <form className="comm-search" role="search" aria-busy={pending} onSubmit={e=>{e.preventDefault();search(value)}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" spellCheck={false} autoComplete="off" value={value} aria-label={translations[locale].search} placeholder={translations[locale].search} maxLength={160} dir="auto"
   onKeyDown={e=>{
     if(e.key!=="Escape"||e.nativeEvent.isComposing||!value)return;
     e.preventDefault();
     e.stopPropagation();
     setValue("");
     search("");
   }}
   onCompositionStart={()=>{if(timer.current)clearTimeout(timer.current)}}
   onCompositionEnd={e=>{
     const v=e.currentTarget.value;
     setValue(v);
     if(timer.current)clearTimeout(timer.current);
     timer.current=setTimeout(()=>search(v),450);
   }}
   onChange={e=>{
     const v=e.currentTarget.value;
     setValue(v);
     if(timer.current)clearTimeout(timer.current);
     if(!(e.nativeEvent as InputEvent).isComposing)timer.current=setTimeout(()=>search(v),450);
   }}/></form>;
}
const signature={
 fr:{replace:"Remplacer le brouillon ?",keep:"Conserver",confirm:"Remplacer",clear:"Effacer le brouillon",clearQuestion:"Effacer le texte rédigé ?",shortcut:"Ctrl + Entrée pour envoyer",newMessages:"Nouveaux messages",lastOut:"Dernier message envoyé par votre agence",lastIn:"Dernier message reçu d’ESSAFARIA",outside:"Conversation ouverte hors du filtre actuel",actions:"Actions requises",noAction:"Aucune action signalée",searchCase:"Rechercher un dossier",empty:"Sélectionnez un dossier pour commencer."},
 en:{replace:"Replace the draft?",keep:"Keep",confirm:"Replace",clear:"Clear draft",clearQuestion:"Clear the text?",shortcut:"Ctrl + Enter to send",newMessages:"New messages",lastOut:"Last message from your agency",lastIn:"Last message from ESSAFARIA",outside:"Open conversation is outside the current filter",actions:"Required actions",noAction:"No action flagged",searchCase:"Find a case",empty:"Select a case to begin."},
 ar:{replace:"استبدال المسودة؟",keep:"احتفاظ",confirm:"استبدال",clear:"مسح المسودة",clearQuestion:"مسح النص المكتوب؟",shortcut:"Ctrl + Enter للإرسال",newMessages:"رسائل جديدة",lastOut:"آخر رسالة من وكالتكم",lastIn:"آخر رسالة من السفارية",outside:"المحادثة المفتوحة خارج عامل التصفية الحالي",actions:"الإجراءات المطلوبة",noAction:"لا توجد إجراءات محددة",searchCase:"البحث عن طلب",empty:"اختر طلبًا للبدء."}
} as const;
function CommIcon({name}:{name:"refresh"|"zap"|"trash"|"lock"|"folder"|"message"}){
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name==="refresh"?<><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></>:name==="zap"?<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>:name==="trash"?<><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></>:name==="lock"?<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>:name==="folder"?<path d="M3 6h7l2 2h9v12H3z"/>:<path d="M21 11a9 9 0 0 1-9 9H4l2-4a9 9 0 1 1 15-5Z"/>}</svg>;
}
export function CasePickerSearch({locale,q,kind}:{locale:Locale;q:string;kind:"all"|"existing"|"new"}){
 const router=useRouter(),[value,setValue]=useState(q),[pending,startTransition]=useTransition(),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{if(timer.current)clearTimeout(timer.current);setValue(q)},[q,kind]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[]);
 function apply(v:string){if(timer.current)clearTimeout(timer.current);const p=new URLSearchParams({compose:"1"});if(kind!=="all")p.set("kind",kind);if(v.trim())p.set("caseQ",v.trim());startTransition(()=>router.replace("/portal/communications?"+p.toString(),{scroll:false}))}
 return <form className="comm-search comm-picker-search" role="search" aria-busy={pending} onSubmit={e=>{e.preventDefault();apply(value)}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input autoComplete="off" spellCheck={false} type="search" maxLength={160} aria-label={signature[locale].searchCase} placeholder={signature[locale].searchCase} value={value} dir="auto"
   onKeyDown={e=>{
     if(e.key!=="Escape"||e.nativeEvent.isComposing||!value)return;
     e.preventDefault();
     e.stopPropagation();
     setValue("");
     apply("");
   }}
   onCompositionStart={()=>{if(timer.current)clearTimeout(timer.current)}}
   onCompositionEnd={e=>{
     const v=e.currentTarget.value;
     setValue(v);
     if(timer.current)clearTimeout(timer.current);
     timer.current=setTimeout(()=>apply(v),450);
   }}
   onChange={e=>{
     const v=e.currentTarget.value;
     setValue(v);
     if(timer.current)clearTimeout(timer.current);
     if(!(e.nativeEvent as InputEvent).isComposing)timer.current=setTimeout(()=>apply(v),450);
   }}/></form>
}
// Drafts stay in the current browser tab's memory, scoped by user and case.
const drafts=new Map<string,{body:string;at:number}>();
const ttl=10*60*1000;
function ComposerFields({locale,scope,posted,latest,requested=false,terminal=false}:{locale:Locale;scope:string;posted:boolean;latest:string;requested?:boolean;terminal?:boolean}){
 const t=translations[locale], labels=signature[locale], [replacement,setReplacement]=useState<string|null>(null), template=useRef<string|null>(null), items=requested?[t.items[1],t.items[0],t.items[2],t.items[3],t.items[4]]:terminal?[t.items[3],t.items[4],t.items[0]]:t.items,{pending}=useFormStatus(),[body,setBody]=useState(""),input=useRef<HTMLTextAreaElement>(null),[open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),leave=useRef<ReturnType<typeof setTimeout>|null>(null),lastPosted=useRef("");
 useEffect(()=>{for(const [k,v] of drafts)if(Date.now()-v.at>ttl)drafts.delete(k);setBody(drafts.get(scope)?.body??"")},[scope]);
 useEffect(()=>{if(!posted||!latest||lastPosted.current===latest)return;lastPosted.current=latest;drafts.delete(scope);window.dispatchEvent(new Event("comm-drafts"));setBody("");const url=new URL(window.location.href);url.searchParams.delete("ok");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash)},[scope,posted,latest]);
 useEffect(()=>{const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(false)};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);if(leave.current)clearTimeout(leave.current)}},[]);
 useEffect(()=>{const el=input.current;if(el){el.style.height="auto";el.style.height=Math.min(el.scrollHeight,108)+"px"}},[body]);
 function change(v:string){setReplacement(null);setBody(v);if(!v.trim())drafts.delete(scope);else{if(drafts.size>=20&&!drafts.has(scope)){const first=drafts.keys().next().value;if(first)drafts.delete(first)}drafts.set(scope,{body:v,at:Date.now()})}window.dispatchEvent(new Event("comm-drafts"))}
 function choose(message:string){setOpen(false);if(body.trim()&&body!==template.current){setReplacement(message);return}template.current=message;change(message);input.current?.focus()}
 return <><div className="comm-compose-footer"><small><CommIcon name="lock"/> {t.privacy}</small>{body.trim()&&!pending?<small>{t.draft}</small>:null}</div>
 {replacement!==null?<div className="comm-replace-confirm" role="group" aria-label={replacement?labels.replace:labels.clearQuestion}><span>{replacement?labels.replace:labels.clearQuestion}</span><button type="button" onClick={()=>{setReplacement(null);input.current?.focus()}}>{labels.keep}</button><button type="button" onClick={()=>{template.current=replacement;change(replacement);input.current?.focus()}}>{replacement?labels.confirm:labels.clear}</button></div>:null}
 <div className="comm-compose-input comm-signature-compose"><textarea ref={input} name="body" dir="auto" value={body} onChange={e=>change(e.target.value)} aria-label={t.write} placeholder={t.write} rows={2} minLength={2} maxLength={4000} required readOnly={pending} onKeyDown={e=>{if(!e.nativeEvent.isComposing&&!e.repeat&&(e.ctrlKey||e.metaKey)&&e.key==="Enter"&&!pending&&body.trim().length>=2){e.preventDefault();e.currentTarget.form?.requestSubmit()}}}/><div className="comm-compose-tools"><div ref={root} className="comm-template-anchor" onPointerEnter={()=>{if(leave.current)clearTimeout(leave.current)}} onPointerLeave={e=>{if(e.pointerType==="mouse")leave.current=setTimeout(()=>setOpen(false),180)}}><button type="button" className="comm-text-action" aria-expanded={open} disabled={pending} onClick={()=>setOpen(v=>!v)}><CommIcon name="zap"/> {t.templates} <span aria-hidden="true">⌄</span></button>{open?<div className="comm-template-menu">{items.map(([label,message])=><button key={label} type="button" disabled={pending} onClick={()=>choose(message)}>{label}</button>)}</div>:null}</div><div className="comm-send-actions">{body.trim()?<button type="button" className="comm-icon-button" aria-label={labels.clear} title={labels.clear} disabled={pending} onClick={()=>{setOpen(false);setReplacement("")}}><CommIcon name="trash"/></button>:null}<button className="comm-send" type="submit" disabled={pending||body.trim().length<2}>{pending?t.sending:t.send}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className="directional"><path d="m3 3 18 9-18 9 4-9-4-9Zm4 9h14"/></svg></button></div></div></div><div className="comm-compose-footer"><small className="comm-shortcut">{labels.shortcut}</small>{body.length>3600?<small>{body.length}/4000</small>:null}</div></>;

}
export function ConversationComposer({locale,applicationId,userId,back,posted,latest,requested=false,terminal=false}:{locale:Locale;applicationId:string;userId:string;back:string;posted:boolean;latest:string;requested?:boolean;terminal?:boolean}){
 return <form className="comm-composer" action={postMessageAction}><input type="hidden" name="applicationId" value={applicationId}/><input type="hidden" name="back" value={back}/><ComposerFields key={userId+":"+applicationId} scope={userId+":"+applicationId} locale={locale} posted={posted} latest={latest} requested={requested} terminal={terminal}/></form>;
}

export type CommMessage={id:string;applicationId:string;body:string;author:string;side:"staff"|"agency";day:string;dayKey:string;time:string;iso:string};
export type CommCase={id:string;name:string;country:string;reference:string;visa:string;status:string;requested:boolean;terminal:boolean;unread:boolean;needsReply:boolean;documentCount:number};
type PaneProps={selected:CommCase|null;messages:CommMessage[];locale:Locale;userId:string;q:string;older:boolean;olderHref:string|null;latestHref:string;back:string;posted:boolean;canPost:boolean;outsideFilter?:boolean};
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
 useEffect(()=>{const read=()=>{const d=drafts.get(scope);setDraft(d&&Date.now()-d.at<=ttl?d.body.trim():"")};read();window.addEventListener("comm-drafts",read);const interval=setInterval(read,15000);return()=>{window.removeEventListener("comm-drafts",read);clearInterval(interval)}},[scope]);
 return <span className="comm-preview" dir="auto">{draft?<><span className="comm-draft-indicator">{translations[locale].draft} : </span>{draft}</>:<Highlight value={body} q={q}/>}</span>;
}
export function WorkspaceFit(){
 useLayoutEffect(()=>{const el=document.querySelector<HTMLElement>(".essafaria-communication .comm-workspace");if(!el)return;const fit=()=>{const top=el.getBoundingClientRect().top;const vv=window.visualViewport;const main=el.closest("main");const pad=main?parseFloat(getComputedStyle(main).paddingBottom)||0:0;const bottom=Math.min(window.innerHeight,(vv?.height??window.innerHeight)+(vv?.offsetTop??0));const available=bottom-top-pad-8;el.style.setProperty("--comm-height",Math.max(240,Math.floor(available))+"px")};fit();window.addEventListener("resize",fit);window.visualViewport?.addEventListener("resize",fit);window.visualViewport?.addEventListener("scroll",fit);const observer=new ResizeObserver(fit);const section=el.parentElement;if(section)for(const child of Array.from(section.children))if(child!==el&&child instanceof HTMLElement&&child.tagName!=="STYLE")observer.observe(child);return()=>{window.removeEventListener("resize",fit);window.visualViewport?.removeEventListener("resize",fit);window.visualViewport?.removeEventListener("scroll",fit);observer.disconnect()}},[]);return null;
}
export function ConversationPane({selected,messages,locale,userId,q,older,olderHref,latestHref,back,posted,canPost,outsideFilter=false}:PaneProps){
 const t=paneCopy[locale],u=translations[locale],labels=signature[locale],router=useRouter(),id=selected?.id??"";
 const safe=activeMessages(id,messages),latest=safe.at(-1)?.id??"",root=useRef<HTMLDivElement>(null),near=useRef(true),prev=useRef(""),[atEnd,setAtEnd]=useState(true),[newBelow,setNewBelow]=useState(false),lastSeen=useRef(""),[pending,startTransition]=useTransition(),dialog=useRef<HTMLDialogElement>(null),contextTrigger=useRef<HTMLButtonElement>(null),matchIndex=useRef(-1),[matchPosition,setMatchPosition]=useState(0);
 const matches=q.trim()?safe.filter(m=>m.body.toLowerCase().includes(q.trim().toLowerCase())):[];
 const bottom=()=>{if(root.current)root.current.scrollTop=root.current.scrollHeight;near.current=true;setAtEnd(true);setNewBelow(false)};
 useLayoutEffect(()=>{if(!id)return;const changed=prev.current!==id+":"+older;prev.current=id+":"+older;if(changed){dialog.current?.close();matchIndex.current=-1;near.current=true;setNewBelow(false)}if(older){if(changed&&root.current)root.current.scrollTop=0}else if(changed||near.current)bottom();else if(lastSeen.current&&lastSeen.current!==latest)setNewBelow(true);lastSeen.current=latest},[id,latest,older]);
 useEffect(()=>{matchIndex.current=-1;setMatchPosition(0)},[q,id,older]);
 useEffect(()=>{if(!id||older)return;let last=Date.now();const refresh=()=>{if(document.visibilityState==="visible"&&Date.now()-last>=30000){last=Date.now();router.refresh()}};window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);return()=>{window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh)}},[router,id,older]);
 function jump(direction=1){if(!matches.length)return;matchIndex.current=(matchIndex.current<0?(direction>0?0:matches.length-1):(matchIndex.current+direction+matches.length)%matches.length);setMatchPosition(matchIndex.current+1);const messageId=matches[matchIndex.current]?.id;const element=Array.from(root.current?.querySelectorAll<HTMLElement>("[data-message-id]")??[]).find(e=>e.dataset.messageId===messageId);element?.scrollIntoView({block:"nearest"});element?.focus({preventScroll:true})}
 if(!selected)return <div className="comm-empty"><span className="comm-empty-icon"><CommIcon name="message"/></span><h2>{t.choose}</h2><p>{canPost?t.newThread:labels.empty}</p></div>;
 const base="/portal/applications/"+id;
 return <div className="comm-active-pane" data-active-thread={id}>
 <header className="comm-header"><Link href={back} scroll={false} className="comm-back" aria-label={t.back}><span className="directional">←</span></Link><div className="comm-identity"><h2><bdi>{selected.name}</bdi></h2><p><bdi>{selected.country}</bdi> · <bdi dir="ltr">{selected.reference}</bdi></p>
 {selected.requested&&!selected.terminal?<Link className="comm-text-action" href={base+"?tab=documents"} style={{color:"#285582",paddingInline:0,textDecoration:"underline",textUnderlineOffset:"3px"}}>
  {t.action} <span className="directional" aria-hidden="true">→</span>
 </Link>:null}
 </div><div className="comm-context-actions"><button ref={contextTrigger} className="comm-text-action" type="button" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}><CommIcon name="folder"/> {t.context} <span className="directional" aria-hidden="true">›</span></button><button type="button" className="comm-refresh" title={u.refresh} aria-label={u.refresh} disabled={pending} onClick={()=>startTransition(()=>router.refresh())}><CommIcon name="refresh"/></button></div></header>
 <div className="comm-stream-shell"><div ref={root} className="comm-stream" tabIndex={0} data-thread-id={id} onScroll={()=>{const el=root.current;if(el){near.current=el.scrollHeight-el.scrollTop-el.clientHeight<100;setAtEnd(near.current);if(near.current)setNewBelow(false)}}}>
 {outsideFilter?<div className="comm-filter-notice" role="status">{labels.outside}</div>:null}<div className="comm-history-nav">{olderHref?<Link href={olderHref} scroll={false}>{t.older} ↑</Link>:null}{older?<Link href={latestHref} scroll={false}>{u.bottom} ↓</Link>:null}</div>
 {q.trim()?<div className="comm-match-bar">{matches.length?<><span role="status">{t.search}: <bdi>{matchPosition||"–"} / {matches.length}</bdi></span><button type="button" onClick={()=>jump(-1)} aria-label={({fr:"Correspondance précédente",en:"Previous match",ar:"النتيجة السابقة"}[locale])}>↑</button><button type="button" onClick={()=>jump(1)} aria-label={t.next}>↓</button></>:<span>{t.none}</span>}</div>:null}
 <div className="comm-message-stack">{safe.length?safe.map((m,i)=>{const previous=safe[i-1],next=safe[i+1];const newDay=!previous||previous.dayKey!==m.dayKey;const first=newDay||previous?.author!==m.author||previous?.side!==m.side;const last=!next||next.dayKey!==m.dayKey||next.author!==m.author||next.side!==m.side||next.time!==m.time;return <div key={m.id} className="comm-message-group" data-message-id={m.id} tabIndex={-1}>{newDay?<div className="comm-day">{m.day}</div>:null}<article className="comm-message" data-side={m.side} data-continued={!first}>{first?<div className="comm-message-author"><bdi>{m.author}</bdi></div>:null}<div className="comm-bubble" dir="auto"><Highlight value={m.body} q={q}/></div>{last?<time dateTime={m.iso}>{m.time}</time>:null}</article></div>}):<p className="comm-no-messages">{t.empty}</p>}</div></div>
 {selected.unread&&!older&&atEnd&&safe.length?<CaseMessagesRead key={id+":"+latest} id={id}/>:null}
 {!atEnd&&!older?<div className="comm-stream-actions"><button type="button" onClick={bottom}>{newBelow?labels.newMessages:u.bottom} ↓</button></div>:null}</div>
 {canPost?<ConversationComposer key={id} locale={locale} applicationId={id} userId={userId} back={latestHref} posted={posted} latest={latest} requested={selected.requested} terminal={selected.terminal}/>:null}
 <dialog ref={dialog} className="comm-context-dialog" aria-label={t.context} onClose={()=>{if(contextTrigger.current?.isConnected)contextTrigger.current.focus({preventScroll:true})}} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}><div className="comm-context-panel"><header><h2>{t.context}</h2><button type="button" aria-label={t.close} onClick={()=>dialog.current?.close()}>×</button></header><div className="comm-context-identity"><h3><bdi>{selected.name}</bdi></h3><p><bdi>{selected.country}</bdi> · <bdi dir="ltr">{selected.reference}</bdi></p><span className="comm-context-status">● {selected.status}</span></div><dl><div><dt>{t.visa}</dt><dd>{selected.visa}</dd></div><div><dt>{t.docs}</dt><dd>{selected.documentCount}</dd></div></dl><section className="comm-context-attention"><h3>{labels.actions}</h3>{selected.requested?<p className="comm-context-alert">● {t.action}</p>:null}{selected.needsReply?<p className="comm-context-alert">● {t.reply}</p>:null}{!selected.requested&&!selected.needsReply?<p>{labels.noAction}</p>:null}{safe.length&&!older?<small>{selected.needsReply?labels.lastIn:labels.lastOut}</small>:null}</section><Link className={selected.requested?"btn-secondary":"btn-primary"} href={base+"?tab=overview"} onClick={()=>dialog.current?.close()}>{t.open} ↗</Link><Link className={selected.requested?"btn-primary":"btn-secondary"} href={base+"?tab=documents"} onClick={()=>dialog.current?.close()}>{t.docs} ↗</Link></div></dialog>
 </div>;
}
