"use client";
import {requestTimeout,isGroupReceipt,type GroupReceipt as Receipt} from "./receipt-recovery";
import {RequestRecovery,readGroupReceipt} from "./request-recovery";
import {recoverUpload} from "@/lib/upload-recovery-browser";
import {needsPreparation,prepareAgencyFiles,preparationMessage,preparingLabel,preparedLabel} from "@/lib/prepare-agency-upload";
import {reusableStagingToken,stagingReceiptKey,type StagedReceipt} from "@/lib/request-upload-retry";
import {workflowCopy} from "./workflow-copy";
import {ProgrammePhoto, ProgrammeTerms} from "./programme-details";
import {SafeDocumentPreview,DocumentCrashBoundary} from "./safe-document-preview";
import {assessTravelDeadline} from "@/lib/travel-deadline";
import {operationalCopy} from "@/lib/operational-copy";
import {RequestModes,useRequestMode} from "./request-modes";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import Link from "next/link";
import {SavePreparation,discardDraft} from "./request-drafts";
import {GroupChoice} from "./group-choice";
import {GroupTravellerPicker} from "./group-traveller-picker";
import {SavedGroupPicker} from "./saved-group-picker";
import {TravelDeparture,TravelTiming} from "./travel-departure";
import {CountryFlag} from "@/components/country-flag";
import {formatDZD,formatProcessingDays} from "@/lib/format";
import {useRouter} from "next/navigation";
import {DatePicker} from "@/app/portal/agency-calendar";
import {TravellerLookup} from "./traveller-lookup";
import {fetchTravellerFile,travellerFileReference} from "./traveller-file-fetch";
import {uuid,minimumExpiry,autoPlan,validApplicationPassport,passportKey,expiryState,type TravellerSource} from "@/lib/traveller-hub-policy";
import {groupCopy} from "@/lib/group-copy";
import {GROUP_MAX,GROUP_FILES_MAX,GROUP_BYTES_MAX,canRestartRejectedGroup,groupMoney,groupWithinBudget,distinctGroupIdentities,sharedDocumentCode,groupDocumentConflict,groupRosterCapacity} from "@/lib/group-policy";
import {attachmentCopy,passportCopy,pasteIntoRow} from "./document-studio";
import {addCommonFiles, assignGroupFiles, groupFileIssue, type BatchRow} from "./group-batch";
import "./group-batch.css";
import type {WizardCountry,WizardNationality,WizardRequirement} from "./request-wizard";
type Locale="fr"|"en"|"ar";
type Member={key:number;name:string;nationality:string;passport:string;expiry:string;source:TravellerSource|null;files:Record<string,File[]>};
type Attempt={id:string;keys:Record<number,string>;roster:string;staged:Map<string,StagedReceipt>};
function blank(key:number,nationality:string):Member{return {key,name:"",nationality,passport:"",expiry:"",source:null,files:{}}}
const EMPTY:WizardRequirement[]=[];
const batchCopy = {
 fr:{open:"Pour plusieurs voyageurs",file:"Fichier",select:"Choisir le voyageur",hint:"Associez chaque fichier à un voyageur différent. Les pièces déjà ajoutées sont conservées.",confirm:"Ajouter les fichiers",done:"Fichiers ajoutés",max:"Choisissez un fichier par voyageur sans cette pièce. Maximum"},
 en:{open:"For multiple travellers",file:"File",select:"Select a traveller",hint:"Match each file to a different traveller. Existing documents will stay in place.",confirm:"Add files",done:"Files added",max:"Choose one file per traveller missing this document. Maximum"},
 ar:{open:"لعدة مسافرين",file:"الملف",select:"اختاروا المسافر",hint:"اربطوا كل ملف بمسافر مختلف. لن تُستبدل الوثائق المضافة سابقًا.",confirm:"إضافة الملفات",done:"تمت إضافة الملفات",max:"اختاروا ملفًا واحدًا لكل مسافر تنقصه هذه الوثيقة. الحد الأقصى"}
};
type Batch = {type:string; files: File[]};
type LastBatch = {shared?:boolean;before:Member[];after:Member[];type:string;count:number;cleared:string[]};
export function GroupWizard({locale,modeLabel,initialCountryId,initialVisaTypeId,today,countries,nationalities,requirementsByVisaType,defaultNationality,walletBalance,catalogueFingerprints,recoveryKey,initialRoster,initialSize,rosterUnavailable=false}:{modeLabel?:string;initialCountryId?:string|null;initialVisaTypeId?:string|null;initialRoster?:TravellerSource[];initialSize?:number;rosterUnavailable?:boolean;locale:Locale;today:string;countries:WizardCountry[];nationalities:WizardNationality[];requirementsByVisaType:Record<string,WizardRequirement[]>;defaultNationality:string;walletBalance:string;catalogueFingerprints:Record<string,string>;recoveryKey:string}){
 const mode=useRequestMode(), copy=workflowCopy[locale];
 const draft=mode?.draft;
 const initialCountry = countries.find(c=>c.id===(mode?.preset?.countryId??initialCountryId));
 const [interrupted,setInterrupted]=useState(false);
 const [undo,setUndo]=useState<{key:number;type:string;file:File;index:number}|null>(null);
 const [batchError,setBatchError]=useState<{type:string;message:string}|null>(null);
 const [batch,setBatch]=useState<Batch|null>(null);
 const [preparing,setPreparing]=useState<string|null>(null);
 const preparation=useRef<{stale:boolean}|null>(null);
 const optimized=useRef(new WeakSet<File>());
 const [lastBatch,setLastBatch]=useState<LastBatch|null>(null);
 const batchText=batchCopy[locale];
 const commonAction={
   fr:{add:"Pour tout le groupe",undo:"Annuler l’ajout",shared:"Voyageurs concernés"},
   en:{add:"For the whole group",undo:"Undo addition",shared:"Travellers included"},
   ar:{add:"لكامل المجموعة",undo:"تراجع عن الإضافة",shared:"المسافرون المعنيون"}
 }[locale];
 const rail=useRef<HTMLDivElement>(null);
 const previousStep=useRef(1);
 const initialVisa = initialCountry?.visaTypes.find(v=>v.id===(mode?.preset?.visaId??initialVisaTypeId))
   ?? (initialCountry?.visaTypes.length===1 ? initialCountry.visaTypes[0] : undefined);
 const size=initialSize!==undefined&&Number.isInteger(initialSize)?Math.max(2,Math.min(GROUP_MAX,initialSize)):2;
 const t=groupCopy[locale],gc=passportCopy[locale],router=useRouter(),[departure,setDeparture]=useState(draft?.departure??""),nextKey=useRef((draft?Math.max(...draft.people.map(m=>m.key)):(initialRoster?.length||size))+1),[members,setMembers]=useState<Member[]>(()=>draft?draft.people:initialRoster?.length?initialRoster.map((source,i)=>({...blank(i+1,defaultNationality),name:source.name,nationality:source.nationality,passport:source.passport,expiry:source.expiry,source})):Array.from({length:size},(_,i)=>blank(i+1,defaultNationality))),[countryId,setCountry]=useState(initialCountry?.id??""),[visaId,setVisa]=useState(initialVisa?.id??""),[step,setStep]=useState(1),[active,setActive]=useState(draft?.active??1),[retrieving,setRetrieving]=useState(false),[failed,setFailed]=useState(false),[ownership,setOwnership]=useState<{snapshot:Member[];conflict:boolean}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[receipt,setReceipt]=useState<Receipt|null>(null),[previous,setPrevious]=useState<string|null>(null),[lockedId,setLockedId]=useState<string|null>(null),[transfer,setTransfer]=useState<{done:number;total:number;confirm:boolean}|null>(null),[preview,setPreview]=useState<File|null>(null),[dateRevision,setDateRevision]=useState(0),[retrievalRevision,setRetrievalRevision]=useState(0),[ownershipRevision,setOwnershipRevision]=useState(0),[ownershipFailed,setOwnershipFailed]=useState(false);
 const attempt=useRef<Attempt|null>(null),submitting=useRef(false),retrieved=useRef(new WeakSet<File>(draft?.reused)),loaded=useRef(false),suppressed=useRef(new Set<string>(draft?.suppressed)),hashCache=useRef(new WeakMap<File,Promise<string>>());
 const country=countries.find(c=>c.id===countryId),visa=country?.visaTypes.find(v=>v.id===visaId),req=requirementsByVisaType[visaId]??EMPTY;
 const selected=members.find(m=>m.key===active)??members[0]!,allFiles=members.flatMap(m=>Object.values(m.files).flat()),total=visa?groupMoney(visa.fee,members.length):null,balance=groupMoney(walletBalance,1),enough=total!==null&&balance!==null&&balance>=total;
 const money=(v:number|null)=>v===null?"—":formatDZD(v/100);
 const complete=(m:Member)=>Boolean(m.name.trim()&&m.nationality&&passportKey(m.passport)&&validApplicationPassport(m.passport,m.expiry,today));
 const duplicated=(m:Member)=>members.some(x=>x.key!==m.key&&(Boolean(passportKey(m.passport))&&passportKey(x.passport)===passportKey(m.passport)||Boolean(m.source)&&x.source?.id===m.source?.id));
 const departureInvalid=assessTravelDeadline(departure,today,visa?.minDays??0,visa?.maxDays??0).state==="invalid";
 const identityOK=Boolean(visa&&!departureInvalid&&members.every(complete)&&distinctGroupIdentities(members.map(m=>({passportNumber:m.passport,travellerProfileId:m.source?.id}))));
 const ready=(m:Member)=>req.every(r=>!r.required||Boolean(m.files[r.documentTypeId]?.length));
 const within=groupWithinBudget(members.length,allFiles.length,allFiles.reduce((n,f)=>n+f.size,0));
 const ownershipReady=ownership?.snapshot===members&&!ownershipFailed&&!retrieving;
 const rc={
   fr:{missing:"Pièces manquantes",ready:"Pièces ajoutées",files:"Fichiers",size:"Volume",retry:"Réessayer",recover:"Réessayer la récupération",editDocs:"Gérer les pièces",unavailable:"Impossible d’associer les pièces aux voyageurs. Réessayez.",busy:"Association des fichiers…",manual:"ESSAFARIA examinera les pièces après l’envoi."},
   en:{missing:"Missing documents",ready:"Documents added",files:"Files",size:"Size",retry:"Retry",recover:"Retry retrieval",editDocs:"Manage documents",unavailable:"Unable to link the files to the travellers. Try again.",busy:"Linking files…",manual:"ESSAFARIA will review the documents after submission."},
   ar:{missing:"وثائق ناقصة",ready:"تمت إضافة الوثائق",files:"الملفات",size:"الحجم",retry:"إعادة المحاولة",recover:"إعادة الاسترجاع",editDocs:"إدارة الوثائق",unavailable:"تعذر ربط الملفات بالمسافرين. أعيدوا المحاولة.",busy:"جارٍ ربط الملفات…",manual:"سيراجع فريق أسفارية الوثائق بعد الإرسال."}
 }[locale];
 const attachment=attachmentCopy[locale];
 const requiredCount=req.filter(r=>r.required).length;
 const filledCount=(m:Member)=>req.filter(r=>r.required&&m.files[r.documentTypeId]?.length).length;
 const memberState=(m:Member):"ready"|"missing"=>ready(m)?"ready":"missing";
 const nextAttention=members.find(m=>m.key!==selected.key&&!ready(m));
 const totalBytes=allFiles.reduce((n,f)=>n+f.size,0);
 const locked=Boolean(lockedId);
 const conflict=ownershipReady&&Boolean(ownership?.conflict);const freeze=busy||locked||Boolean(previous)||retrieving||preparing!==null;
 // Never apply a delayed conversion to a different traveller, roster or programme.
 useLayoutEffect(()=>()=>{
   if(preparation.current)preparation.current.stale=true;
 },[members,active,countryId,visaId,step,recoveryKey,previous,lockedId,receipt,retrieving,departure]);
 async function prepareSelection(type:string,files:File[],apply:(readyFiles:File[])=>void,kept=""){
   if(freeze||submitting.current||preparation.current||step!==1||batch)return;
   if(!needsPreparation(files)){apply(files);return}
   const job={stale:false};
   preparation.current=job;
   setPreparing(type);
   setBatchError(null);
   setError("");
   try{
     const converted=await prepareAgencyFiles(files);
     if(job.stale||submitting.current)return;
     converted.forEach((file,i)=>{if(files[i]!==file)optimized.current.add(file)});
     apply(converted);
   }catch(reason){
     if(!job.stale)setBatchError({type,message:preparationMessage(reason,locale)+kept});
   }finally{
     preparation.current=null;
     setPreparing(null);
   }
 }
 const isBlank=(m:Member)=>!m.name.trim()&&!m.passport&&!m.expiry&&!m.source&&m.nationality===defaultNationality&&!Object.values(m.files).some(f=>f.length);const capacity=groupRosterCapacity(members.map(m=>({untouched:isBlank(m)})));const dirty=!receipt&&(Boolean(departure)||countryId!==(initialCountry?.id??"")||visaId!==(initialVisa?.id??"")||members.length!==size||members.some(m=>!isBlank(m)||m.nationality!==defaultNationality)||locked||Boolean(previous));
 useEffect(()=>{
   if(previousStep.current===step)return;
   previousStep.current=step;
   setUndo(null);
   setLastBatch(null);
   setBatch(null);
   setBatchError(null);
   setInterrupted(false);
   rail.current?.focus({preventScroll:true});
   rail.current?.scrollIntoView({block:"start",behavior:"instant"});
 },[step]);
 useEffect(()=>{if(!dirty&&!busy&&!mode?.otherDirty)return;const unload=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=""};const click=(e:MouseEvent)=>{if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const a=e.target instanceof Element?e.target.closest<HTMLAnchorElement>("a[href]"):null;if(!a||a.target==="_blank"||a.download||a.origin!==location.origin||a.pathname===location.pathname&&a.search===location.search)return;if(busy||!window.confirm(locked||previous?t.recoveryPending:t.leave)){e.preventDefault();e.stopPropagation()}};window.addEventListener("beforeunload",unload);document.addEventListener("click",click,true);return()=>{window.removeEventListener("beforeunload",unload);document.removeEventListener("click",click,true)}},[dirty,busy,locked,previous,t.leave,t.recoveryPending,mode?.otherDirty]);
 function applyProfiles(sources:TravellerSource[]){if(freeze||sources.length>capacity)return false;const used=members.filter(m=>!isBlank(m)),ids=new Set(used.flatMap(m=>m.source?[m.source.id]:[])),passports=new Set(used.map(m=>passportKey(m.passport)).filter(Boolean));for(const s of sources){const pass=passportKey(s.passport);if(ids.has(s.id)||pass&&passports.has(pass))return false;ids.add(s.id);if(pass)passports.add(pass)}const next=[...members];let first:number|undefined;for(const s of sources){const i=next.findIndex(isBlank),key=i>=0?next[i]!.key:nextKey.current++;const m={...blank(key,defaultNationality),name:s.name,nationality:s.nationality,passport:s.passport,expiry:s.expiry,source:s};if(i>=0)next[i]=m;else next.push(m);first??=key;for(const k of suppressed.current)if(k.startsWith(key+":"))suppressed.current.delete(k)}setMembers(next);if(first!==undefined)setActive(first);loaded.current=false;setError("");return true}
 const savedProfiles=members.length>=2&&members.every(m=>m.source&&m.name===m.source.name&&m.nationality===m.source.nationality&&m.passport===m.source.passport&&m.expiry===m.source.expiry)&&new Set(members.map(m=>m.source!.id)).size===members.length?members.map(m=>m.source!.id):null;
 function loadSavedRoster(sources:TravellerSource[]){
 if(freeze||sources.length<2||sources.length>GROUP_MAX||new Set(sources.map(s=>s.id)).size!==sources.length)return false;
 const passports=sources.map(s=>passportKey(s.passport)).filter(Boolean);if(new Set(passports).size!==passports.length){setError(t.duplicate);return false}
 const prompt={fr:"Remplacer les voyageurs de cette préparation et leurs pièces par la liste enregistrée ?",en:"Replace this preparation’s travellers and files with the saved roster?",ar:"استبدال مسافري هذا الإعداد ووثائقهم بالقائمة المحفوظة؟"}[locale];
 if(members.some(m=>!isBlank(m))&&!window.confirm(prompt))return false;
 const next=sources.map(source=>({...blank(nextKey.current++,defaultNationality),name:source.name,nationality:source.nationality,passport:source.passport,expiry:source.expiry,source}));
 setMembers(next);setActive(next[0]!.key);suppressed.current.clear();loaded.current=false;setOwnership(null);setError("");return true;
 }
 function digest(file:File){let result=hashCache.current.get(file);if(!result){result=file.arrayBuffer().then(data=>crypto.subtle.digest("SHA-256",data)).then(data=>Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,"0")).join(""));hashCache.current.set(file,result);void result.catch(()=>hashCache.current.delete(file))}return result}
 useEffect(()=>{try{const old=sessionStorage.getItem(recoveryKey);if(uuid(old))setPrevious(old)}catch{}},[recoveryKey]);
 function changeMember(key:number,patch:Partial<Member>){if(freeze)return false;const m=members.find(x=>x.key===key);if(!m)return false;const identityChanged=(["name","nationality","passport","expiry","source"] as const).some(k=>k in patch&&patch[k]!==m[k]);if(identityChanged&&Object.values(m.files).some(f=>f.length)){if(!window.confirm(t.clearIdentity))return false;patch={...patch,files:{}};}if(identityChanged){setUndo(null);setBatchError(null);loaded.current=false;for(const k of suppressed.current)if(k.startsWith(key+":"))suppressed.current.delete(k)}setMembers(prev=>prev.map(m=>m.key===key?{...m,...patch}:m));setError("");return true}
 function setFile(key:number,id:string,files:File[]){
   const member=members.find(m=>m.key===key);
   if(!member||freeze||submitting.current)return;
   const kept=member.files[id]?.length?" "+attachment.kept:"";
   if(files.length>3){setError(attachment.limit+kept);return}
   void prepareSelection(id,files,readyFiles=>commitFiles(member,id,readyFiles,kept),kept);
 }
 function commitFiles(member:Member,id:string,files:File[],kept:string){
   const key=member.key;
   const issue=groupFileIssue(files);
   if(issue){setError(attachment[issue]+kept);return}
   setLastBatch(null);
   setBatchError(null);
   setUndo(null);
   suppressed.current.add(key+":"+id);
   changeMember(key,{files:{...member.files,[id]:files}});
 }
 function addToAll(requirement:WizardRequirement,files:File[]){
   if(freeze||submitting.current||step!==1||!identityOK||!req.includes(requirement)||!files.length)return;
   const type=requirement.documentTypeId;
   const plan=addCommonFiles(members,requirement,files);
   if("error" in plan){
     const message=plan.error==="bounds"?t.bounds:plan.error==="limit"||plan.error==="format"?attachment[plan.error]:rc.unavailable;
     setBatchError({type,message});
     return;
   }
   const cleared=members.map(m=>m.key+":"+type).filter(k=>!suppressed.current.has(k));
   for(const key of cleared)suppressed.current.add(key);
   setLastBatch({before:members,after:plan.members,count:members.length,type,cleared,shared:true});
   setBatchError(null);
   setUndo(null);
   setError("");
   setMembers(plan.members);
 }
 function applyBatch(type:string,rows:BatchRow[]){
   if(freeze||submitting.current||step!==1||!identityOK||!req.some(r=>r.documentTypeId===type&&!sharedDocumentCode(r.code)))return rc.unavailable;
   const plan=assignGroupFiles(members,type,rows);
   if("error" in plan){
     if(plan.error==="limit"||plan.error==="format")return attachment[plan.error];
     if(plan.error==="missing")return batchText.hint;
     return plan.error==="conflict"?t.conflict:t.bounds;
   }
   const cleared:string[]=[];
   for(const row of rows){
     const key=row.owner+":"+type;
     if(!suppressed.current.has(key))cleared.push(key);
     suppressed.current.add(key);
   }
   setLastBatch({before:members,after:plan.members,count:rows.length,type,cleared});
   setUndo(null);
   setError("");
   setMembers(plan.members);
   return "";
 }
 function programme(nextCountry:string,nextVisa:string){if(freeze||nextCountry===countryId&&nextVisa===visaId)return;if(allFiles.length&&!window.confirm(t.reset))return;setUndo(null);setBatch(null);setBatchError(null);setLastBatch(null);setCountry(nextCountry);setVisa(nextVisa);setMembers(prev=>prev.map(m=>({...m,files:{}})));loaded.current=false;suppressed.current.clear();setError("")}
 function chooseProfile(key:number,source:TravellerSource){if(freeze||members.some(m=>m.key!==key&&(m.source?.id===source.id||passportKey(m.passport)===passportKey(source.passport)&&Boolean(source.passport)))){setError(t.duplicate);return false}return changeMember(key,{name:source.name,nationality:source.nationality,passport:source.passport,expiry:source.expiry,source,files:{}})}
 const rosterKey=members.map(m=>m.key+":"+(m.source?.id??"")).join("/");
 useEffect(()=>{if(step!==1||!identityOK||loaded.current)return;const c=new AbortController();let missing=false;setRetrieving(true);setFailed(false);void(async()=>{for(const m of members){if(!m.source)continue;const plan=autoPlan(m.source.reusable,req.filter(r=>r.required).map(r=>r.documentTypeId),req.filter(r=>m.files[r.documentTypeId]?.length||suppressed.current.has(m.key+":"+r.documentTypeId)).map(r=>r.documentTypeId));for(const d of plan){if(c.signal.aborted)return;try{const file=await fetchTravellerFile(m.source.id,visaId,d,c.signal);if(c.signal.aborted)return;retrieved.current.add(file);setMembers(prev=>prev.map(x=>x.key===m.key&&!x.files[d.typeId]?.length?{...x,files:{...x.files,[d.typeId]:[file]}}:x))}catch{if(!c.signal.aborted)missing=true}}}if(!c.signal.aborted){loaded.current=true;setRetrieving(false);setFailed(missing)}})();return()=>{c.abort();setRetrieving(false)}},[step,visaId,retrievalRevision,identityOK,rosterKey]);
 // Keep the server's ownership rule for personal files shared across travellers.
 // No image, PDF or quality analysis is performed in the agency flow.
 useEffect(()=>{
   if(step!==1||!identityOK||retrieving)return;
   let live=true;
   const snapshot=members;
   setOwnershipFailed(false);
   setOwnership(null);
   void(async()=>{
     const evidence:{member:number;code:string;sha256:string}[]=[];
     for(const m of snapshot)for(const r of req)for(const f of m.files[r.documentTypeId]??[]){
       if(!live)return;
       evidence.push({member:m.key,code:r.code,sha256:await digest(f)});
     }
     if(live)setOwnership({snapshot,conflict:groupDocumentConflict(evidence)});
   })().catch(()=>{if(live)setOwnershipFailed(true)});
   return()=>{live=false};
 },[members,step,req,retrieving,ownershipRevision,identityOK]);
 function share(type:string,files:File[]){
   if(freeze||!identityOK||!files.length||!req.some(r=>r.documentTypeId===type&&sharedDocumentCode(r.code)))return;
   const recipients=members.filter(m=>!m.files[type]?.length);
   if(!recipients.length||!window.confirm(t.sharedConfirm+"\n"+recipients.map(m=>m.name).join(", ")))return;
   const next=members.map(m=>m.files[type]?.length?m:{...m,files:{...m.files,[type]:files}});
   const attached=next.flatMap(m=>Object.values(m.files).flat());
   if(!groupWithinBudget(next.length,attached.length,attached.reduce((n,f)=>n+f.size,0))){setError(t.bounds);return}
   setUndo(null);setError("");
   const cleared=recipients.map(m=>m.key+":"+type).filter(k=>!suppressed.current.has(k));
   for(const key of cleared)suppressed.current.add(key);
   setLastBatch({before:members,after:next,count:recipients.length,type,cleared,shared:true});
   setMembers(next);
 }
 async function refreshProfile(key:number,id:string){if(freeze||submitting.current)return;setBusy(true);try{const d=await json("/api/agency/travellers",{action:"select",id});const source=d.source as TravellerSource|undefined;const m=members.find(x=>x.key===key);if(!source||source.id!==id||!m||m.source?.id!==id)throw Error(t.selectError);if(members.some(x=>x.key!==key&&(x.source?.id===source.id||Boolean(passportKey(source.passport))&&passportKey(x.passport)===passportKey(source.passport))))throw Error(t.duplicate);const changed=m.name!==source.name||m.nationality!==source.nationality||m.passport!==source.passport||m.expiry!==source.expiry;if(changed&&Object.values(m.files).some(f=>f.length)&&!window.confirm(t.clearIdentity))return;if(changed){for(const k of suppressed.current)if(k.startsWith(key+":"))suppressed.current.delete(k);setDateRevision(n=>n+1)}setMembers(prev=>prev.map(x=>x.key===key&&x.source?.id===id?{...x,name:source.name,nationality:source.nationality,passport:source.passport,expiry:source.expiry,source,files:changed?{}:x.files}:x));loaded.current=false;setError("")}catch(e){setError(e instanceof Error?e.message:t.selectError)}finally{setBusy(false)}}
 async function json(url:string,body:object){const r=await fetch(url,{method:"POST",signal:requestTimeout(12000),headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error||t.error);return d}
 function acceptReceipt(rows:Receipt){
   attempt.current=null;
   if(mode)discardDraft(mode.scope,mode.draftId);
   setReceipt(rows);
   // A group receipt stays on this route. Refresh the shared wallet after commit.
   router.refresh();
   setPrevious(null);
   try{sessionStorage.removeItem(recoveryKey)}catch{}
 }
 async function submit(){
 if(submitting.current||preparation.current||!visa||!identityOK||!members.every(ready)||!within||!enough||!ownershipReady||conflict||previous)return;
 if(mode?.otherDirty&&!locked&&!window.confirm(copy.otherDraft))return;
 submitting.current=true;setInterrupted(false);setBusy(true);setError("");setTransfer({done:0,total:allFiles.length,confirm:false});let sent=locked,definitiveRejection=false;
 try{
 // A pre-commit interruption keeps the successfully staged slots for this
 // roster only. A lost commit response always keeps the original attempt.
 const roster=JSON.stringify([visa.id,...members.map(m=>m.key)]);
 if(!locked&&attempt.current?.roster!==roster)attempt.current=null;
 if(locked&&!attempt.current)throw Error(t.unknown);
 const a=attempt.current??={id:crypto.randomUUID(),keys:Object.fromEntries(members.map(m=>[m.key,crypto.randomUUID()])),roster,staged:new Map<string,StagedReceipt>()};
 if(locked){
   const existing=await readGroupReceipt(a.id,members.length);
   if(existing){acceptReceipt(existing);return}
 }
 const rows=[];
 for(const m of members){const files=[];for(const r of req){for(const [slot,file] of (m.files[r.documentTypeId]??[]).entries()){
 const sha=await digest(file);
 const key=a.keys[m.key]+":"+stagingReceiptKey(visa.id,r.documentTypeId,slot);
 const expected=r.documentTypeId+"/"+slot;
 const previousToken=reusableStagingToken(a.staged.get(key),file,expected);
 if(previousToken){
   files.push({token:previousToken,sha256:sha});
   setTransfer(prev=>prev?{...prev,done:prev.done+1}:prev);
   continue;
 }
 a.staged.delete(key);
 const reference=await travellerFileReference(file,m.source?.id);let response:Response;
 if(reference)response=await recoverUpload(signal=>fetch("/api/agency/requests",{method:"POST",signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"stageTravellerReference",...reference,attempt:a.keys[m.key],visaTypeId:visa.id,documentTypeId:r.documentTypeId,slot})}),file);
 else{const form=new FormData();form.set("attempt",a.keys[m.key]!);form.set("visaTypeId",visa.id);form.set("documentTypeId",r.documentTypeId);form.set("slot",String(slot));form.set("file",file);response=await recoverUpload(signal=>fetch("/api/agency/requests",{method:"POST",signal,body:form}),file)}
 const d=await response.json();if(!response.ok||d.token!==r.documentTypeId+"/"+slot)throw Error(d.error||t.error);
 a.staged.set(key,{file,token:d.token,at:Date.now()});files.push({token:d.token,sha256:sha});setTransfer(prev=>prev?{...prev,done:prev.done+1}:prev)
 }}rows.push({attempt:a.keys[m.key],profileId:m.source?.id,name:m.name,nationality:m.nationality,passport:m.passport,expiry:m.expiry,files})}
 const body={id:a.id,visaTypeId:visa.id,countryId:countryId,expectedFee:visa.fee,expectedCatalogue:catalogueFingerprints[visa.id],members:rows};
 // Persist only the opaque attempt identifier, never passport data or files.
 try{sessionStorage.setItem(recoveryKey,a.id)}catch{}
 sent=true;setLockedId(a.id);setTransfer(prev=>prev?{...prev,confirm:true}:prev);const response=await fetch("/api/agency/groups",{method:"POST",signal:requestTimeout(90000),headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});const d=await response.json();if(!response.ok){definitiveRejection=canRestartRejectedGroup(locked,response.status,d.code);throw Error(d.error||t.error)}
 if(!isGroupReceipt(d.applications,members.length))throw Error(t.unknown);
 acceptReceipt(d.applications)
 }catch(e){
 const network=e instanceof TypeError||e instanceof SyntaxError;
 setInterrupted(!sent&&network);
 setError(sent&&!definitiveRejection?"":network?copy.interrupted:e instanceof Error?e.message:t.error);
 if(definitiveRejection){setLockedId(null);attempt.current=null;try{sessionStorage.removeItem(recoveryKey)}catch{}setStep(1);router.refresh()}}finally{setBusy(false);setTransfer(null);submitting.current=false}
 }
 if(receipt || previous){
   // The other mode can still hold unsent files when this receipt is recovered.
   const preserveDraft=Boolean(mode?.otherDirty && modeLabel);
   const open=preserveDraft ? {target:"_blank",rel:"noopener noreferrer"} : {};
   return <>
     {preserveDraft && modeLabel && <RequestModes dirty={false} label={modeLabel} group
       locale={locale} countryId={country?.id} visaId={visa?.id}/>}
     {receipt ? <section className="group-wizard p36-group-receipt">
       <h2 role="status">{copy.groupReceived}</h2><p>{t.notice}</p>
       <div className="group-list">{receipt.map(r=><div className="group-receipt-row" key={r.applicationId}>
         <bdi>{r.reference}</bdi><Link className="booking-link" href={"/portal/applications/"+r.applicationId}
           {...open}>{t.open} {preserveDraft?"↗":"→"}</Link>
       </div>)}</div>
       <Link className="btn-primary" href="/portal/applications/groups" {...open}>{t.groups}{preserveDraft?" ↗":""}</Link>
     </section> : previous && <RequestRecovery<Receipt> group locale={locale} attempt={previous}
       read={readGroupReceipt} received={acceptReceipt}
       dismiss={()=>{try{sessionStorage.removeItem(recoveryKey)}catch{}setPrevious(null);setError("")}}/>}
   </>;
 }
 const rosterCopy={fr:{loaded:"Voyageurs repris du groupe précédent. Vérifiez les identités et choisissez le programme actuel.",unavailable:"Certains profils ne sont plus disponibles. Aucun voyageur n’a été importé. Sélectionnez les profils actuels.",history:"Retour aux groupes"},en:{loaded:"Travellers restored from the previous group. Review identities and select the current programme.",unavailable:"Some profiles are no longer available. No travellers were imported. Select current profiles.",history:"Back to groups"},ar:{loaded:"تم استرجاع مسافري المجموعة السابقة. راجع الهويات واختر البرنامج الحالي.",unavailable:"بعض الملفات الشخصية لم تعد متاحة. لم يتم استيراد أي مسافر. اختر الملفات الحالية.",history:"العودة إلى المجموعات"}}[locale];
 const prepared=members.filter(m=>complete(m)&&!duplicated(m)&&ready(m)).length;
 const groupModes=step===1&&modeLabel?<RequestModes dirty={dirty} disabled={freeze} label={modeLabel} group locale={locale} countryId={country?.id} visaId={visa?.id}/>:null;
 return <section className="group-wizard" data-programme={!!visa} dir={locale==="ar"?"rtl":"ltr"}>
 {step===1&&(initialRoster?.length||rosterUnavailable)?<p className="group-roster-notice" role="status">{rosterUnavailable?rosterCopy.unavailable:rosterCopy.loaded}</p>:null}
 {!visa&&groupModes}
 <div ref={rail} tabIndex={-1} className="sr-only">{step===1?t.stepTravel:t.review} · {prepared}/{members.length}</div>
 <div className="group-grid"><div className="group-main">
 {step===1?<><section className="group-destination">
   {country?<div className="booking-selected-country group-country-selected">
     <div className="p36-booking-name">{visa?<h2 className="p36-programme">{visa.name}</h2>:<span className="p36-booking-country"><CountryFlag iso={country.iso}/> {country.name}</span>}</div>
     <button type="button" className="btn-secondary" disabled={freeze} onClick={()=>programme("","")}>
       <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20 8H4l4-4M4 16h16l-4 4"/></svg>
       {{fr:"Changer",en:"Change",ar:"تغيير"}[locale]}
     </button>
   </div>:<><h2>{t.destination}</h2><><GroupChoice id="group-country" label={t.destination} placeholder={t.searchDestination} hideLabel empty={t.noMatches} value={countryId} options={countries.map(c=>({id:c.id,label:c.name,iso:c.iso}))} disabled={freeze} onChange={id=>{const c=countries.find(x=>x.id===id);programme(id,c?.visaTypes.length===1?c.visaTypes[0]!.id:"")}}/><div className="group-popular">{countries.filter(c=>["CN","AE","FR","TR"].includes((c.iso??"").toUpperCase())).map(c=><button type="button" className="btn-secondary" key={c.id} disabled={freeze} onClick={()=>programme(c.id,c.visaTypes.length===1?c.visaTypes[0]!.id:"")}><CountryFlag iso={c.iso}/>{c.name}</button>)}</div></></>}
   {country&&(!visa||country.visaTypes.length>1)?<GroupChoice id="group-programme" label={t.programmeLabel} placeholder={t.searchProgramme} empty={t.noMatches} value={visaId} options={country.visaTypes.map(v=>({id:v.id,label:v.name,detail:formatDZD(v.fee)+" · "+formatProcessingDays(v.minDays,v.maxDays,locale)+" · "+(requirementsByVisaType[v.id]??[]).filter(r=>r.required).length+" "+t.docs.toLocaleLowerCase(locale)}))} disabled={freeze} onChange={id=>programme(countryId,id)}/>:null}
 </section>
 {visa&&<>
 <div className="p36-who"><h2>{t.travellers}</h2>{groupModes}</div>
 <div className="group-actions p36-party-actions"><GroupTravellerPicker locale={locale} today={today} capacity={capacity} excluded={members.flatMap(m=>m.source?[m.source.id]:[])} disabled={freeze} onApply={applyProfiles}/><SavedGroupPicker locale={locale} profiles={savedProfiles} disabled={freeze} onLoad={loadSavedRoster}/><button type="button" className="btn-secondary" disabled={freeze||members.length>=GROUP_MAX} onClick={()=>{const key=nextKey.current++;setMembers(prev=>[...prev,blank(key,defaultNationality)]);setActive(key)}}>+ {t.add}</button></div>
 <div className="group-member-grid"><nav aria-label={t.travellers}>{members.map((m,i)=><button key={m.key} type="button" aria-label={(i+1)+" · "+(m.name||t.person)} aria-current={m.key===selected.key?"true":undefined} disabled={busy||locked||preparing!==null} onClick={()=>setActive(m.key)}><span className="group-index">{i+1}</span><span><strong>{m.name||t.person}</strong><small className={duplicated(m)?"booking-warning":complete(m)?"booking-success":""}>{duplicated(m)?t.duplicate:complete(m)?(requiredCount>0?filledCount(m)+"/"+requiredCount+" · "+t.docs:t.complete):t.missing}</small>{m.source&&visa?<small>{autoPlan(m.source.reusable,req.filter(r=>r.required).map(r=>r.documentTypeId),req.filter(r=>suppressed.current.has(m.key+":"+r.documentTypeId)).map(r=>r.documentTypeId)).length} {t.availableDocs}</small>:null}</span></button>)}</nav>
 <article className="group-person" key={selected.key}><div className="group-heading"><h3>{selected.name||t.person+" "+String(members.indexOf(selected)+1).padStart(2,"0")}</h3>{members.length>2?<button type="button" className="booking-link" disabled={freeze} onClick={()=>{if(!isBlank(selected)&&!window.confirm(t.removePerson))return;setMembers(prev=>prev.filter(x=>x.key!==selected.key));setActive(members.find(x=>x.key!==selected.key)!.key)}}>{t.remove}</button>:null}</div>
 {selected.source?<div className="group-heading"><small>{t.linked}</small><div className="group-actions"><a className="booking-link" href={"/portal/applicants/"+selected.source.id} target="_blank" rel="noopener noreferrer">{t.editProfile} ↗</a><button type="button" className="booking-link" disabled={freeze} onClick={()=>void refreshProfile(selected.key,selected.source!.id)}>{t.refreshProfile}</button><button type="button" className="booking-link" disabled={freeze} onClick={()=>{changeMember(selected.key,{source:null,files:{},passport:"",expiry:""});loaded.current=false}}>{t.detach}</button></div></div>:<TravellerLookup suggestions={mode?.suggestions.filter(p=>!members.some(m=>m.source?.id===p.id))} locale={locale} disabled={freeze} onChoose={s=>chooseProfile(selected.key,s)}/>}
 <div className="group-fields"><label>{t.name} *<input className="input" maxLength={200} dir="auto" autoComplete="off" value={selected.name} disabled={freeze||Boolean(selected.source)} onChange={e=>changeMember(selected.key,{name:e.target.value})}/></label><GroupChoice id={"group-nationality-"+selected.key} label={t.nationality+" *"} placeholder={t.searchNationality} empty={t.noMatches} value={selected.nationality} options={nationalities.map(n=>({id:n.code,label:n.label,detail:n.code}))} disabled={freeze||Boolean(selected.source)} onChange={id=>changeMember(selected.key,{nationality:id})}/><label>{t.passport} *<input className="input" maxLength={20} autoComplete="off" spellCheck={false} dir="ltr" autoCapitalize="characters" value={selected.passport} disabled={freeze||Boolean(selected.source)} onChange={e=>changeMember(selected.key,{passport:e.target.value})}/></label><div><label htmlFor={"group-expiry-"+selected.key}>{t.expiry} *</label><DatePicker key={selected.key+":"+(selected.source?.id??"manual")+":"+dateRevision} id={"group-expiry-"+selected.key} name={"groupExpiry"+selected.key} locale={locale} defaultValue={selected.expiry} todayValue={today} placeholder={locale==="fr"?"JJ/MM/AAAA":"DD/MM/YYYY"} min={minimumExpiry(today)??undefined} max="2100-12-31" displayDayFirst disabled={freeze||Boolean(selected.source)} invalid={Boolean(selected.expiry)&&expiryState(selected.expiry,today)!=="valid"} onValueChange={v=>{if(!changeMember(selected.key,{expiry:v}))setDateRevision(n=>n+1)}}/><small className={selected.expiry&&expiryState(selected.expiry,today)!=="valid"?"booking-warning":""}>{selected.expiry&&expiryState(selected.expiry,today)!=="valid"?gc.insufficient:t.dateHint}</small></div></div>
 {duplicated(selected)?<p role="alert" className="booking-warning">{t.duplicate}</p>:null}{members.some(m=>m.key!==selected.key&&(!complete(m)||duplicated(m)))?<button type="button" className="btn-secondary group-next-member" disabled={freeze} onClick={()=>setActive(members.find(m=>m.key!==selected.key&&(!complete(m)||duplicated(m)))!.key)}>{t.nextIncomplete} <span aria-hidden="true" className="directional">→</span></button>:null}
 </article></div>
 {complete(selected)&&!duplicated(selected)&&<>
 <style>{`
   .group-wizard .group-doc:focus,.group-wizard .group-file-picker:focus-within{outline:2px solid #215777;outline-offset:3px}
   .group-wizard .group-doc .group-file{flex-wrap:wrap;gap:8px}
   .group-wizard .group-doc .group-file-picker input.sr-only{display:block;position:absolute;inline-size:1px;block-size:1px;clip-path:inset(50%)}
   .group-wizard .group-doc .group-file bdi{overflow-wrap:anywhere}
   @media(pointer:coarse){.group-wizard .group-paste-hint{display:none}}
 `}</style>
 <div className="group-heading"><h2>{t.docs}</h2>
   {requiredCount>0&&<small role="status"><bdi>{members.filter(ready).length}/{members.length}</bdi> · {attachment.ready}</small>}
 </div>
 {req.length>0&&<small>{attachment.local} {attachment.limit}<span className="group-paste-hint"> {attachment.paste}</span></small>}
 {retrieving?<p role="status">{t.recover}</p>:failed&&!members.every(ready)?<div className="group-heading"><p role="status" className="booking-warning">{t.failed}</p><button type="button" className="booking-link" disabled={freeze} onClick={()=>{loaded.current=false;setRetrievalRevision(n=>n+1)}}>{rc.recover}</button></div>:null}{ownershipFailed?<div className="group-heading"><p role="alert" className="booking-warning">{rc.unavailable}</p><button type="button" className="booking-link" disabled={freeze} onClick={()=>{setOwnership(null);setOwnershipRevision(n=>n+1)}}>{rc.retry}</button></div>:null}
 {lastBatch&&lastBatch.after===members&&<div className="attachment-undo" role="status">
   <span>{req.find(r=>r.documentTypeId===lastBatch.type)?.name} · {lastBatch.shared?commonAction.shared:batchText.done} · <bdi>{lastBatch.count}</bdi></span>
   <button type="button" className="booking-link" disabled={freeze} onClick={()=>{
     for(const key of lastBatch.cleared)suppressed.current.delete(key);
     setMembers(lastBatch.before);setLastBatch(null);setError("");
   }}>{commonAction.undo}</button>
 </div>}
 {batch&&<BatchDialog locale={locale} members={members} batch={batch}
    label={req.find(r=>r.documentTypeId===batch.type)?.name??t.docs}
    apply={rows=>applyBatch(batch.type,rows)} close={()=>setBatch(null)} preview={setPreview}/>}
 {undo&&selected.key===undo.key&&<div className="attachment-undo" role="status">
   <span>{copy.remove} · <bdi>{undo.file.name}</bdi></span>
   <button type="button" className="booking-link" disabled={freeze} onClick={()=>{
     const restored=[...(selected.files[undo.type]??[])];
     restored.splice(undo.index,0,undo.file);setFile(undo.key,undo.type,restored);
   }}>{copy.undo}</button>
 </div>}
 <div className="group-document-grid p36-group-files"><div><div className="group-heading"><h3>{selected.name}</h3>{identityOK&&nextAttention?<button type="button" className="booking-link" disabled={freeze} onClick={()=>setActive(nextAttention.key)}>{t.nextIncomplete} <span aria-hidden="true" className="directional">→</span></button>:null}</div>{req.map(r=>{
   const id=r.documentTypeId,list=selected.files[id]??[],isShared=sharedDocumentCode(r.code);
   const context=selected.name+" · "+r.name;
   const available=isShared?0:members.filter(m=>!m.files[id]?.length).length;
   const sharedCount=isShared&&list.length?members.filter(m=>m.files[id]===list).length:0;
   const append=(incoming:FileList|null)=>{
     if(incoming?.length)setFile(selected.key,id,[...list,...Array.from(incoming)]);
   };
   return <article className="group-doc" data-attached={Boolean(list.length)} key={selected.key+":"+id} tabIndex={0} aria-label={context}
     aria-keyshortcuts="Control+V Meta+V" onPaste={e=>pasteIntoRow(e,append)}
     onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();append(e.dataTransfer.files)}}>
     <div className="group-heading">
       <div><strong>{r.name}</strong>
         <small>{isShared?sharedCount>1?copy.shared+" · "+sharedCount+"/"+members.length:copy.shareable:copy.individual}</small>
       </div>
       <small role="status">{list.length?attachment.added+" · "+list.length:r.required?t.required:t.optional}</small>
     </div>
     {list.map((file,i)=><div key={i} className="group-file">
       <span><bdi>{file.name}</bdi> · <bdi>{Math.ceil(file.size/1024)} {locale==="ar"?"ك.ب":locale==="fr"?"Ko":"KB"}</bdi>{retrieved.current.has(file)?<small>{t.reuse}</small>:null}{optimized.current.has(file)?<small>{preparedLabel(locale)}</small>:null}</span>
       <div className="group-actions">
         <button type="button" className="booking-link" aria-label={t.preview+" · "+context+" · "+file.name} onClick={()=>setPreview(file)}>{t.preview}</button>
         <label className="group-file-picker">
           <span>{attachment.replace}</span>
           <input className="sr-only" aria-label={attachment.replace+" · "+context+" · "+file.name} type="file"
             accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" disabled={freeze}
             onChange={e=>{
               const next=e.currentTarget.files?.[0];
               if(next)setFile(selected.key,id,list.map((current,n)=>n===i?next:current));
               e.currentTarget.value="";
             }}/>
         </label>
         <button type="button" className="booking-link" disabled={freeze} aria-label={t.remove+" · "+context+" · "+file.name}
           onClick={e=>{e.currentTarget.closest<HTMLElement>(".group-doc")?.focus({preventScroll:true});setFile(selected.key,id,list.filter((_,j)=>j!==i));setUndo({key:selected.key,type:id,file,index:i})}}>{t.remove}</button>
       </div>
     </div>)}
     <div className="group-batch-tools">
     {list.length<3&&<label className="group-file-picker">
       <span>{list.length?attachment.page:t.chooseFile}</span>
       <input className="sr-only" aria-label={(list.length?attachment.page:t.chooseFile)+" · "+context} type="file"
         accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" multiple disabled={freeze}
         onChange={e=>{
           if(e.currentTarget.files?.length)e.currentTarget.closest?.<HTMLElement>(".group-doc")?.focus({preventScroll:true});
           append(e.currentTarget.files);
           e.currentTarget.value="";
         }}/>
     </label>}
     {identityOK&&isShared&&members.every(m=>!m.files[id]?.length)&&<label className="group-file-picker group-batch-open">
       <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
         <circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6"/>
       </svg>
       {commonAction.add} · <bdi>{members.length}</bdi>
       <input type="file" className="sr-only" multiple disabled={freeze} accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
         aria-label={commonAction.add+" · "+members.length+" · "+r.name} onChange={e=>{
           const files=Array.from(e.currentTarget.files??[]);
           e.currentTarget.value="";
           if(!files.length)return;
           e.currentTarget.closest<HTMLElement>(".group-doc")?.focus({preventScroll:true});
           if(files.length>3){setBatchError({type:id,message:attachment.limit});return}
           void prepareSelection(id,files,readyFiles=>addToAll(r,readyFiles));
         }}/>
     </label>}
     {identityOK&&isShared&&list.length>0&&members.some(m=>!m.files[id]?.length)&&<button type="button" className="btn-secondary" disabled={freeze} onClick={()=>share(id,list)}>{t.shared}</button>}
     {identityOK&&available>=2&&<label className="group-file-picker group-batch-open">
       <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
         <circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6"/>
       </svg>
       {batchText.open}
       <input type="file" className="sr-only" multiple disabled={freeze} accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
         aria-label={batchText.open+" · "+r.name} onChange={e=>{
           const files=Array.from(e.currentTarget.files??[]);
           e.currentTarget.value="";
           if(!files.length||freeze)return;
           if(files.length>available){setBatchError({type:id,message:batchText.max+" "+available});return}
           void prepareSelection(id,files,readyFiles=>{
             for(const file of readyFiles){
               const issue=groupFileIssue([file]);
               if(issue){setBatchError({type:id,message:file.name+" · "+attachment[issue]});return}
             }
             setBatchError(null);setError("");setBatch({type:id,files:readyFiles});
           });
         }}/>
     </label>}
     </div>
     {preparing===id&&<p role="status">{preparingLabel(locale)}</p>}
     {batchError?.type===id&&<p role="alert" className="booking-warning">{batchError.message}</p>}
   </article>;
 })}</div></div>
 </>}</>}
 </>:<><h2>{t.review}</h2>{departure?<TravelTiming locale={locale} today={today} value={departure} programme={visa??null} onEdit={freeze?undefined:()=>setStep(1)}/>:null}{members.map(m=><article className="group-review-row" key={m.key}><div><strong>{m.name}</strong>{requiredCount>0&&<small className="group-review-state" data-state={memberState(m)}><bdi>{filledCount(m)}/{requiredCount}</bdi> · {rc[memberState(m)]}</small>}{!freeze?<button type="button" className="booking-link group-review-edit" onClick={()=>{setActive(m.key);setStep(1)}}>{rc.editDocs} <span aria-hidden="true" className="directional">→</span></button>:null}</div><bdi>{money(visa?groupMoney(visa.fee,1):null)}</bdi></article>)}<p>{rc.manual}</p><p>{t.notice}</p></>}
 </div>
 <aside className="group-summary p36-quote">
   {country&&<div className="p36-view"><ProgrammePhoto country={country}/><h2>{country.name}</h2></div>}
   {!visa?<p>{t.needsProgramme}</p>:<>
     <div className="booking-product">
       <h3>{members.length} {t.travellers.toLocaleLowerCase()}</h3>
       <div className="p36-party-progress" role="status">
         {members.map(member=><i key={member.key} data-ready={complete(member)&&!duplicated(member)&&ready(member)} />)}
         <bdi>{prepared} / {members.length}</bdi>
         <span className="sr-only">{attachment.ready}</span>
       </div>
       <span>{formatProcessingDays(visa.minDays,visa.maxDays,locale)}</span>
       {visa.description?.trim()&&<details><summary>{{fr:"Conditions",en:"Conditions",ar:"الشروط"}[locale]}</summary><ProgrammeTerms visa={visa} locale={locale}/></details>}
     </div>
     {step===1&&<TravelDeparture id="group-departure" locale={locale} today={today} value={departure} onChange={setDeparture} programme={visa??null} disabled={freeze}/>}
     <div className="booking-rule">
       <p className="booking-line"><span>{t.balance}</span><strong>{money(balance)}</strong></p>
       <p className="booking-line" data-warning={!enough}><span>{!enough?t.shortfall:t.after}</span>
         <strong>{money(total!==null&&balance!==null?Math.abs(balance-total):null)}</strong>
       </p>
       <p className="booking-line"><strong>{{fr:"Total",en:"Total",ar:"المجموع"}[locale]}<small>{members.length} × {formatDZD(visa.fee)}</small></strong>
         <strong className="booking-price"><bdi>{money(total)}</bdi></strong>
       </p>
     </div>
   </>}
   {total!==null&&balance!==null&&!enough?<p className="booking-warning" role="status">{t.insufficient}</p>:null}{total!==null&&balance!==null&&!enough?<div className="group-actions"><a className="btn-secondary" href="/portal/wallet#topup" target="_blank" rel="noopener noreferrer">{t.topup} ↗</a><button type="button" className="booking-link" disabled={freeze} onClick={()=>router.refresh()}>{t.refreshBalance}</button></div>:null}
    <footer className="group-footer">
   {step===3?<button type="button" className="btn-secondary" disabled={freeze} onClick={()=>setStep(1)}>{t.back}</button>:null}
   <small className="group-footer-guidance" role="status">{!visa?t.needsProgramme:departureInvalid?operationalCopy[locale].invalid:!identityOK?t.needsIdentity:!within?t.bounds:!members.every(ready)?t.needsDocs:!ownershipReady&&!ownershipFailed&&!retrieving?rc.busy:!enough?t.insufficient:""}</small>
   {step===1?<button type="button" className="btn-primary" disabled={freeze||!identityOK||!members.every(ready)||!within||!ownershipReady||conflict} onClick={()=>{if(!preparation.current)setStep(3)}}>{t.review} <span aria-hidden="true" className="directional">→</span></button>:lockedId&&!busy?
   <RequestRecovery<Receipt> group locale={locale} attempt={lockedId}
     read={id=>readGroupReceipt(id,members.length)} received={acceptReceipt}
     amount={money(total)} retry={identityOK&&members.every(ready)&&within&&enough&&ownershipReady&&!conflict?()=>void submit():undefined}/>:
   <div className="group-actions"><button className="btn-primary" disabled={busy||!identityOK||!members.every(ready)||!within||!enough||!ownershipReady||conflict} onClick={()=>void submit()}>{busy?t.busy:<>{interrupted?copy.again:t.submit} · <bdi>{money(total)}</bdi></>}</button></div>}</footer>
   {step===1&&mode&&visa&&country&&catalogueFingerprints[visa.id]&&<SavePreparation locale={locale} scope={mode.scope} priorId={mode.draftId}
   disabled={freeze||Boolean(batch)} otherDirty={mode.otherDirty} prepare={()=>({
     mode:"group",countryId,visaId,country:country.name,programme:visa.name,fingerprint:catalogueFingerprints[visa.id]!,
     people:members,departure,notes:"",owner:null,suppressed:Array.from(suppressed.current),reused:allFiles.filter(f=>retrieved.current.has(f)),batch:[],active
   })}/>}
 {step===1&&allFiles.length>0?<div className="group-budget"><span>{rc.files} <bdi>{allFiles.length}/{GROUP_FILES_MAX}</bdi></span><span>{rc.size} <bdi>{new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(totalBytes/1048576)}/{GROUP_BYTES_MAX/1048576} MiB</bdi></span></div>:null}<Link href="/portal/applications/groups" className="booking-link p36-group-history">{t.groupHistory} <span aria-hidden="true" className="directional">→</span></Link></aside></div>
 {preview?<GroupFilePreview file={preview} locale={locale} close={()=>setPreview(null)}/>:null}{transfer?<div className="group-transfer" role="status"><span>{transfer.confirm?copy.confirmGroup:copy.files+" · "+copy.received+" "+transfer.done+"/"+transfer.total}</span>{!transfer.confirm&&transfer.total>0?<progress value={transfer.done} max={transfer.total}/>:null}</div>:null}{conflict?<p role="alert" className="booking-warning">{t.conflict}</p>:null}{error?<p role="alert" className="booking-warning">{error}</p>:null}
 </section>
}

function GroupFilePreview({file,locale,close}:{file:File;locale:Locale;close:()=>void}) {
  const t=groupCopy[locale],ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(!ref.current?.open)ref.current?.showModal()},[]);
  return <dialog ref={ref} className="group-picker-dialog group-preview-dialog"
    onCancel={e=>{e.preventDefault();close()}} onClose={close} aria-label={t.preview}>
    <header className="group-heading">
      <strong><bdi>{file.name}</bdi></strong>
      <button type="button" className="btn-secondary" onClick={close}>{t.close}</button>
    </header>
    <DocumentCrashBoundary locale={locale}>
      <SafeDocumentPreview file={file} locale={locale}/>
    </DocumentCrashBoundary>
  </dialog>
}

function BatchDialog({locale,members,batch,label,apply,preview,close}:{
  locale:Locale;members:Member[];batch:Batch;label:string;apply:(rows:BatchRow[])=>string;
  preview:(file:File)=>void;close:()=>void;
}) {
  const copy=batchCopy[locale],t=groupCopy[locale];
  const ref=useRef<HTMLDialogElement>(null);
  const [rows,setRows]=useState<BatchRow[]>(()=>batch.files.map(file=>({file,owner:null})));
  const [error,setError]=useState("");
  const recipients=members.flatMap((m,i)=>m.files[batch.type]?.length?[]:[{key:m.key,label:(i+1)+". "+m.name}]);
  const matched=rows.filter(r=>r.owner!==null).length;
  useEffect(()=>{if(!ref.current?.open)ref.current?.showModal()},[]);
  function choose(index:number,owner:number|null){
    setError("");
    // Moving a selection clears the old assignment. Never swap two files implicitly.
    setRows(current=>current.map((row,i)=>i===index?{...row,owner}:row.owner===owner?{...row,owner:null}:row));
  }
  return <dialog className="group-batch" aria-label={label+" · "+copy.open} ref={ref} onClose={close}
    style={{"--recipients":recipients.length} as React.CSSProperties}>
    <header><h2>{label}</h2><p>{copy.hint}</p></header>
    <div className="group-batch-line group-batch-head" aria-hidden="true">
      <span>{copy.file}</span>{recipients.map(r=><span key={r.key}>{r.label}</span>)}
    </div>
    {rows.map(({file,owner},index)=>{
      const context=(index+1)+". "+file.name;
      return <div key={index} className="group-batch-line" role="group" aria-label={context}>
        <div>
          <strong><bdi>{file.name}</bdi></strong>
          <div><button type="button" className="booking-link" aria-label={t.preview+" · "+context}
            onClick={()=>preview(file)}>{t.preview}</button></div>
        </div>
        {recipients.map(r=><label key={r.key} className="group-batch-choice" data-checked={owner===r.key}>
          <input type="radio" name={"batch-owner-"+index} checked={owner===r.key}
            aria-label={r.label+" · "+context} onChange={()=>choose(index,r.key)}/>
        </label>)}
        <select className="group-batch-mobile" aria-label={copy.select+" · "+context} value={owner??""}
          onChange={e=>choose(index,Number(e.currentTarget.value)||null)}>
          <option value="">{copy.select}</option>
          {recipients.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
        </select>
      </div>;
    })}
    {error&&<p role="alert" className="booking-warning group-batch-notice">{error}</p>}
    <footer>
      <button type="button" className="booking-link" onClick={()=>ref.current?.close()}>{t.close}</button>
      <button type="button" className="btn-primary" disabled={matched!==rows.length}
        onClick={()=>{const issue=apply(rows);if(issue)setError(issue);else ref.current?.close()}}>
        {copy.confirm} <bdi aria-live="polite">{matched}/{rows.length}</bdi>
      </button>
    </footer>
  </dialog>;
}
