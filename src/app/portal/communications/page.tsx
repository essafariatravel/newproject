import "./communications.css";
import {Mark} from "../applications/register-icon";
import { ClearSearch, PrivateSearch, SearchField } from "./private-search";
import { listDocumentRequests } from "@/lib/document-requests";
import { agencyDocumentName } from "@/app/portal/agency-document-name";
import Link from "next/link";
import { portalPageUser } from "@/lib/page-auth";
import { getUiLocale, localizedStatusName } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { conversationInbox } from "@/lib/inbox";
import { listCommunications, getApplicationDetail, searchApplications } from "@/lib/queries";
import { Flash } from "@/components/ui";
import { countryName } from "@/lib/country-names";
import { configName } from "@/lib/config-localization";
import { flashFrom } from "@/lib/action-helpers";
import { hasPermission } from "@/lib/rbac";
import { MessageDrafts, ConversationPane, Highlight, DraftIndicator, WorkspaceFit, type CommMessage, type CommCase } from "./communication-workspace";

export const dynamic = "force-dynamic";
export default async function PortalCommunicationsPage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const [user,locale,sp]=await Promise.all([portalPageUser(),getUiLocale(),searchParams]);
 const owner=user.id;
 // Do not carry legacy query parameters into any rendered links.
 const route={...sp};
 delete route.q;
 delete route.caseQ;
 async function searchAction(text:string,picker:string){
   "use server";
   const current=await portalPageUser();
   if(current.id!==owner||typeof text!=="string"||typeof picker!=="string")throw new Error("Session changed");
   return ConversationInbox({user:current,locale,sp:route,q:text.trim().slice(0,160),caseQ:picker.trim().slice(0,160)});
 }
 return <PrivateSearch key={owner} locale={locale} picking={sp.compose==="1"} searchAction={searchAction}>
   <ConversationInbox user={user} sp={route} locale={locale} q="" caseQ=""/>
 </PrivateSearch>;
}

async function ConversationInbox({user,sp,locale,q,caseQ}:{
 user:Awaited<ReturnType<typeof portalPageUser>>;
 sp:Record<string,string|undefined>;
 locale:Awaited<ReturnType<typeof getUiLocale>>;
 q:string;
 caseQ:string;
}){
 const ct=contentT(locale);
 const direct={
   fr:{search:"Voyageur, référence ou message",picker:"Voyageur, référence ou pays",reset:"Effacer la recherche",unread:"Non lu",lastSent:"Envoyé",reply:"À répondre",recent:"Récents"},
   en:{search:"Traveller, reference or message",picker:"Traveller, reference or country",reset:"Clear search",unread:"Unread",lastSent:"Sent",reply:"Needs reply",recent:"Recent"},
   ar:{search:"المسافر أو المرجع أو الرسالة",picker:"المسافر أو المرجع أو البلد",reset:"مسح البحث",unread:"غير مقروءة",lastSent:"مُرسلة",reply:"يلزم رد",recent:"الأحدث"}
 }[locale];
 const copy={
 fr:{title:"Messages",inbox:"Conversations",choose:"Sélectionnez une conversation",chooseBody:"Consultez les échanges de vos dossiers et répondez à ESSAFARIA.",back:"Conversations",open:"Voir le dossier",docs:"Documents",older:"Messages précédents",latest:"Derniers messages",today:"Aujourd’hui",yesterday:"Hier",empty:"Aucune conversation",emptySearch:"Aucun résultat pour cette recherche.",emptyBody:"Les échanges liés à vos demandes apparaîtront ici.",agency:"Votre agence",team:"Équipe ESSAFARIA",time:"Heure d’Alger",all:"Tous",unread:"Non lus",reply:"À répondre",noMessages:"Aucun message sur ce dossier.",newThread:"Pour commencer un échange, ouvrez un dossier."},
 en:{title:"Messages",inbox:"Conversations",choose:"Select a conversation",chooseBody:"Review your case messages and reply to ESSAFARIA.",back:"Conversations",open:"View case",docs:"Documents",older:"Older messages",latest:"Latest messages",today:"Today",yesterday:"Yesterday",empty:"No conversations",emptySearch:"No matching conversations.",emptyBody:"Case messages will appear here.",agency:"Your agency",team:"ESSAFARIA Team",time:"Algiers time",all:"All",unread:"Unread",reply:"Needs reply",noMessages:"No messages on this case.",newThread:"Open a case to start a conversation."},
 ar:{title:"الرسائل",inbox:"المحادثات",choose:"اختر محادثة",chooseBody:"راجعوا مراسلات الطلبات وردوا على فريق السفارية.",back:"المحادثات",open:"عرض الطلب",docs:"الوثائق",older:"الرسائل السابقة",latest:"أحدث الرسائل",today:"اليوم",yesterday:"أمس",empty:"لا توجد محادثات",emptySearch:"لا توجد نتائج مطابقة.",emptyBody:"ستظهر مراسلات الطلبات هنا.",agency:"وكالتكم",team:"فريق السفارية",time:"توقيت الجزائر",all:"الكل",unread:"غير مقروءة",reply:"تحتاج إلى رد",noMessages:"لا توجد رسائل لهذا الطلب.",newThread:"افتحوا طلبًا لبدء محادثة."}
 }[locale];
 const page=Math.max(1,Math.min(10000,Math.trunc(typeof sp.page==="string"?Number(sp.page)||1:1)));
 const filter=typeof sp.filter==="string"&&["unread","reply"].includes(sp.filter)?sp.filter:"all";
 const priority=sp.sort==="priority";
 const sortCopy={
   fr:{priority:"Prioritaires",byPriority:"Afficher les conversations prioritaires en premier",byDate:"Afficher les conversations les plus récentes en premier"},
   en:{priority:"Priority",byPriority:"Show priority conversations first",byDate:"Show the most recent conversations first"},
   ar:{priority:"الأولوية",byPriority:"عرض المحادثات ذات الأولوية أولًا",byDate:"عرض أحدث المحادثات أولًا"}
 }[locale];
 const currentSort=priority?sortCopy.priority:direct.recent;
 const nextSort=priority?sortCopy.byDate:sortCopy.byPriority;
 const threads=await conversationInbox(user,{q,filter,page,agencyWorkspace:true,priority});
 // Project the first authorised conversation on large screens. Its preview is
 // passive: a visit to the inbox must never mark a hidden message as read.
 const preview=!sp.thread&&sp.compose!=="1"&&!sp.messagesBefore;
 let selected=preview?threads[0]:threads.find(t=>t.applicationId===sp.thread);
 // Preserve the selected case when read status changes or the inbox is re-ordered.
 // The fallback remains constrained by the session's agency and AGENCY visibility.
 if(!selected&&sp.thread&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(sp.thread)){
   const matches=await conversationInbox(user,{thread:sp.thread,agencyWorkspace:true});
   selected=matches.find(t=>t.applicationId===sp.thread);
 }
 const validThread=preview?selected?.applicationId:typeof sp.thread==="string"&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(sp.thread)?sp.thread:null;
 const detail=user.agencyId&&validThread?await getApplicationDetail(validThread,user):null;
 const openRequests=detail&&detail.app.agencyId===user.agencyId&&!detail.isTerminal&&detail.agencyNextAction==="Upload requested documents"
   ? (await listDocumentRequests(detail.app.id)).filter(({req})=>req.applicationId===detail.app.id&&req.status==="OPEN")
     .map(({req,docTypeName,docTypeCode})=>({id:req.id,name:agencyDocumentName(docTypeCode,docTypeName,locale),replacement:req.type==="REPLACEMENT"}))
   : [];
 const active:CommCase|null=detail&&detail.app.agencyId===user.agencyId?{id:detail.app.id,name:detail.applicantSummary||detail.app.reference,country:countryName({name:detail.app.countryName,iso2:detail.countryIso2},locale),reference:detail.app.reference,visa:configName({name:detail.app.visaTypeName,nameFr:detail.visaNameFr,nameAr:detail.visaNameAr},locale),status:localizedStatusName(detail.statusCode,detail.statusName,locale),requests:openRequests,requested:openRequests.length>0,terminal:detail.isTerminal,unread:selected?.unread??false,needsReply:selected?.needsReply??false,documentCount:Number(detail.documentCount??0)}:null;
 const messages=active?(await listCommunications(active.id,user,sp.messagesBefore)).filter(r=>r.message.applicationId===active.id&&r.message.visibility==="AGENCY"):[];
 const compose=sp.compose==="1"&&!active;
 const cp=Math.max(1,Math.min(10000,Math.floor(Number(sp.cp)||1)));
 const canPost=Boolean(user.agencyId&&hasPermission(user,"communications.post.agency"));
 const kind=sp.kind==="existing"||sp.kind==="new"?sp.kind:"all";
 const cases=compose&&canPost?await searchApplications(user,{q:caseQ,page:cp,pageSize:20},kind==="all"?undefined:kind):null;
 const finalCopy={fr:{all:"Tous les dossiers",existing:"Conversations existantes",new:"Nouveaux échanges",open:"Ouvrir",start:"Commencer",last:"Dernier message",draftTime:"Heure du dernier message · Heure d’Alger"},en:{all:"All cases",existing:"Existing conversations",new:"New conversations",open:"Open",start:"Start",last:"Last message",draftTime:"Last message time · Algiers time"},ar:{all:"كل الطلبات",existing:"المحادثات الموجودة",new:"محادثات جديدة",open:"فتح",start:"بدء",last:"آخر رسالة",draftTime:"وقت آخر رسالة · توقيت الجزائر"}}[locale];
 const extra={fr:{new:"Nouveau message",search:"Rechercher un dossier",submit:"Rechercher",choose:"Choisissez le dossier concerné",none:"Aucun dossier correspondant",cancel:"Annuler",priority:"À répondre",sent:"Message envoyé",of:"sur"},en:{new:"New message",search:"Find a case",submit:"Search",choose:"Choose the related case",none:"No matching cases",cancel:"Cancel",priority:"Needs reply",sent:"Message sent",of:"of"},ar:{new:"رسالة جديدة",search:"البحث عن طلب",submit:"بحث",choose:"اختر الطلب المعني",none:"لا توجد طلبات مطابقة",cancel:"إلغاء",priority:"تحتاج إلى رد",sent:"تم إرسال الرسالة",of:"من"}}[locale];
 const polish={fr:{unreadTitle:"Vous êtes à jour",unreadBody:"Aucun message non lu.",replyTitle:"Aucune réponse attendue",replyBody:"Aucun échange ne nécessite de réponse selon le dernier message.",existing:"Conversation existante",newCase:"Nouvel échange",all:"Voir toutes les conversations",lastOut:"Dernier message de votre agence",lastIn:"Dernier message d’ESSAFARIA"},en:{unreadTitle:"You’re up to date",unreadBody:"No unread messages.",replyTitle:"No replies needed",replyBody:"No conversation needs a reply based on its last message.",existing:"Existing conversation",newCase:"New conversation",all:"View all conversations",lastOut:"Last message from your agency",lastIn:"Last message from ESSAFARIA"},ar:{unreadTitle:"أنتم على اطلاع",unreadBody:"لا توجد رسائل غير مقروءة.",replyTitle:"لا توجد ردود مطلوبة",replyBody:"لا توجد محادثات تتطلب ردًا وفقًا لآخر رسالة.",existing:"محادثة موجودة",newCase:"محادثة جديدة",all:"عرض جميع المحادثات",lastOut:"آخر رسالة من وكالتكم",lastIn:"آخر رسالة من السفارية"}}[locale];
 const existingIds=new Set(cases?.rows.length?(await conversationInbox(user,{agencyWorkspace:true,applicationIds:cases.rows.map(r=>r.app.id)})).map(t=>t.applicationId):[]);
 const composeUrl=(p:number,k=kind)=>"/portal/communications?"+new URLSearchParams({compose:"1",...(p>1?{cp:String(p)}:{}),kind:k,...(filter!=="all"?{filter}:{}),...(priority?{sort:"priority"}:{})}).toString();
 const older=typeof sp.messagesBefore==="string"&&Boolean(sp.messagesBefore);
 const flash=flashFrom(sp);

 const url=(thread?:string,nextPage=page,nextFilter=filter,nextPriority=priority)=>{
   const p=new URLSearchParams();if(nextPriority)p.set("sort","priority");if(nextFilter!=="all")p.set("filter",nextFilter);if(nextPage>1)p.set("page",String(nextPage));if(thread)p.set("thread",thread);return "/portal/communications"+(p.size?"?"+p.toString():"");
 };
 const dayKey=(d:Date)=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
 const clock=(d:Date)=>new Intl.DateTimeFormat(locale,{timeZone:"Africa/Algiers",hour:"2-digit",minute:"2-digit",hour12:false}).format(d);
 const day=(d:Date)=>dayKey(d)===dayKey(new Date())?copy.today:dayKey(d)===dayKey(new Date(Date.now()-86400000))?copy.yesterday:new Intl.DateTimeFormat(locale,{timeZone:"Africa/Algiers",day:"numeric",month:"long",year:"numeric"}).format(d);
 const short=(d:Date)=>dayKey(d)===dayKey(new Date())?clock(d):new Intl.DateTimeFormat(locale,{timeZone:"Africa/Algiers",day:"numeric",month:"short",...(d.getFullYear()!==new Date().getFullYear()?{year:"numeric" as const}:{})}).format(d);
 const payload:CommMessage[]=messages.map(({message,authorName,authorRole})=>{const staff=authorRole==="ESSAFARIA_TEAM"||["SUPER_ADMIN","ADMIN","VISA_AGENT","ACCOUNTING"].includes(authorRole);return {id:message.id,applicationId:message.applicationId,body:message.body,author:staff?copy.team:authorName||copy.agency,side:staff?"staff":"agency",day:day(message.createdAt),dayKey:dayKey(message.createdAt),time:clock(message.createdAt),iso:message.createdAt.toISOString()}});
 const olderHref=active&&messages.length===50&&messages[0]?url(active.id)+"&messagesBefore="+encodeURIComponent(messages[0].message.createdAt.toISOString()+"|"+messages[0].message.id):null;
 const pos=threads.findIndex(t=>t.applicationId===active?.id);
 const following=active&&filter!=="all"?[...threads.slice(pos+1),...threads.slice(0,Math.max(0,pos))]
   .find(t=>t.applicationId!==active?.id&&(filter==="unread"?t.unread:t.needsReply)):null;
 const countUnread=threads.filter(t=>t.unread).length,countReply=threads.filter(t=>t.needsReply).length;
 const quantity=threads.length===1?{fr:"conversation",en:"conversation",ar:"محادثة"}[locale]:{fr:"conversations",en:"conversations",ar:"محادثات"}[locale];
 return <section className="essafaria-communication p36-messages" dir={locale==="ar"?"rtl":"ltr"}>

 <div className="comm-title" data-open={Boolean(active)&&!preview}><h1>{copy.title}</h1>{canPost&&!compose?<Link className="btn-primary comm-new" href={composeUrl(1)} scroll={false} prefetch={false}><svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true"><path d="M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4"/></svg> {extra.new}</Link>:null}</div>
 {flash.error?<Flash error={flash.error}/>:null}
 <WorkspaceFit/><div className="comm-workspace" data-selected={Boolean(active)||compose} data-preview={preview} data-empty={!threads.length}>
 <section className="comm-inbox" aria-label={copy.inbox}>
 <div className="comm-inbox-head">
   <SearchField locale={locale} className="comm-search" label={direct.search}/>
   <nav className="comm-filters" aria-label={ct("Filter")}>
     {([["all",copy.all],["unread",copy.unread],["reply",copy.reply]] as const).map(([key,label])=>
       <Link key={key} href={url(undefined,1,key)} scroll={false} prefetch={false} aria-current={filter===key?"page":undefined}>
         {label}
         {filter==="all"&&page===1&&!q&&threads.length<100&&key!=="all"&&(key==="unread"?countUnread:countReply)>0?
           <span className="sr-only"> · {key==="unread"?countUnread:countReply}</span>:null}
       </Link>)}
     {canPost&&!compose?<MessageDrafts userId={user.id} locale={locale}/>:null}
   </nav>
   <div className="comm-list-tools">
     <h2>{page===1&&threads.length<100?<><bdi>{threads.length}</bdi> {quantity}</>:copy.inbox}</h2>
     <Link className="comm-sort" href={url(preview?undefined:active?.id,1,filter,!priority)}
       title={nextSort} aria-label={currentSort+" · "+nextSort} scroll={false} prefetch={false}>
       {currentSort}<Mark name="sort"/>
     </Link>
   </div>
 </div>
 <div className="comm-inbox-scroll">{threads.length?<ol className="comm-threads">{threads.map(t=><li key={t.applicationId}><Link className="comm-row" href={url(t.applicationId)} scroll={false} prefetch={false} aria-current={active?.id===t.applicationId?"page":undefined} data-unread={t.unread} title={t.needsReply?polish.lastIn:polish.lastOut}>
 <span className="comm-row-line comm-sender"><strong><bdi><Highlight value={t.traveller||t.reference} q={q}/></bdi></strong>{t.unread?<span className="comm-unread"><span className="sr-only">{direct.unread}</span></span>:null}</span>
 <span className="comm-case"><bdi>{countryName({name:t.destination,iso2:t.destinationIso},locale)}</bdi><bdi dir="ltr">{t.reference}</bdi><time dateTime={t.createdAt.toISOString()} title={finalCopy.draftTime} aria-label={finalCopy.last+": "+short(t.createdAt)+" · "+copy.time}>{short(t.createdAt)}</time></span>
 <span className="comm-row-line comm-excerpt"><DraftIndicator key={user.id+":"+t.applicationId} scope={user.id+":"+t.applicationId} locale={locale} body={t.body} q={q}/>{t.needsReply?<span className="comm-reply sr-only">{direct.reply}</span>:<span className="comm-sent">{direct.lastSent}</span>}</span>
 <svg className="comm-enter directional" width="18" height="18" viewBox="0 0 24 24" strokeWidth="1.75" stroke="currentColor" fill="none" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
 </Link></li>)}</ol>:<div className="comm-empty-inbox"><span className="comm-empty-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg></span><strong>{q?copy.empty:filter==="unread"?polish.unreadTitle:filter==="reply"?polish.replyTitle:copy.empty}</strong><p>{q?copy.emptySearch:filter==="unread"?polish.unreadBody:filter==="reply"?polish.replyBody:copy.emptyBody}</p>{q?<ClearSearch>{direct.reset}</ClearSearch>:filter!=="all"?<Link href="/portal/communications" className="comm-text-action" scroll={false}>{polish.all}</Link>:canPost?<Link href="/portal/communications?compose=1" className="comm-text-action" scroll={false}>{extra.new} ↗</Link>:null}</div>}</div>
 {page>1||threads.length===100?<nav className="comm-pages" aria-label={copy.inbox}>{page>1?<Link href={url(undefined,page-1)} scroll={false}>{ct("Previous")}</Link>:null}<span>{page}</span>{threads.length===100?<Link href={url(undefined,page+1)} scroll={false}>{ct("Next")}</Link>:null}</nav>:null}
 </section>
 <section className="comm-detail" aria-label={copy.title}>
 {compose&&canPost?<div className="comm-case-picker"><header className="comm-header"><h2>{extra.new}</h2><Link className="comm-text-action" href={url()} scroll={false}>{extra.cancel} ×</Link></header><div className="comm-picker-body"><h3>{extra.choose}</h3><div className="comm-picker-controls"><SearchField locale={locale} field="picker" className="comm-search comm-picker-search" label={direct.picker}/><nav className="comm-picker-filters" aria-label={ct("Filter")}>{(["all","new","existing"] as const).map(k=><Link key={k} href={composeUrl(1,k)} scroll={false} prefetch={false} aria-current={kind===k?"page":undefined}>{finalCopy[k]}</Link>)}</nav></div><div className="comm-picker-list">{cases?.rows.length?cases.rows.map(r=><Link className="comm-picker-row" key={r.app.id} href={url(r.app.id)} scroll={false} prefetch={false}><span><strong><bdi>{r.applicantSummary||r.app.reference}</bdi></strong><small><bdi>{countryName({name:r.app.countryName,iso2:r.countryIso2},locale)} · {r.app.reference}</bdi></small></span><span className="comm-picker-state"><small className="comm-picker-status" data-status={r.statusCode}>{localizedStatusName(r.statusCode,r.statusName,locale)}</small><small className="comm-picker-action" data-existing={existingIds.has(r.app.id)} title={existingIds.has(r.app.id)?polish.existing:polish.newCase}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{existingIds.has(r.app.id)?<path d="M20 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 14-4Z"/>:<><path d="M12 5H4v15h15v-8M10 14l2-5 7-7 3 3-7 7-5 2Z"/></>}</svg>{existingIds.has(r.app.id)?finalCopy.open:finalCopy.start}</small></span><span className="directional" aria-hidden="true">›</span></Link>):<div className="comm-empty-inbox"><p>{extra.none}</p>{caseQ&&<ClearSearch field="picker">{direct.reset}</ClearSearch>}</div>}</div>{cases&&cases.pageCount>1?<nav className="comm-pages">{cp>1?<Link href={composeUrl(cp-1)}>{ct("Previous")}</Link>:null}<span>{cp} {extra.of} {cases.pageCount}</span>{cp<cases.pageCount?<Link href={composeUrl(cp+1)}>{ct("Next")}</Link>:null}</nav>:null}</div></div>:<ConversationPane preview={preview} nextHref={following?url(following.applicationId):undefined} selected={active} messages={payload} locale={locale} userId={user.id} q={q} older={older} olderHref={olderHref} latestHref={url(active?.id)} back={url()} posted={flash.success===ct("Message posted.")} canPost={canPost} outsideFilter={Boolean(active&&(q||filter!=="all")&&!threads.some(t=>t.applicationId===active.id))}/>}
 </section>
 </div></section>;
}
