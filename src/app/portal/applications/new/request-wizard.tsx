"use client";
import {needsPreparation, prepareAgencyFiles, preparingLabel, preparedLabel, preparationMessage, uploadLimitLabel} from "@/lib/prepare-agency-upload";
import {attachmentOwner,failureState} from "./intake-state";
import {workflowCopy} from "./workflow-copy";
import {RequestRecovery} from "./request-recovery";
import {readReceiptOnce,requestTimeout} from "./receipt-recovery";
import {requestReceipt} from "./request-receipt";
import {ProgrammePhoto,ProgrammeTerms} from "./programme-details";
import {RequestModes,useRequestMode} from "./request-modes";
import {SavePreparation,discardDraft} from "./request-drafts";
import { CountryFlag } from "@/components/country-flag";
import { useAgencyPopover } from "@/components/agency-popover-controller";

/**
 * The 3-step visa request wizard — §12/§13/§14/§15.
 *
 *   1. DESTINATION  — a nationality-style searchable selector with a compact
 *      floating list (maximum six rows visible), plus popular quick picks.
 *      All active DZD destinations remain browseable by scroll or typing.
 *   2. DOCUMENTS    — requirement cards from the visa-type configuration,
 *      Up to 20 MiB per scan, with a final limit of 2 MiB per file.
 *   3. REVIEW       — VISA / APPLICANT / DOCUMENTS / PAYMENT SUMMARY, one
 *      explicit money action with the exact amount on the button.
 *
 * Nothing is persisted before the final confirmation, so abandoning the flow
 * can never leave a dossier behind.
 */

import { useMemo, useRef, useState, useEffect, useLayoutEffect } from "react";
import { assessTravelDeadline,algeriaToday } from "@/lib/travel-deadline";
import { operationalCopy } from "@/lib/operational-copy";
import { TravelDeparture,TravelTiming } from "./travel-departure";
import {hubCopy} from "@/lib/traveller-hub-copy";
import {DatePicker} from "@/app/portal/agency-calendar";
import {formatCivilDate} from "@/app/portal/civil-calendar";
import {minimumExpiry,expiryState,uuid,passportKey,identityMatches,sameDeclaredIdentity,validApplicationPassport,type TravellerSource} from "@/lib/traveller-hub-policy";
import {fetchTravellerFile,travellerFileReference} from "./traveller-file-fetch";
import {autoPlan,personalCode} from "@/lib/traveller-hub-policy";
import {TravellerReuse} from "./traveller-reuse";
import {TravellerLookup} from "./traveller-lookup";
import { PassportValidity, PassportValiditySummary, passportCopy, attachmentCopy, pasteIntoRow } from "./document-studio";
import { expiryAssessment } from "@/lib/document-intelligence";
import { runBoundedUploads } from "@/lib/bounded-upload";
import {DocumentCrashBoundary,SafeDocumentPreview,useSafeObjectUrl} from "./safe-document-preview";
import {observeClientUploadErrors,reportClientUploadError} from "@/lib/client-upload-errors";
import { reportUploadFailure,recoverUpload } from "@/lib/upload-recovery-browser";
import { compatibleMime } from "@/lib/upload-reliability";
import { fileNameProblem } from "@/lib/filename";
import { stagingReceiptKey,reusableStagingToken,type StagedReceipt } from "@/lib/request-upload-retry";
import { contentT } from "@/lib/i18n-content";
import { formatDZD, formatProcessingDays } from "@/lib/format";
import { readRequestResponse, requestFailureFeedback } from "@/lib/request-feedback";

export interface WizardVisaOption {
  id: string;
  countryId: string;
  name: string;
  categoryName: string;
  fee: string;
  currency: string;
  minDays: number;
  maxDays: number;
  description?: string | null;
}

export interface WizardCountry {
  id: string;
  name: string;
  iso?: string | null;
  visaTypes: WizardVisaOption[];
}

export interface WizardNationality {
  code: string;
  label: string;
}

export interface WizardRequirement {
  documentTypeId: string;
  name: string;
  code: string;
  required: boolean;
  notes: string | null;
}

export interface WizardLabels {
  stepChoose: string;
  stepUpload: string;
  stepPreview: string;
  destinationQuestion: string;
  destinationHint: string;
  searchDestination: string;
  noDestinationMatch: string;
  destinationsAvailable: string;
  popularDestinations: string;
  destination: string;
  change: string;
  chooseVisa: string;
  selectVisa: string;
  availableProgrammes: string;
  fee: string;
  processing: string;
  days: string;
  processingUnspecified: string;
  notes: string;
  notesPlaceholder: string;
  applicant: string;
  fullName: string;
  fullNamePlaceholder: string;
  nationality: string;
  next: string;
  back: string;
  required: string;
  optional: string;
  chooseFile: string;
  documents: string;
  reviewTitle: string;
  reviewSubtitle: string;
  walletBalance: string;
  balanceAfter: string;
  chargeNote: string;
  confirmSubmit: string;
  submitApplication: string;
  submitting: string;
  missingPrefix: string;
  summaryApplicant: string;
  summaryDocuments: string;
  noDocumentsRequired: string;
  validationChooseCountry: string;
  validationChooseVisa: string;
  validationApplicant: string;
  searchNationality: string;
  sectionVisa: string;
  programme: string;
  sectionApplicant: string;
  sectionPayment: string;
  insufficientTitle: string;
  requiredAmount: string;
  currentBalance: string;
  missingAmount: string;
  requestTopup: string;
  uploaded: string;
  remove: string;
}

interface Props {
  documentIntelligence?:boolean;
  travellerHub?:boolean;
  travellerSource?:TravellerSource|null;
  catalogueFingerprints?: Record<string,string>;
  today?:string;
  parallelStaging?: boolean;
  countries: WizardCountry[];
  nationalities: WizardNationality[];
  defaultNationality: string;
  requirementsByVisaType: Record<string, WizardRequirement[]>;
  walletBalance: string;
  walletCurrency: string;
  locale: "en" | "fr" | "ar";
  labels: WizardLabels;
  serverError: string | null;
  /** Destination preselected from the ?destination=<countryId> deep link. */
  initialCountryId?: string | null;
  initialVisaTypeId?: string | null;
  modeLabel?: string;
  recoveryKey: string;
  /** Deep link used by the insufficient-balance state. */
  topupPath?: string;
}

const POPULAR_COUNT = 6;

/** Accent-insensitive, case-insensitive destination matching (§13). */
function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function RequestWizard(props: Props) {
  const { labels: t } = props;
  const mode=useRequestMode();
  const draft=mode?.draft;
  const saved=draft?.people[0];
  const initialSource=saved?saved.source:(props.travellerSource??null);
  const [identityOpen,setIdentityOpen]=useState(false);
  const [notes,setNotes]=useState(draft?.notes??"");
  const [manual,setManual]=useState(Boolean(saved||initialSource));
  const copy=workflowCopy[props.locale];
  const initialCountryId=mode?.preset?.countryId??props.initialCountryId;
  const initialVisaId=mode?.preset?.visaId??props.initialVisaTypeId;
  const [previousAttempt,setPreviousAttempt]=useState<string|null>(null);
  const [recoveredReceipt,setRecoveredReceipt]=useState<string|null>(null);
  const [uncertain,setUncertain]=useState(false);
  const [interrupted,setInterrupted]=useState(false);
  const [checking,setChecking]=useState(false);
  const [undo,setUndo]=useState<{id:string; file:File; index:number}|null>(null);
  const [owner,setOwner]=useState<string|null>(draft?.owner??null);
  useEffect(()=>{
    try {
      const id=sessionStorage.getItem(props.recoveryKey);
      if(uuid(id)) setPreviousAttempt(id);
    } catch { /* Private browsing can disable session storage. */ }
  },[props.recoveryKey]);
  const [step, setStep] = useState(1);
  const [wizardDirection, setWizardDirection] = useState<"forward" | "back">("forward");
  const [countryId, setCountryId] = useState(() => {
    const initial = initialCountryId;
    return initial && props.countries.some((c) => c.id === initial) ? initial : "";
  });
  const [visaTypeId, setVisaTypeId] = useState(()=>props.countries.find(c=>c.id===initialCountryId)?.visaTypes.some(v=>v.id===initialVisaId)?initialVisaId??"":"");
  const [countrySearch, setCountrySearch] = useState("");
  const [programmeSearch,setProgrammeSearch]=useState("");
  // A valid choice from the home screen should never force another trip through the catalogue.
  const [showCatalogue,setShowCatalogue]=useState(!visaTypeId);
  const [nationalitySearch,setNationalitySearch]=useState("");
  const [nationalityOpen,setNationalityOpen]=useState(false);
  const nationalityRef=useRef<HTMLDivElement>(null);
  const nationalityTriggerRef=useRef<HTMLButtonElement>(null);
  const nationalitySearchRef=useRef<HTMLInputElement>(null);
  const [nationalityMenu,setNationalityMenu]=useState({above:false,listHeight:240});
  useAgencyPopover(nationalityRef,nationalityOpen,setNationalityOpen,nationalityTriggerRef);
  useEffect(()=>{
    if(!nationalityOpen)return;
    const measure=()=>{
      const trigger=nationalityTriggerRef.current;
      if(!trigger)return;
      const rect=trigger.getBoundingClientRect();
      const viewport=window.visualViewport;
      const top=viewport?.offsetTop??0;
      const bottom=top+(viewport?.height??window.innerHeight);
      const headerBottom=document.querySelector(".workspace-topbar")?.getBoundingClientRect().bottom??top;
      const below=bottom-rect.bottom-12;
      const above=rect.top-Math.max(top,headerBottom)-12;
      const opensAbove=below<320&&above>below;
      const listHeight=Math.max(64,Math.min(240,Math.floor((opensAbove?above:below)-72)));
      setNationalityMenu(previous=>previous.above===opensAbove&&previous.listHeight===listHeight?previous:{above:opensAbove,listHeight});
    };
    const onScroll=(event:Event)=>{if(event.target instanceof Node&&nationalityRef.current?.contains(event.target))return;measure();};
    measure();
    nationalitySearchRef.current?.focus({preventScroll:true});
    window.addEventListener("resize",measure);
    window.addEventListener("scroll",onScroll,true);
    window.visualViewport?.addEventListener("resize",measure);
    window.visualViewport?.addEventListener("scroll",measure);
    return()=>{window.removeEventListener("resize",measure);window.removeEventListener("scroll",onScroll,true);window.visualViewport?.removeEventListener("resize",measure);window.visualViewport?.removeEventListener("scroll",measure);};
  },[nationalityOpen]);
  const [batch,setBatch]=useState<File[]>(draft?.batch??[]);
  const [zoom,setZoom]=useState(false);
  const [programmeCategory,setProgrammeCategory]=useState("");
  const [programmeSort,setProgrammeSort]=useState<"catalogue"|"price"|"time">("catalogue");
  const [reviewFile,setReviewFile]=useState<File|null>(null);
  const reviewDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(!reviewFile)return;setZoom(false);try{if(reviewDialog.current&&!reviewDialog.current.open){if(typeof reviewDialog.current.showModal==="function")reviewDialog.current.showModal();else reviewDialog.current.setAttribute("open","");}}catch(error){reportClientUploadError(error);setReviewFile(null)}},[reviewFile]);
  useEffect(()=>observeClientUploadErrors(),[]);
  const [destinationOpen, setDestinationOpen] = useState(false);
  const destinationPickerRef = useRef<HTMLDivElement>(null);
  const destinationListRef = useRef<HTMLDivElement>(null);
  useAgencyPopover(destinationPickerRef,destinationOpen,setDestinationOpen);
  const [activeDestination,setActiveDestination]=useState(-1);
  const destinationChangeRef=useRef<HTMLButtonElement>(null);
  const keyboardSelectionRef=useRef(false);
  const [fileError, setFileError] = useState("");
  const [dragTarget, setDragTarget] = useState("");
  const [travellerSource,setTravellerSource]=useState(initialSource);
  const [pickerRevision,setPickerRevision]=useState(0);
  const [nameDraft,setNameDraft]=useState(saved?.name??initialSource?.name??"");
  const [passportDraft,setPassportDraft]=useState(saved?.passport??initialSource?.passport??"");
  const hubText=hubCopy[props.locale];
  const [departure,setDeparture]=useState(draft?.departure??"");
  const [passportExpiry,setPassportExpiry]=useState(saved?.expiry??initialSource?.expiry??"");
  // The directory can be enabled independently of optional document analysis.
  // A manual application still needs an editable expiry date in that configuration.
  const today = props.today ?? algeriaToday();
  const directoryExpiry = props.travellerHub && !props.documentIntelligence;
  const hubPassportBlocked=Boolean(props.travellerHub&&!validApplicationPassport(passportDraft,passportExpiry,today));
  const ops=operationalCopy[props.locale];
  const [nationalityDraft,setNationalityDraft]=useState(()=>saved?.nationality??(initialSource&&props.nationalities.some(n=>n.code===initialSource.nationality)?initialSource.nationality:initialSource?"":props.defaultNationality));
  // Controlled state is the single source of truth for the gate and the submitted payload.
  const applicantReady = Boolean(nameDraft.trim() && props.nationalities.some(n => n.code === nationalityDraft));
  const checkout = {
    fr:{heading:"Récapitulatif de votre demande",subtitle:"",selected:"pièces requises sélectionnées",selectedShort:"Sélectionné",check:"À vérifier",replace:"Remplacer",add:"Ajouter",previous:"Précédent",next:"Suivant",tourist:"Tourisme",destination:"Destination",missing:"Non sélectionné",attention:"Documents à vérifier",replaceAll:"Remplacer les fichiers",loading:"Chargement de l’aperçu…"},
    en:{heading:"Application summary",subtitle:"",selected:"required documents selected",selectedShort:"Selected",check:"Review",replace:"Replace",add:"Add",previous:"Previous",next:"Next",tourist:"Tourism",destination:"Destination",missing:"Not selected",attention:"Documents to review",replaceAll:"Replace files",loading:"Loading preview…"},
    ar:{heading:"ملخص الطلب",subtitle:"",selected:"وثائق إلزامية محددة",selectedShort:"محدد",check:"للمراجعة",replace:"استبدال",add:"إضافة",previous:"السابق",next:"التالي",tourist:"سياحة",destination:"الوجهة",missing:"غير محدد",attention:"وثائق للمراجعة",replaceAll:"استبدال الملفات",loading:"جارٍ تحميل المعاينة…"}
  }[props.locale];
  const ui = {
    fr:{title:"Nouvelle demande",reservation:"Votre demande",travel:"Voyageur",documents:"Documents",confirm:"Confirmation",suggestions:"Destinations suggérées",ready:"Prêt à vérifier",select:"Choisissez un programme",noDebit:"Aucun débit avant la confirmation.",estimate:"Solde estimé après confirmation",covered:"Votre solde couvre cette demande.",missing:"Montant manquant",drop:"Déposez votre document ici",browse:"Parcourir les fichiers",nextDoc:"Pièce suivante",review:"Vérifier le dossier",continue:"Préparer les documents",preview:"Aperçu",unavailable:"Aperçu indisponible pour ce format. Vérifiez le fichier sur votre appareil.",replace:"Changer de fichier",changeWarning:"Changer de programme supprimera les fichiers déjà sélectionnés. Continuer ?",invalid:"Format non accepté",duplicate:"Ce fichier est déjà sélectionné. Vérifiez la pièce choisie.",local:"Fichiers sur cet appareil jusqu’à la confirmation",empty:"À préparer",optional:"Facultatif",edit:"Modifier",download:"Ouvrir le fichier",payment:"Votre paiement",check:"Votre dossier est prêt à être vérifié",selected:"Pièce sélectionnée",working:"Délai indicatif",notes:"Instructions facultatives"},
    en:{title:"New application",reservation:"Your application",travel:"Traveller",documents:"Documents",confirm:"Confirmation",suggestions:"Suggested destinations",ready:"Ready to review",select:"Choose a programme",noDebit:"No charge until confirmation.",estimate:"Estimated balance after confirmation",covered:"Your balance covers this application.",missing:"Amount missing",drop:"Drop your document here",browse:"Browse files",nextDoc:"Next document",review:"Review application",continue:"Prepare documents",preview:"Preview",unavailable:"Preview unavailable for this format. Check the file on your device.",replace:"Change file",changeWarning:"Changing the programme removes the selected files. Continue?",invalid:"Unsupported format",duplicate:"This file is already selected. Check the chosen document.",local:"Files stay on this device until confirmation",empty:"To prepare",optional:"Optional",edit:"Edit",download:"Open file",payment:"Your payment",check:"Your application is ready to review",selected:"Document selected",working:"Estimated processing time",notes:"Optional instructions"},
    ar:{title:"طلب جديد",reservation:"طلبكم",travel:"المسافر",documents:"الوثائق",confirm:"التأكيد",suggestions:"الوجهات المقترحة",ready:"جاهز للمراجعة",select:"اختاروا برنامجاً",noDebit:"لا خصم قبل التأكيد.",estimate:"الرصيد المتوقع بعد التأكيد",covered:"رصيدكم يغطي هذا الطلب.",missing:"المبلغ الناقص",drop:"أفلتوا الوثيقة هنا",browse:"تصفح الملفات",nextDoc:"الوثيقة التالية",review:"مراجعة الطلب",continue:"تحضير الوثائق",preview:"معاينة",unavailable:"المعاينة غير متاحة لهذا التنسيق. تحققوا من الملف على جهازكم.",replace:"تغيير الملف",changeWarning:"سيؤدي تغيير البرنامج إلى حذف الملفات المحددة. هل تريدون المتابعة؟",invalid:"تنسيق غير مدعوم",duplicate:"هذا الملف محدد مسبقاً. تحققوا من الوثيقة المختارة.",local:"تبقى الملفات على الجهاز حتى التأكيد",empty:"للتحضير",optional:"اختياري",edit:"تعديل",download:"فتح الملف",payment:"الدفع",check:"طلبكم جاهز للمراجعة",selected:"وثيقة محددة",working:"مدة المعالجة التقديرية",notes:"تعليمات اختيارية"}
  }[props.locale];
  const ux={
    fr:{search:"Rechercher un programme",all:"Toutes les catégories",catalogue:"Ordre du catalogue",price:"Prix croissant",time:"Délai le plus court",programmes:"programmes",noMatch:"Aucun programme ne correspond.",reset:"Effacer les filtres",start:"Choisissez votre destination",hint:"Comparez les programmes, délais et pièces nécessaires.",traveller:"Votre voyageur",full:"Agrandir",close:"Fermer",local:"Les fichiers seront envoyés à la confirmation.",payment:"Montant à débiter"},
    en:{search:"Search programmes",all:"All categories",catalogue:"Catalogue order",price:"Lowest price",time:"Shortest processing time",programmes:"programmes",noMatch:"No matching programmes.",reset:"Clear filters",start:"Choose your destination",hint:"Compare programmes, processing times and required documents.",traveller:"Your traveller",full:"Enlarge",close:"Close",local:"Files will be sent when you confirm.",payment:"Amount to charge"},
    ar:{search:"ابحثوا عن برنامج",all:"كل الفئات",catalogue:"ترتيب القائمة",price:"السعر الأقل",time:"أقصر مدة معالجة",programmes:"برامج",noMatch:"لا توجد برامج مطابقة.",reset:"مسح الفلاتر",start:"اختاروا وجهتكم",hint:"قارنوا البرامج والمدد والوثائق المطلوبة.",traveller:"المسافر",full:"تكبير",close:"إغلاق",local:"ستُرسَل الملفات عند تأكيد الطلب.",payment:"المبلغ المراد خصمه"}
  }[props.locale];
  const assist={
    fr:{nationality:"Rechercher une nationalité",batch:"Ajouter plusieurs fichiers",batchHint:"Sélectionnez une pièce puis attribuez-lui le fichier correspondant.",assign:"Attribuer",unassigned:"Fichiers à attribuer",fit:"Ajuster",leave:"Quitter cette demande sans l’enregistrer ?",noNationality:"Aucun résultat.",ready:"Toutes les pièces obligatoires sont sélectionnées.",download:"Ouvrir le fichier"},
    en:{nationality:"Search nationality",batch:"Add multiple files",batchHint:"Select a requirement and assign the matching file.",assign:"Assign",unassigned:"Unassigned files",fit:"Fit",leave:"Leave this application without saving?",noNationality:"No results.",ready:"All required documents are selected.",download:"Open file"},
    ar:{nationality:"البحث عن الجنسية",batch:"إضافة عدة ملفات",batchHint:"اختاروا الوثيقة ثم خصصوا الملف المناسب.",assign:"تخصيص",unassigned:"ملفات غير مخصصة",fit:"ملاءمة",leave:"مغادرة الطلب دون حفظ؟",noNationality:"لا نتائج.",ready:"تم تحديد جميع الوثائق الإلزامية.",download:"فتح الملف"}
  }[props.locale];
  const [files, setFiles] = useState<Record<string, File[]>>(saved?.files??{});
  const autoAttempt=useRef("");const autoSuppress=useRef(new Set<string>(draft?.suppressed));const [autoBusy,setAutoBusy]=useState(false);const [autoFailed,setAutoFailed]=useState(false);
  const [retrievalRevision,retryRetrieval]=useState(0);
  const attachment=attachmentCopy[props.locale];
  const identity=attachmentOwner(nameDraft,nationalityDraft,passportDraft,passportExpiry);
  const hasFiles=batch.length>0||Object.values(files).some(list=>list.length);
  const checkOwner=hasFiles&&owner!==null&&owner!==identity;
  const reused=useRef(new WeakSet<File>(draft?.reused));
  const sourceMatches=Boolean(travellerSource&&identityMatches({name:nameDraft,nationality:nationalityDraft,passport:passportDraft,expiry:passportExpiry},travellerSource));
  const profileMismatch=Boolean(travellerSource&&!sameDeclaredIdentity({name:nameDraft,nationality:nationalityDraft,passport:passportDraft,expiry:passportExpiry},travellerSource));
  function clearReused(){setUndo(null);autoSuppress.current.clear();autoAttempt.current="";if(Object.values(files).some(list=>list.some(f=>reused.current.has(f)))){setFiles(prev=>Object.fromEntries(Object.entries(prev).map(([id,list])=>[id,list.filter(f=>!reused.current.has(f))])));setFileError(hubText.reuseChanged)}}
  function requiredCountLabel(count:number){
    const label={fr:count===1?"pièce requise":"pièces requises",en:count===1?"required document":"required documents",ar:"وثائق مطلوبة"}[props.locale];
    return count+" "+label;
  }
  const [sending, setPending] = useState(false);
  const [preparing, setPreparing] = useState<string|null>(null);
  const preparation = useRef<{stale:boolean}|null>(null);
  const optimized = useRef(new WeakSet<File>());
  const pending = sending || preparing !== null;
  // A late result must never cross a change of traveller, draft, programme or slot.
  useLayoutEffect(()=>()=>{
    if(preparation.current) preparation.current.stale=true;
  }, [identity, travellerSource, visaTypeId, countryId, step, files, batch, mode?.draftId, props.recoveryKey]);
  const submittingRef = useRef(false);
  const leavingAfterSuccess = useRef(false);
  const [dirty, setDirty] = useState(Boolean(draft));
  useEffect(() => {
    if (!dirty && !pending && !mode?.otherDirty) return;
    const protect = (event: BeforeUnloadEvent) => {
      if (leavingAfterSuccess.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty,pending,mode?.otherDirty]);
  useEffect(()=>{
    if(!dirty&&!pending&&!mode?.otherDirty)return;
    const guard=(e:MouseEvent)=>{if(leavingAfterSuccess.current||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const a=(e.target instanceof Element?e.target.closest("a[href]"):null) as HTMLAnchorElement|null;if(!a||a.target==="_blank"||a.download||a.origin!==location.origin||(a.pathname===location.pathname&&a.search===location.search))return;if(pending||!window.confirm(assist.leave)){e.preventDefault();e.stopPropagation();}};
    document.addEventListener("click",guard,true);return()=>document.removeEventListener("click",guard,true);
  },[dirty,pending,mode?.otherDirty,assist.leave]);
  const [transferItems,setTransferItems]=useState<Record<string,number>>({});
  const [transfer, setTransfer] = useState<{done:number;total:number;phase:"files"|"confirm"} | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const stepHeadingRef = useRef<HTMLDivElement>(null);
  const previousStep = useRef(1);
  const progressCopy = { ...copy, notice:({fr:"Gardez cette page ouverte jusqu’à la confirmation.",en:"Keep this page open until confirmation.",ar:"أبقوا هذه الصفحة مفتوحة حتى التأكيد."})[props.locale] };
  const [clientError, setClientError] = useState("");
  const [catalogueRecovery, setCatalogueRecovery] = useState(false);
  const [sessionRecovery, setSessionRecovery] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const stagingReceipts=useRef(new Map<string,StagedReceipt>());
  const formRef = useRef<HTMLFormElement>(null);

  const country = useMemo(() => props.countries.find((c) => c.id === countryId) ?? null, [props.countries, countryId]);
  useEffect(()=>{if(countryId&&keyboardSelectionRef.current){keyboardSelectionRef.current=false;destinationChangeRef.current?.focus();}},[countryId]);
  const visa = useMemo(() => country?.visaTypes.find((v) => v.id === visaTypeId) ?? null, [country, visaTypeId]);
  const categories=useMemo(()=>Array.from(new Set((country?.visaTypes??[]).map(v=>v.categoryName).filter(Boolean))),[country]);
  const visibleProgrammes=useMemo(()=>{
    const q=normalize(programmeSearch);
    const list=(country?.visaTypes??[]).filter(v=>(!programmeCategory||v.categoryName===programmeCategory)&&(!q||normalize([v.name,v.categoryName,v.description??"",v.fee].join(" ")).includes(q)));
    if(programmeSort==="price")list.sort((a,b)=>Number(a.fee)-Number(b.fee));
    if(programmeSort==="time")list.sort((a,b)=>(a.maxDays>0?a.maxDays:Infinity)-(b.maxDays>0?b.maxDays:Infinity));
    return list;
  },[country,programmeSearch,programmeCategory,programmeSort]);
  const deadline=assessTravelDeadline(departure,props.today??algeriaToday(),visa?.minDays??0,visa?.maxDays??0);
  const expectedCatalogue=props.catalogueFingerprints?.[visaTypeId];
  const requirements = useMemo(() => (visaTypeId ? (props.requirementsByVisaType[visaTypeId] ?? []) : []), [props.requirementsByVisaType, visaTypeId]);

  useEffect(()=>{
    if(step!==1||checkOwner||!props.travellerHub||!sourceMatches||!travellerSource||!visaTypeId)return;
    const key=travellerSource.id+":"+visaTypeId;if(autoAttempt.current===key)return;autoAttempt.current=key;
    const chosen=autoPlan(travellerSource.reusable,requirements.filter(r=>r.required).map(r=>r.documentTypeId),[...autoSuppress.current,...Object.keys(files).filter(k=>files[k]?.length)]);
    if(!chosen.length){setAutoBusy(false);setAutoFailed(false);return;}setOwner(identity);const c=new AbortController();setAutoBusy(true);setAutoFailed(false);
    void (async()=>{let failed=false;for(const d of chosen){if(c.signal.aborted)break;try{const file=await fetchTravellerFile(travellerSource.id,visaTypeId,d,c.signal);if(c.signal.aborted)break;reused.current.add(file);setFiles(prev=>prev[d.typeId]?.length||autoSuppress.current.has(d.typeId)?prev:{...prev,[d.typeId]:[file]})}catch{if(!c.signal.aborted)failed=true}}if(!c.signal.aborted){setAutoFailed(failed);setAutoBusy(false);setDirty(true)}})();
    return()=>{c.abort();autoAttempt.current="";setAutoBusy(false)};
  },[step,checkOwner,props.travellerHub,sourceMatches,travellerSource,visaTypeId,requirements,retrievalRevision]);
  const guardText=passportCopy[props.locale];
  const expiry=expiryAssessment(passportExpiry,props.today??algeriaToday(),departure);
  const hubIssue = passportDraft.trim()&&!passportKey(passportDraft)
    ? hubText.badPassport
    : !passportExpiry ? guardText.missing
    : expiryState(passportExpiry,today)==="unknown" ? guardText.invalid : guardText.insufficient;
  const expiryBlocked=Boolean(props.documentIntelligence&&expiry.state!=="valid");
  const requiredDocs=requirements.filter(r=>r.required);
  const completedDocs=requiredDocs.filter(r=>(files[r.documentTypeId]??[]).length>0).length;
  const intake = {
    fr: { attached:"Ajouté", count:"Pièces obligatoires ajoutées", page:"Ajouter une page", destination:"Associer à…", batch:"Associez chaque fichier à une pièce.", agent:"Après l’envoi, votre dossier sera examiné par ESSAFARIA.", details:"Gérer", summary:"Voir le récapitulatif", reused:"Depuis le profil" },
    en: { attached:"Added", count:"Required documents added", page:"Add a page", destination:"Assign to…", batch:"Assign each file to a document.", agent:"ESSAFARIA will review your application after submission.", details:"Manage", summary:"View summary", reused:"From profile" },
    ar: { attached:"تمت الإضافة", count:"الوثائق المطلوبة المضافة", page:"إضافة صفحة", destination:"إرفاق بـ…", batch:"اربطوا كل ملف بوثيقته.", agent:"سيراجع فريق أسفارية الطلب بعد إرساله.", details:"إدارة", summary:"عرض الملخص", reused:"من الملف الشخصي" }
  }[props.locale];
  const checkoutFiles=requirements.flatMap(r=>files[r.documentTypeId]??[]);
  const checkoutFileIndex=reviewFile?checkoutFiles.indexOf(reviewFile):-1;
  const checkoutCategory=/^(tourist|tourism|tourisme|touristique|سياحة)$/i.test(visa?.categoryName.trim()??"")?checkout.tourist:visa?.categoryName;
  const genericProgramme=Boolean(visa&&country&&[normalize(country.name),normalize("Visa "+country.name),normalize(country.name+" Visa"),normalize("تأشيرة "+country.name)].includes(normalize(visa.name)));

  function chooseTraveller(source:TravellerSource){if(pending||step!==1)return false;if(hasFiles&&!window.confirm(hubText.selectWarning))return false;setUndo(null);setOwner(null);autoSuppress.current.clear();autoAttempt.current="";setAutoFailed(false);setFiles({});setBatch([]);setDragTarget("");setFileError("");setClientError("");setTravellerSource(source);setIdentityOpen(false);setManual(true);setNameDraft(source.name);setNationalityDraft(props.nationalities.some(n=>n.code===source.nationality)?source.nationality:"");setPassportDraft(source.passport);setPassportExpiry(source.expiry);setPickerRevision(n=>n+1);setDirty(true);return true;}
  function clearForProgrammeChange(){if(hasFiles&&!window.confirm(ui.changeWarning))return false;setUndo(null);autoSuppress.current.clear();autoAttempt.current="";setAutoFailed(false);setFiles({});setBatch([]);setDragTarget("");setFileError("");return true;}
  function changeProgramme(id:string){if(id===visaTypeId){setShowCatalogue(false);return;}if(!props.travellerHub){if(!clearForProgrammeChange())return;setVisaTypeId(id);setShowCatalogue(false);setDirty(true);return;}const next=props.requirementsByVisaType[id]??[];const compatible=new Set(next.filter(r=>requirements.some(old=>old.documentTypeId===r.documentTypeId)&&personalCode(r.code)).map(r=>r.documentTypeId));const retained=Object.fromEntries(Object.entries(files).filter(([k])=>compatible.has(k)));if((Object.keys(files).some(k=>files[k]?.length&&!compatible.has(k))||batch.length)&&!window.confirm(ui.changeWarning))return;autoSuppress.current.clear();autoAttempt.current="";setAutoFailed(false);setFiles(retained);setShowCatalogue(false);setUndo(null);setBatch([]);setDragTarget("");setFileError("");setVisaTypeId(id);setDirty(true);}
  function editStep(n:number){if(submittingRef.current||pending||uncertain||n>=step)return;setUndo(null);setInterrupted(false);setClientError("");setWizardDirection("back");setStep(1);
    if(n===2)requestAnimationFrame(()=>formRef.current?.querySelector<HTMLElement>(".booking-docs")?.focus());}
  // All destinations with a bookable programme remain visible without typing.
  const availableDestinations = useMemo(() =>
    props.countries.filter((c) => c.visaTypes.length > 0),
    [props.countries],
  );

  const suggestions = useMemo(() => {
    const q = normalize(countrySearch);
    if (!q) return availableDestinations;
    return availableDestinations.filter((c) =>
      normalize(c.name).includes(q) ||
      c.visaTypes.some((v) => normalize(v.name).includes(q)),
    );
  }, [availableDestinations, countrySearch]);

  const popularDestinations = useMemo(() =>
    [...availableDestinations]
      .sort((a, b) => b.visaTypes.length - a.visaTypes.length)
      .slice(0, POPULAR_COUNT),
    [availableDestinations],
  );

  // An outside click closes the floating list without changing the selected destination.
  useEffect(() => {
    if (!destinationOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!destinationPickerRef.current?.contains(event.target as Node)) {
        setDestinationOpen(false);
        setActiveDestination(-1);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [destinationOpen]);

  useEffect(() => {
    if (!destinationOpen || activeDestination < 0) return;
    destinationListRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[activeDestination]
      ?.scrollIntoView({ block: "nearest" });
  }, [destinationOpen, activeDestination]);

  function chooseDestination(selected: WizardCountry, keyboard = false) {
    keyboardSelectionRef.current = keyboard;
    setProgrammeSearch("");setProgrammeCategory("");setProgrammeSort("catalogue");
    setShowCatalogue(true);
    setCountryId(selected.id);
    setDirty(true);
    setCountrySearch("");
    setActiveDestination(-1);
    setDestinationOpen(false);
    setVisaTypeId(selected.visaTypes.length===1 ? selected.visaTypes[0]!.id : "");
  }

  // Auto-select when the chosen destination has exactly one programme.
  useEffect(() => {
    if (country && country.visaTypes.length === 1) {
      const only = country.visaTypes[0];
      if (only && visaTypeId !== only.id) setVisaTypeId(only.id);
    }
  }, [country, visaTypeId]);

  function validateStep(n: number): boolean {
    setClientError("");
    if (n === 1) {
      if (!countryId) {
        setClientError(t.validationChooseCountry);
        return false;
      }
      if (!visa) {
        setClientError(t.validationChooseVisa);
        return false;
      }
      if(deadline.state==="invalid"){setClientError(ops.invalid);return false;}
      if(hubPassportBlocked){setClientError(hubIssue);return false;}if(profileMismatch){setClientError(hubText.profileChanged);return false;}
      if(expiryBlocked){setClientError(expiry.state==="missing"?guardText.missing:expiry.state==="invalid"?guardText.invalid:guardText.block);return false;}
      if (!applicantReady) {
        setClientError(t.validationApplicant);
        return false;
      }
    }
    if (n === 2) {
      if(batch.length){setClientError(intake.batch);return false;}
      if(autoBusy)return false;
      for (const r of requirements) {
        if (r.required && (files[r.documentTypeId] ?? []).length === 0) {
          setClientError(`${t.missingPrefix} · ${r.name}`);
          return false;
        }
      }
    }
    return true;
  }

  useEffect(() => {
    if (previousStep.current === step) return;
    if(previousStep.current>1)setFileError("");
    previousStep.current = step;
    stepHeadingRef.current?.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:"instant"});
  }, [step]);

  useEffect(() => {
    if (!clientError || pending) return;
    feedbackRef.current?.focus({preventScroll:true});
    feedbackRef.current?.scrollIntoView({block:"nearest",behavior:"instant"});
  }, [clientError,pending]);

  function goNext() {
    if (preparation.current || submittingRef.current || checkOwner || !validateStep(1) || !validateStep(2)) return;
    setOwner(identity);setUndo(null);setInterrupted(false);
    setDirty(true);
    setWizardDirection("forward");
    setStep(3);
  }

  function goBack() {
    if (preparation.current||submittingRef.current||uncertain) return;
    setUndo(null);setInterrupted(false);setClientError("");
    setWizardDirection("back");
    setStep(1);
  }

  function onFileChange(documentTypeId: string, list: FileList | File[] | null, onAccepted?:()=>void): boolean {
    try{
    if (!list || preparation.current || autoBusy || checkOwner || submittingRef.current || pending || uncertain) return false;
    const incoming = Array.from(list);
    const kept=files[documentTypeId]?.length?" "+attachment.kept:"";
    if(!incoming.length)return false;
    const invalid=incoming.find(f=>!(/\.(pdf|jpe?g|png|webp|docx?)$/i.test(f.name))||f.size===0);
    if(invalid){reportUploadFailure("selection",invalid.size===0?"EMPTY_FILE":"UNSUPPORTED_TYPE",invalid);setFileError(ui.invalid+" ("+invalid.name+")"+kept);return false;}
    const invalidName=incoming.find(f=>fileNameProblem(f.name));
    if(invalidName){reportUploadFailure("selection","INVALID_FILENAME",invalidName);setFileError(ui.invalid+" ("+invalidName.name+")"+kept);return false;}
    if(incoming.length>3){reportUploadFailure("selection","SLOT_LIMIT",incoming[3]);setFileError(attachment.limit+kept);return false;}
    function commit(selection: File[]) {
      setFileError("");
      setDirty(true);
      setOwner(identity);setUndo(null);setInterrupted(false);
      setFiles(prev => ({ ...prev, [documentTypeId]: selection }));
      setClientError("");
      onAccepted?.();
    }
    if (!needsPreparation(incoming)) {
      commit(incoming);
      return true;
    }
    const job={stale:false};
    preparation.current=job;
    setPreparing(documentTypeId);
    setFileError("");
    void prepareAgencyFiles(incoming).then(ready=>{
      if(job.stale || submittingRef.current)return;
      ready.forEach((file,i)=>{if(file!==incoming[i])optimized.current.add(file)});
      commit(ready);
    }).catch(error=>{
      if(!job.stale)setFileError(preparationMessage(error,props.locale)+kept);
    }).finally(()=>{
      preparation.current=null;
      setPreparing(null);
    });
    // Synchronous callers must not treat a pending selection as accepted.
    return false;
    }catch(error){reportClientUploadError(error);setFileError({fr:"Sélection impossible. Vos fichiers précédents sont conservés. Réessayez.",en:"Selection failed. Existing files are retained. Try again.",ar:"تعذر تحديد الملف. تم الاحتفاظ بالملفات السابقة. أعيدوا المحاولة."}[props.locale]);return false;}
  }

  function removeFile(documentTypeId: string, index: number) {
    setFileError(""); setClientError("");
    const removed=files[documentTypeId]?.[index];
    if (removed) setUndo({id:documentTypeId,index,file:removed});
    autoSuppress.current.add(documentTypeId);
    setFiles((prev) => ({ ...prev, [documentTypeId]: (prev[documentTypeId] ?? []).filter((_, i) => i !== index) }));
  }

  const preflightText = {
    fr:{checking:"Vérification du tarif et du solde…",unavailable:"La vérification n’a pas abouti. Réessayez avant de soumettre.",retry:"Réessayer",changed:"Ce programme ou son tarif a changé. Actualisez le catalogue avant de confirmer. Les fichiers sélectionnés seront à ajouter de nouveau.",refresh:"Actualiser le catalogue",duplicate:"Un dossier actif similaire existe pour ce nom, cette nationalité et ce programme. Vérifiez avant de soumettre ; il peut s’agir d’un homonyme.",checked:"Tarif et solde vérifiés."},
    en:{checking:"Checking price and balance…",unavailable:"The check could not be completed. Try again before submitting.",retry:"Retry",changed:"This programme or its price has changed. Refresh the catalogue before confirming. Selected files will need to be added again.",refresh:"Refresh catalogue",duplicate:"A similar active application exists for this name, nationality and programme. Check before submitting; it may be a different person with the same name.",checked:"Price and balance checked."},
    ar:{checking:"جارٍ التحقق من السعر والرصيد…",unavailable:"تعذر إتمام التحقق. أعيدوا المحاولة قبل الإرسال.",retry:"إعادة المحاولة",changed:"تغير هذا البرنامج أو سعره. حدّثوا القائمة قبل التأكيد. ستحتاجون إلى إضافة الملفات مجدداً.",refresh:"تحديث القائمة",duplicate:"يوجد طلب نشط مشابه بالاسم والجنسية والبرنامج نفسه. تحققوا قبل الإرسال، فقد يكون شخصاً آخر بالاسم نفسه.",checked:"تم التحقق من السعر والرصيد."}
  }[props.locale];
  type PreflightResponse = {fee:string|null;balance:string;possibleDuplicate:boolean;catalogueChanged?:boolean;similarApplicationId?:string|null};
  type ReviewCheck = { key:string; status:"checking"|"unavailable" } | ({key:string;status:"ready"} & PreflightResponse);
  const [preflight,setPreflight]=useState<ReviewCheck|null>(null);
  const [preflightRetry,setPreflightRetry]=useState(0);
  const preflightKey=JSON.stringify([countryId,visaTypeId,nameDraft.trim(),nationalityDraft,visa?.fee,expectedCatalogue]);
  useEffect(()=>{
    if(step!==3||!visaTypeId||!countryId)return;
    let current=true;
    const controller=new AbortController();
    const deadline=window.setTimeout(()=>controller.abort(),12000);
    setPreflight({key:preflightKey,status:"checking"});
    void (async()=>{
      try{
        const response=await fetch("/api/agency/requests",{method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,body:JSON.stringify({action:"preflight",countryId,visaTypeId,fullName:nameDraft.trim(),nationality:nationalityDraft,expectedCatalogue})});
        const data=await readRequestResponse<PreflightResponse>(response,props.locale);
        if(!data||typeof data.balance!=="string"||!Number.isFinite(Number(data.balance))||!(data.fee===null||typeof data.fee==="string")||typeof data.possibleDuplicate!=="boolean"||(expectedCatalogue&&typeof data.catalogueChanged!=="boolean"))throw Error("Invalid review data");
        if(current)setPreflight({key:preflightKey,status:"ready",...data});
      }catch{if(current)setPreflight({key:preflightKey,status:"unavailable"})}
      finally{window.clearTimeout(deadline)}
    })();
    return()=>{current=false;window.clearTimeout(deadline);controller.abort()};
  },[step,preflightKey,preflightRetry,countryId,visaTypeId,nameDraft,nationalityDraft,props.locale,expectedCatalogue]);
  const reviewCheck=step===3&&preflight?.key===preflightKey?preflight:null;
  const quoteChanged=reviewCheck?.status==="ready"&&(reviewCheck.catalogueChanged===true||reviewCheck.fee===null||Number(reviewCheck.fee)!==Number(visa?.fee));
  const reviewReady=reviewCheck?.status==="ready"&&!quoteChanged;
  const displayedBalance=reviewCheck?.status==="ready"?reviewCheck.balance:props.walletBalance;
  const feeNumber = visa ? Number(visa.fee) : 0;
  const balanceNumber = Number(displayedBalance);
  const afterNum = balanceNumber - feeNumber;
  const canAfford = visa ? afterNum >= 0 : false;
  const missing = canAfford ? 0 : Math.max(0, feeNumber - balanceNumber);
  const topupHref = `${props.topupPath ?? "/portal/wallet"}#topup`;

  // One explanation for each disabled action; no additional network or persistence.
  const guidance = {
    fr:{choose:"Choisissez une destination et un programme.",identity:"Renseignez le nom et la nationalité du voyageur.",reuse:"Récupération des documents du voyageur…",ready:"Vous pouvez confirmer votre demande.",readyNext:"Vous pouvez passer à l’étape suivante.",balance:"Rechargez le portefeuille dans le nouvel onglet, puis actualisez le solde ici.",session:"Reconnectez-vous pour reprendre une nouvelle demande.",progress:"Vérification avant confirmation",fix:"Corriger",refresh:"Actualiser",remaining:"À compléter",keep:"Les informations et les fichiers restent dans cette page tant qu’elle est ouverte.",editFiles:"Revoir les documents"},
    en:{choose:"Choose a destination and programme.",identity:"Enter the traveller’s name and nationality.",reuse:"Retrieving traveller documents…",ready:"You can confirm your application.",readyNext:"You can continue to the next step.",balance:"Top up your wallet in the new tab, then refresh your balance here.",session:"Sign in again to start a new application.",progress:"Checks before confirmation",fix:"Correct",refresh:"Refresh",remaining:"To complete",keep:"Information and files stay on this page while it remains open.",editFiles:"Review documents"},
    ar:{choose:"اختاروا وجهة وبرنامجاً.",identity:"أدخلوا اسم المسافر وجنسيته.",reuse:"جارٍ استرجاع وثائق المسافر…",ready:"يمكنكم تأكيد الطلب.",readyNext:"يمكنكم الانتقال إلى الخطوة التالية.",balance:"اشحنوا المحفظة في علامة التبويب الجديدة، ثم حدّثوا الرصيد هنا.",session:"سجلوا الدخول مجدداً لبدء طلب جديد.",progress:"التحقق قبل التأكيد",fix:"تصحيح",refresh:"تحديث",remaining:"مطلوب استكماله",keep:"تبقى المعلومات والملفات في هذه الصفحة ما دامت مفتوحة.",editFiles:"مراجعة الوثائق"}
  }[props.locale];
  const identityBlock = !countryId||!visa ? guidance.choose : !applicantReady ? guidance.identity : deadline.state==="invalid" ? ops.invalid : hubPassportBlocked ? hubIssue : profileMismatch ? hubText.profileChanged : expiryBlocked ? (expiry.state==="missing"?guardText.missing:expiry.state==="invalid"?guardText.invalid:guardText.block) : "";
  const missingRequirement = requiredDocs.find(r=>!(files[r.documentTypeId]??[]).length);
  const documentsBlock = autoBusy ? guidance.reuse : batch.length ? intake.batch : missingRequirement ? t.missingPrefix+" · "+missingRequirement.name : "";
  const paymentBlock = sessionRecovery ? guidance.session : catalogueRecovery||quoteChanged ? preflightText.changed : !reviewCheck||reviewCheck.status==="checking" ? preflightText.checking : reviewCheck.status==="unavailable" ? preflightText.unavailable : !canAfford ? guidance.balance : "";
  const checkoutGuidance = identityBlock || documentsBlock || paymentBlock;
  const nextBlock = identityBlock || (checkOwner ? copy.samePerson : "") || documentsBlock;
  const useShortIdentity = Boolean(travellerSource&&sourceMatches&&applicantReady&&!expiryBlocked&&!hubPassportBlocked&&!identityOpen);
  const showIdentity = manual||!props.travellerHub||!mode?.suggestions.length;

  const nextAction = {
    fr:{choose:"Choisir un voyageur",identity:"Compléter le voyageur",files:"Ajouter les pièces",assign:"Attribuer les fichiers",check:"Vérifier les pièces",date:"Corriger le départ"},
    en:{choose:"Select traveller",identity:"Complete traveller details",files:"Add documents",assign:"Assign files",check:"Check documents",date:"Correct departure"},
    ar:{choose:"اختيار مسافر",identity:"استكمال بيانات المسافر",files:"إضافة الوثائق",assign:"تعيين الملفات",check:"التحقق من الوثائق",date:"تصحيح تاريخ السفر"}
  }[props.locale];
  const actionTitle=!applicantReady?(nameDraft.trim()?nextAction.identity:nextAction.choose):deadline.state==="invalid"?nextAction.date:
    identityBlock?nextAction.identity:checkOwner?nextAction.check:autoBusy?guidance.reuse:batch.length?nextAction.assign:
    missingRequirement?nextAction.files:ui.review;
  function continuePreparation(){
    if(!nextBlock){goNext();return}
    if(autoBusy||pending)return;
    const root=formRef.current;
    if(!root)return;
    if(!identityBlock&&!checkOwner&&!batch.length&&missingRequirement){
      const file=root.querySelector<HTMLInputElement>('.intake-tools input[type=file]')&&requiredDocs.length-completedDocs>1
        ?root.querySelector<HTMLInputElement>('.intake-tools input[type=file]')
        :root.querySelector<HTMLInputElement>('.intake-row input[data-required="1"]');
      file?.closest<HTMLElement>('.intake-row,.intake-tools')?.scrollIntoView({block:"center"});
      file?.click();return;
    }
    const selector=!showIdentity?".p36-recent button, .th-lookup input":
      !nameDraft.trim()?"#t0_fullName":!applicantReady?"#wizard-nationality-trigger":deadline.state==="invalid"?"#travel-departure":
      profileMismatch?".th-note .booking-link":hubPassportBlocked&&passportDraft.trim()&&!passportKey(passportDraft)?".booking-passport-fields input":
      identityBlock?"#passport-expiry":checkOwner?".identity-confirm button":".intake-assign";
    const item=root.querySelector<HTMLElement>(selector);
    if(item?.closest("details")&&!item.closest("details")?.open)item.closest("details")?.setAttribute("open","");
    item?.focus({preventScroll:true});item?.scrollIntoView({block:"center"});
  }
  function processingLabel(v: { minDays: number; maxDays: number }): string {
    return formatProcessingDays(v.minDays,v.maxDays,props.locale);
  }


  function forgetAttempt() {
    try { sessionStorage.removeItem(props.recoveryKey); } catch { /* Optional reload recovery. */ }
  }
  function openReceipt(id:string) {
    if (!uuid(id)) throw new Error("Invalid receipt");
    forgetAttempt();
    if(mode)discardDraft(mode.scope,mode.draftId);
    leavingAfterSuccess.current = true;
    window.location.assign("/portal/applications/"+id+"?submitted=1");
  }
  async function submit(form: HTMLFormElement, explicitRetry=false) {
    if (preparation.current || step !== 3 || submittingRef.current || (uncertain && !explicitRetry)) return;
    if (checkoutGuidance) { setClientError(checkoutGuidance); return; }
    if (checkOwner || !reviewReady || !canAfford || catalogueRecovery || sessionRecovery || !validateStep(1) || !validateStep(2)) return;
    if(mode?.otherDirty&&!uncertain&&!window.confirm(copy.otherDraft)) return;
    submittingRef.current = true;
    setClientError("");
    setPending(true);
    setInterrupted(false);
    if (uncertain) {
      setChecking(true);
      try {
        const id=await readReceiptOnce(()=>requestReceipt(idempotencyKey));
        if(id !== null) {openReceipt(id);return;}
      } catch {
        setClientError("");
        submittingRef.current=false;
        setPending(false);
        return;
      } finally {setChecking(false);}
    }
    const fields = new FormData(form);
    const total = requirements.reduce((sum,r)=>sum+(files[r.documentTypeId]??[]).length,0);
    let received = 0;
    let finalAttemptStarted=false;
    let finalStatus:number|undefined;
    // Keep only receipts for the current set of file objects, not previous selections.
    const currentKeys=new Set(requirements.flatMap(r=>(files[r.documentTypeId]??[]).map((_,slot)=>stagingReceiptKey(visaTypeId,r.documentTypeId,slot))));
    for(const key of stagingReceipts.current.keys())if(!currentKeys.has(key))stagingReceipts.current.delete(key);
    setTransferItems({});
    setTransfer({done:0,total,phase:total?"files":"confirm"});
    try {
      // Two independent bounded HTTP requests may overlap; the existing
      // transaction lock still serializes per-user quota checks and writes.
      const jobs=requirements.flatMap(requirement=>(files[requirement.documentTypeId]??[]).map((file,slot)=>({requirement,file,slot})));
      const tokens=await runBoundedUploads(jobs,props.parallelStaging?2:1,async({requirement,file,slot})=>{
          const key=stagingReceiptKey(visaTypeId,requirement.documentTypeId,slot);
          const expectedToken=String(requirement.documentTypeId)+"/"+slot;
          let token=reusableStagingToken(stagingReceipts.current.get(key),file,expectedToken);
          if(token===null){
            stagingReceipts.current.delete(key);
            const reference=await travellerFileReference(file,travellerSource?.id);
            let response:Response;
            if(reference){response=await recoverUpload(signal=>fetch("/api/agency/requests",{method:"POST",signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"stageTravellerReference",...reference,attempt:idempotencyKey,visaTypeId,documentTypeId:requirement.documentTypeId,slot})}),file);}
            else{const body = new FormData();body.set("attempt", idempotencyKey);body.set("visaTypeId", visaTypeId);body.set("documentTypeId", requirement.documentTypeId);body.set("slot", String(slot));const mime=compatibleMime(file.name,file.type);body.set("file",mime&&mime!==file.type?new File([file],file.name,{type:mime,lastModified:file.lastModified}):file);response=await recoverUpload(signal=>fetch("/api/agency/requests",{method:"POST",body,signal}),file);}
            const data = await readRequestResponse<{token:string}>(response,props.locale);
            if(data.token!==expectedToken){reportUploadFailure("transport","RECEIPT_INVALID",file);throw Error("Invalid staging receipt");}
            token=data.token;
            stagingReceipts.current.set(key,{file,token,at:Date.now()});
          }
          received += 1;
          setTransferItems(prev=>({...prev,[requirement.documentTypeId]:(prev[requirement.documentTypeId]??0)+1}));
          setTransfer({done:received,total,phase:"files"});
          return token;
      });
      setTransfer({done:received,total,phase:"confirm"});
      try { sessionStorage.setItem(props.recoveryKey,idempotencyKey); } catch { /* No personal data or files are stored. */ }
      finalAttemptStarted=true;
      const response = await fetch("/api/agency/requests", { method: "POST", signal:requestTimeout(90000), headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale:props.locale, attempt: idempotencyKey, countryId, visaTypeId, expectedFee: visa?.fee, expectedCatalogue, tokens,
          fullName: nameDraft.trim(), nationality: nationalityDraft, notes: String(fields.get("agencyNotes") ?? ""), ...(props.travellerHub?{passportNumber:passportKey(passportDraft),passportExpiry,travellerProfileId:travellerSource?.id}:props.documentIntelligence?{passportExpiry}:{}) }) });
      finalStatus=response.status;
      const data = await readRequestResponse<{applicationId:string}>(response,props.locale);
      openReceipt(data.applicationId);
    } catch (error) {
      // After any final commit failure, retry from a fresh staging set. The existing
      // idempotency key is intentionally unchanged: a lost response must not debit twice.
      if(finalAttemptStarted)stagingReceipts.current.clear();
      const feedback=requestFailureFeedback(error,props.locale);
      if(feedback.session||feedback.catalogue)stagingReceipts.current.clear();
      const {rejected,uncertain:unknown,interrupted:network}=failureState({
        awaitingReceipt:uncertain, confirmationStarted:finalAttemptStarted, finalStatus, error
      });
      // A later rejection cannot disprove a previous commit with a lost response.
      const brokenReply = finalStatus===400 && typeof error==="object" && error!==null && "code" in error && error.code==="NETWORK";
      const unresolved = uncertain || unknown || brokenReply;
      if(rejected && !unresolved) forgetAttempt();
      setUncertain(unresolved);
      setInterrupted(!unresolved && network);
      setClientError(unresolved ? "" : network ? copy.interrupted : feedback.message);
      setCatalogueRecovery(feedback.catalogue);
      setSessionRecovery(feedback.session);
      submittingRef.current = false;
      setTransfer(null);
      setPending(false);
    }
  }

  if(previousAttempt || recoveredReceipt) {
    // A background lookup must never navigate away from a draft in the other mode.
    const keepDraft = Boolean(mode?.otherDirty && props.modeLabel);
    return <>
      {(keepDraft || recoveredReceipt) && props.modeLabel && <RequestModes dirty={false}
        label={props.modeLabel} group={false} locale={props.locale} countryId={country?.id} visaId={visa?.id}/>}
      {recoveredReceipt ? <section className="recovery-check">
        <h2 role="status">{{fr:"Dossier reçu",en:"Application received",ar:"تم استلام الطلب"}[props.locale]}</h2>
        <div><a className="btn-primary" target="_blank" rel="noopener noreferrer"
          href={"/portal/applications/"+recoveredReceipt+"?submitted=1"}>
          {{fr:"Voir le dossier",en:"View application",ar:"عرض الطلب"}[props.locale]} ↗</a></div>
      </section> : previousAttempt && <RequestRecovery<string>
        locale={props.locale} attempt={previousAttempt} read={requestReceipt} received={id=>{
          if(!keepDraft) return openReceipt(id);
          if(!uuid(id)) throw new Error("Invalid receipt");
          forgetAttempt();
          setPreviousAttempt(null);
          setRecoveredReceipt(id);
        }}
        dismiss={()=>{forgetAttempt();setClientError("");setPreviousAttempt(null)}}/>}
    </>;
  }

  return (
    <form method="post" ref={formRef} translate="no" className="agency-v2-wizard booking-experience" data-submitting={sending} aria-busy={pending} onChange={e=>{if(!(e.target instanceof Element && e.target.closest(".th-lookup")))setDirty(true)}} onSubmit={(event) => { event.preventDefault(); void submit(event.currentTarget); }}>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {countryId ? <input type="hidden" name="countryId" value={countryId} /> : null}
      <input type="hidden" name="locale" value={props.locale} />

      {step===1&&!visa&&props.modeLabel?<RequestModes dirty={dirty} label={props.modeLabel} group={false} locale={props.locale} countryId={country?.id}/>:null}
      <div tabIndex={-1} className="sr-only" ref={stepHeadingRef}>{step===3?ui.confirm:ui.travel+" · "+ui.documents}</div>

      {props.serverError ? (
        <p role="alert" className="form-feedback rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-base text-rose-700">{props.serverError}</p>
      ) : null}
      {clientError ? (
        <div ref={feedbackRef} tabIndex={-1} role="alert" className="form-feedback rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-base text-rose-700"><p>{clientError}</p>{catalogueRecovery ? <button type="button" className="btn-secondary mt-4" onClick={() => window.location.reload()}>{contentT(props.locale)("Refresh catalogue and choose again")}</button> : null}{sessionRecovery ? <a className="btn-secondary mt-4" href="/login?reason=session-expired">{contentT(props.locale)("Sign in")}</a> : null}</div>
      ) : null}

      {/* STEP 1 — destination search, then programmes, then applicant */}
      <section data-wizard-section="1" hidden={step !== 1} className="wizard-panel booking-grid" data-route="panorama" data-direction={wizardDirection}>
        <div className="booking-main"><div className="booking-destination relative z-10 space-y-4">
          {!country?<h2 className="font-serif text-lg text-navy-900">{t.destinationQuestion}</h2>:null}

          {country ? (
            <div className="booking-selected-country" data-has-programme={!!visa}>
              <div className="p36-booking-name">
                <span className={visa?"sr-only":"p36-booking-country"} data-testid="wizard-destination-selected">
                  <CountryFlag iso={country.iso}/>{country.name}
                </span>
                {visa&&<h2 className="p36-programme">{visa.name}</h2>}
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                ref={destinationChangeRef}
                onClick={() => {
                  if(!clearForProgrammeChange())return;
                  setProgrammeSearch("");setProgrammeCategory("");setProgrammeSort("catalogue");setCountryId("");
                  setVisaTypeId("");
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20 8H4l4-4M4 16h16l-4 4"/></svg>
                {{fr:"Changer",en:"Change",ar:"تغيير"}[props.locale]}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                ref={destinationPickerRef}
                className="relative z-30 w-full"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setDestinationOpen(false);
                    setActiveDestination(-1);
                  }
                }}
              >
                <label className="label sr-only" htmlFor="destination-search">{t.searchDestination}</label>
                <input
                  id="destination-search"
                  type="search"
                  role="combobox"
                  aria-haspopup="listbox"
                  aria-expanded={destinationOpen}
                  aria-controls="destination-suggestions"
                  aria-autocomplete="list"
                  aria-activedescendant={destinationOpen && suggestions[activeDestination] ? `destination-${suggestions[activeDestination]!.id}` : undefined}
                  autoComplete="off"
                  className="input pe-12"
                  placeholder={t.searchDestination}
                  value={countrySearch}
                  data-testid="wizard-destination-search"
                  onFocus={() => setDestinationOpen(true)}
                  onClick={() => setDestinationOpen(true)}
                  onChange={(event) => {
                    setCountrySearch(event.target.value);
                    setActiveDestination(-1);
                    setDestinationOpen(true);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                      event.preventDefault();
                      setDestinationOpen(true);
                      setActiveDestination((index) => suggestions.length
                        ? event.key === "ArrowDown"
                          ? (index + 1) % suggestions.length
                          : (index <= 0 ? suggestions.length - 1 : index - 1)
                        : -1);
                    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      if (!destinationOpen) setDestinationOpen(true);
                      else {
                        const selected = suggestions[activeDestination >= 0 ? activeDestination : 0];
                        if (selected) chooseDestination(selected, true);
                      }
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      setDestinationOpen(false);
                      setCountrySearch("");
                      setActiveDestination(-1);
                    }
                  }}
                />
                <button
                  type="button"
                  aria-label={t.searchDestination}
                  aria-expanded={destinationOpen}
                  aria-controls="destination-suggestions"
                  className="absolute end-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:text-navy-900"
                  onClick={() => {
                    setDestinationOpen((open) => !open);
                    setActiveDestination(-1);
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={`h-4 w-4 transition-transform ${destinationOpen ? "rotate-180" : ""}`}>
                    <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {destinationOpen ? (
                  <div
                    id="destination-suggestions"
                    role="listbox"
                    aria-label={t.searchDestination}
                    data-testid="wizard-destination-popover"
                    className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
                  >
                    <div ref={destinationListRef} className="max-h-52 overflow-y-auto overscroll-contain py-1" data-testid="wizard-all-destinations">
                      {suggestions.length === 0 ? (
                        <p className="px-4 py-3 text-sm text-slate-500">{t.noDestinationMatch}</p>
                      ) : (
                        suggestions.map((c, index) => (
                          <button
                            type="button"
                            key={c.id}
                            id={`destination-${c.id}`}
                            role="option"
                            aria-selected={activeDestination === index}
                            tabIndex={-1}
                            data-testid="wizard-destination-option"
                            data-country-id={c.id}
                            onMouseDown={event => event.preventDefault()}
                            onClick={event => chooseDestination(c, event.detail === 0)}
                            className={`flex min-h-11 w-full items-center gap-2 px-4 py-2 text-start text-base font-normal text-navy-900 hover:bg-slate-50 ${activeDestination === index ? "bg-slate-50" : ""}`}
                          >
                            <CountryFlag iso={c.iso}/><span>{c.name}</span>
                          </button>
                        ))
                      )}
                    </div>
                    <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
                      {t.destinationsAvailable.replace("{count}", String(suggestions.length))}
                    </p>
                  </div>
                ) : null}
              </div>

              {!countrySearch && popularDestinations.length > 0 ? (
                <div data-testid="wizard-popular-destinations">
                  <p className="route-list-label">
                    {ui.suggestions}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {popularDestinations.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        data-testid="wizard-popular-destination"
                        className="wizard-choice inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-base font-semibold text-navy-900 hover:bg-ivory-50"
                        onClick={(event) => chooseDestination(c, event.detail === 0)}
                      >
                        <CountryFlag iso={c.iso}/><span>{c.name}</span>
                        <bdi>{c.visaTypes.length>1?copy.from+" ":""}{formatDZD(Math.min(...c.visaTypes.map(v=>Number(v.fee))))}</bdi>
                        <span className="route-arrow" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M7 4l6 6-6 6"/></svg></span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Programmes for the chosen destination only */}
          {country && country.visaTypes.length>1 ? (
            <>
            <div className="booking-choice">
              {visa ? <>
              <button type="button" className="booking-link" id="programme-edit" aria-controls="agency-programmes"
                aria-expanded={showCatalogue} onClick={()=>setShowCatalogue(open=>!open)}>
                {showCatalogue ? {fr:"Masquer les programmes",en:"Hide programmes",ar:"إخفاء البرامج"}[props.locale] : ui.edit}
              </button>
              </> : <><h3>{t.availableProgrammes}</h3><small>{country.visaTypes.length} {ux.programmes}</small></>}
            </div>
            <div className="booking-catalogue" id="agency-programmes" hidden={Boolean(visa)&&!showCatalogue}>
              {country.visaTypes.length>3?<div className="booking-catalogue-tools">
                <input type="search" className="input" aria-label={ux.search} placeholder={ux.search} value={programmeSearch} onChange={e=>setProgrammeSearch(e.target.value)}/>
                <select className="input" aria-label={ux.catalogue} value={programmeSort} onChange={e=>setProgrammeSort(e.target.value as typeof programmeSort)}><option value="catalogue">{ux.catalogue}</option><option value="price">{ux.price}</option><option value="time">{ux.time}</option></select>
                {categories.length>1?<select className="input" aria-label={ux.all} value={programmeCategory} onChange={e=>setProgrammeCategory(e.target.value)}><option value="">{ux.all}</option>{categories.map(c=><option key={c}>{c}</option>)}</select>:null}
              </div>:null}
              <div className="booking-programmes" role="group" aria-label={t.availableProgrammes}>
                {visibleProgrammes.map(v=><label key={v.id} className="booking-programme" data-testid="wizard-visa-type" data-selected={visaTypeId===v.id}>
                  <input type="radio" name="visaTypeId" value={v.id} data-country-id={v.countryId} checked={visaTypeId===v.id} onChange={()=>{changeProgramme(v.id);requestAnimationFrame(()=>document.getElementById("programme-edit")?.focus({preventScroll:true}))}}/>
                  <span className="booking-programme-title"><strong>{v.name}</strong><small>{v.categoryName} · {processingLabel(v)} · {requiredCountLabel((props.requirementsByVisaType[v.id]??[]).filter(r=>r.required).length)}</small></span>
                  <strong className="booking-programme-fee"><bdi>{formatDZD(v.fee)}</bdi></strong>
                </label>)}
                {!visibleProgrammes.length?<p className="booking-muted">{ux.noMatch} <button type="button" className="booking-link" onClick={()=>{setProgrammeSearch("");setProgrammeCategory("")}}>{ux.reset}</button></p>:null}
              </div>
            </div>
            </>
          ) : null}
        </div>

        {/* Applicant — one traveler, minimal data (§12) */}
        <div className="booking-traveller" hidden={!visa}>
          <div className="p36-who"><h2>{{fr:"Voyageur",en:"Traveller",ar:"المسافر"}[props.locale]}</h2>
          {step===1&&visa&&props.modeLabel?<RequestModes dirty={dirty} label={props.modeLabel} group={false} locale={props.locale} countryId={country?.id} visaId={visa.id}/>:null}
          </div>
          {useShortIdentity&&travellerSource&&<button type="button" className="p36-person" onClick={()=>setIdentityOpen(true)}>
            <span><strong><bdi>{nameDraft}</bdi></strong><small>{props.nationalities.find(n=>n.code===nationalityDraft)?.label??nationalityDraft} · {guardText.expiry} <bdi>{formatCivilDate(passportExpiry,props.locale)}</bdi></small></span>
            <CheckoutIcon kind="edit"/>{ui.edit}
          </button>}
          {props.travellerHub&&step===1?<div className="th-wizard-fields p36-person-tools">
            <TravellerLookup locale={props.locale} selected={!!travellerSource} suggestions={mode?.suggestions} onChoose={chooseTraveller} disabled={pending}/>
            {!showIdentity&&<button type="button" className="btn-secondary p36-add-person" onClick={()=>{setManual(true);requestAnimationFrame(()=>formRef.current?.querySelector<HTMLInputElement>("#t0_fullName")?.focus())}}
              title={{fr:"Nouveau voyageur",en:"New traveller",ar:"مسافر جديد"}[props.locale]}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinecap="round">
                <circle cx="9" cy="7" r="3.5"/><path d="M2 21v-2a7 7 0 0 1 14 0v2m0-10h6m-3-3v6"/>
              </svg>
              <span className="sr-only">{{fr:"Nouveau voyageur",en:"New traveller",ar:"مسافر جديد"}[props.locale]}</span>
            </button>}
          </div>:null}
          <div className="p36-identity" hidden={useShortIdentity||!showIdentity}>
          <div className="identity-fields">
            <div>
              <label className="label" htmlFor="t0_fullName">{t.fullName} *</label>
              <input
                id="t0_fullName"
                name="t0_fullName" maxLength={200} dir="auto"
                required
                autoComplete="off"
                className="input"
                data-testid="wizard-full-name"
                value={nameDraft} onChange={e=>{clearReused();setNameDraft(e.target.value);if(clientError===t.validationApplicant)setClientError("")}}
                placeholder={({fr:"Nom indiqué sur le passeport",en:"Name as on passport",ar:"الاسم كما في الجواز"})[props.locale]}
              />
            </div>
            <div>
              <label className="label" htmlFor="wizard-nationality-trigger">{t.nationality} *</label>
              <div ref={nationalityRef} className="booking-nationality">
                <input type="hidden" name="t0_nationality" value={nationalityDraft}/>
                <button type="button" id="wizard-nationality-trigger" ref={nationalityTriggerRef} className="input booking-line" data-testid="wizard-nationality" aria-expanded={nationalityOpen} aria-controls="booking-nationality-options" onClick={()=>{setNationalitySearch("");setNationalityOpen(v=>!v)}}>{props.nationalities.find(n=>n.code===nationalityDraft)?.label??nationalityDraft}<span aria-hidden>⌄</span></button>
                {nationalityOpen?<div className="booking-nationality-pop" data-placement={nationalityMenu.above?"above":"below"} id="booking-nationality-options" onKeyDown={e=>{if(e.key==="Escape"){setNationalityOpen(false);document.getElementById("wizard-nationality-trigger")?.focus()}}}>
                  <input ref={nationalitySearchRef} type="search" className="input" aria-label={assist.nationality} placeholder={assist.nationality} value={nationalitySearch} onChange={e=>setNationalitySearch(e.target.value)}/>
                  <div className="booking-nationality-list" style={{maxHeight:nationalityMenu.listHeight}}>{props.nationalities.filter(n=>normalize(n.label+" "+n.code).includes(normalize(nationalitySearch))).map(n=><button key={n.code} type="button" aria-pressed={n.code===nationalityDraft} onClick={()=>{clearReused();setNationalityDraft(n.code);if(clientError===t.validationApplicant)setClientError("");setDirty(true);setNationalityOpen(false);document.getElementById("wizard-nationality-trigger")?.focus()}}>{n.label}{n.code===nationalityDraft?" ✓":""}</button>)}{!props.nationalities.some(n=>normalize(n.label+" "+n.code).includes(normalize(nationalitySearch)))?<p className="booking-muted">{assist.noNationality}</p>:null}</div>
                </div>:null}
              </div>
            </div>
          </div>
          {props.travellerHub?<div className="th-wizard-fields">{travellerSource?<div className="th-note"><p>{hubText.prefilled} · <bdi>{travellerSource.reference}</bdi></p>{profileMismatch?<p role="alert" className="booking-warning">{hubText.profileChanged} <a href={"/portal/applicants/"+travellerSource.id} target="_blank" rel="noopener noreferrer">{hubText.editProfile}</a></p>:null}<button type="button" className="booking-link" onClick={()=>{clearReused();setTravellerSource(null);setIdentityOpen(false);setManual(true);setDirty(true)}}>{hubText.detach}</button></div>:null}
            <div className={directoryExpiry?"booking-passport-fields":undefined}>
              <label>{hubText.number}
                <input className="input" autoComplete="off" autoCapitalize="characters" spellCheck={false} dir="ltr"
                  maxLength={20} value={passportDraft} disabled={pending||step!==1}
                  onChange={e=>{clearReused();setPassportDraft(e.target.value);setDirty(true)}}/>
              </label>
              {directoryExpiry&&<div>
                <label htmlFor="passport-expiry">{guardText.expiry} *</label>
                <DatePicker id="passport-expiry" key={pickerRevision} name="passportExpiry" locale={props.locale}
                  ariaLabel={guardText.expiry} required displayDayFirst todayValue={today} defaultValue={passportExpiry}
                  min={minimumExpiry(today)??undefined} max="2100-12-31" disabled={pending||step!==1}
                  onValueChange={v=>{clearReused();setPassportExpiry(v);setDirty(true)}}/>
                {expiryState(passportExpiry,today)!=="valid" && <small>{guardText.minimum} · <bdi>{formatCivilDate(minimumExpiry(today),props.locale,true)}</bdi></small>}
              </div>}
            </div>
          </div>:null}
          <div>
          {props.documentIntelligence?<PassportValidity key={pickerRevision} locale={props.locale} today={props.today??algeriaToday()} departure={departure} value={passportExpiry} onChange={v=>{clearReused();setPassportExpiry(v);setDirty(true)}} disabled={pending||step!==1}/>:null}

          </div>
          {travellerSource&&sourceMatches&&identityOpen&&!hubPassportBlocked&&!expiryBlocked&&<button type="button" className="booking-link" onClick={()=>setIdentityOpen(false)}>{hubText.choose}</button>}
          </div>
          {checkOwner&&<div className="identity-confirm" role="status">
            <strong>{copy.samePerson}</strong>
            <div>
              <button type="button" className="btn-secondary" disabled={!applicantReady||profileMismatch||expiryBlocked} onClick={()=>setOwner(identity)}>{copy.keep}</button>
              <button type="button" className="booking-link" onClick={()=>{setFiles({});setBatch([]);setOwner(null);setUndo(null);setFileError("")}}>{copy.clear}</button>
            </div>
          </div>}
        </div>
        <fieldset className="p36-papers" hidden={!visa} disabled={checkOwner||pending||step===3||autoBusy}>
      {/* STEP 2 — document workspace */}
      <section data-wizard-section="2" hidden={!visa} tabIndex={-1} className="booking-docs" data-direction={wizardDirection}>
        <div className="booking-doc-head">
          <h2>{{fr:"Pièces",en:"Documents",ar:"الوثائق"}[props.locale]}</h2>
          {requiredDocs.length>0&&<div className="booking-doc-progress" role="status">
            <strong key={completedDocs}>{completedDocs}</strong> / {requiredDocs.length}
            <span className="sr-only">{intake.count}</span>
          </div>}
        </div>
        {fileError?<p role="alert" className="booking-warning" data-testid="wizard-file-error">{fileError}</p>:null}
        {step===1&&props.travellerHub&&(autoBusy||autoFailed&&missingRequirement)&&<div className="th-note">
          <p role="status">{autoBusy?guidance.reuse:({fr:"Certaines pièces sont indisponibles. Vous pouvez les ajouter ici.",en:"Some files are unavailable. You can add them here.",ar:"بعض الوثائق غير متاحة. يمكنكم إضافتها هنا."}[props.locale])}</p>
          {!autoBusy&&<button type="button" className="booking-link" disabled={pending}
            onClick={()=>{autoAttempt.current="";retryRetrieval(n=>n+1)}}>{attachment.retry}</button>}
        </div>}
        {requirements.length===0 ? <p>{t.noDocumentsRequired}</p> : <>
          {requirements.length?<div className="intake-tools" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const incoming=Array.from(e.dataTransfer.files);if(!incoming.length||checkOwner||autoBusy||pending)return;setDirty(true);setOwner(identity);setBatch(prev=>[...prev,...incoming])}}>
            <small>
              <svg width="17" height="17" stroke="currentColor" fill="none" viewBox="0 0 24 24" strokeWidth="1.7" aria-hidden="true"><path d="M4 14v5h16v-5M12 15V4M7 9l5-5 5 5"/></svg>
              {uploadLimitLabel(props.locale)}
            </small>
            {requirements.length>1&&<label className="booking-link intake-picker">
              {assist.batch}
              <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" disabled={pending}
                className="sr-only" onChange={e=>{
                  const incoming=Array.from(e.currentTarget.files??[]);
                  if(incoming.length){setOwner(identity);setBatch(prev=>[...prev,...incoming]);setDirty(true)}
                  e.currentTarget.value="";
                }}/>
            </label>}
          </div>:null}
          {batch.length>0&&<div className="booking-inbox">
            <strong>{assist.unassigned} ({batch.length})</strong>
            {batch.map((file,i)=><div className="intake-line" key={i}>
              <bdi>{file.name}</bdi>
              <select className="input intake-assign" aria-label={assist.assign+" · "+file.name} value="" disabled={pending}
                onChange={e=>{
                  const id=e.currentTarget.value;
                  if(id)onFileChange(id,[...(files[id]??[]),file],()=>setBatch(prev=>prev.filter((_,j)=>j!==i)));
                }}>
                <option value="" disabled>{intake.destination}</option>
                {requirements.map(r=><option key={r.documentTypeId} disabled={(files[r.documentTypeId]?.length??0)>=3} value={r.documentTypeId}>{r.name}</option>)}
              </select>
              <button type="button" className="booking-link" disabled={pending} aria-label={t.remove+" · "+file.name}
                onClick={()=>{setBatch(prev=>prev.filter((_,j)=>j!==i));setFileError("");setClientError("")}}>{t.remove}</button>
            </div>)}
          </div>}
          {undo&&step===1&&<div className="attachment-undo" role="status">
            <span>{copy.remove} · <bdi>{undo.file.name}</bdi></span>
            <button type="button" className="booking-link" onClick={()=>{
              const restored=[...(files[undo.id]??[])];
              restored.splice(undo.index,0,undo.file);
              onFileChange(undo.id,restored);
            }}>{copy.undo}</button>
          </div>}
          <div className="intake-list" role="group" aria-label={t.summaryDocuments}>
            {requirements.map(r=>{
              const id=r.documentTypeId;
              const list=files[id]??[];
              const append=(incoming:FileList|null)=>{
                return !pending&&!submittingRef.current&&!!incoming?.length&&onFileChange(id,[...list,...Array.from(incoming)]);
              };
              return <div className="intake-row" key={id} data-dragging={dragTarget===id}
                tabIndex={0} role="group" aria-label={r.name} aria-keyshortcuts="Control+V Meta+V"
                onPaste={e=>pasteIntoRow(e,append)}
                onDragOver={e=>{e.preventDefault();setDragTarget(id)}}
                onDragLeave={e=>{if(!(e.relatedTarget instanceof Node&&e.currentTarget.contains(e.relatedTarget)))setDragTarget("")}}
                onDrop={e=>{e.preventDefault();setDragTarget("");append(e.dataTransfer.files)}}>
                <div className="intake-head" data-present={list.length>0}>
                  <span className="p36-paper" aria-hidden="true">
                    <svg width="24" height="28" viewBox="0 0 24 28" stroke="currentColor" strokeWidth="1.65" fill="none" strokeLinecap="round" strokeLinejoin="round">
                      {/passport|passeport|جواز/i.test(r.code+" "+r.name)
                       ?<><rect x="3" y="2" width="18" height="24" rx="3"/><circle cx="12" cy="12" r="5.5"/><path d="M7 12h10M8 21h8M12 6q-5 6 0 12q5-6 0-12"/></>
                       :/photo|picture|image|صورة/i.test(r.code+" "+r.name)
                       ?<><rect x="2" y="4" width="20" height="20" rx="3"/><circle cx="15" cy="10" r="2"/><path d="m3 20 6-7 5 5 3-3 5 6"/></>
                       :<path d="M4 2h10l6 6v18H4ZM14 2v7h6M8 14h8M8 19h5"/>}
                    </svg>
                  </span>
                  <div className="intake-info">
                    <strong>{r.name}</strong>
                    {!r.required&&<small>{ui.optional}</small>}
                    {r.notes&&<small>{r.notes}</small>}
                    {preparing===id&&<small role="status">{preparingLabel(props.locale)}</small>}
                    {list.map((f,i)=><button type="button" className="booking-link intake-preview"
                      aria-label={ui.preview+" · "+r.name+" · "+f.name} key={i} onClick={()=>setReviewFile(f)}>
                      <bdi>{f.name}</bdi> · <bdi>{Math.ceil(f.size/1024)} {props.locale==="fr"?"Ko":props.locale==="ar"?"ك.ب":"KB"}</bdi>
                      {reused.current.has(f)?" · "+intake.reused:optimized.current.has(f)?" · "+preparedLabel(props.locale):""}
                    </button>)}
                  </div>
                  {list.length>0 ? <span className="intake-added" role="status" aria-label={r.name+" · "+intake.attached}>{intake.attached}</span> :
                    <label className="btn-secondary intake-picker"><span aria-hidden="true">+</span><span>{checkout.add}</span>
                      <input type="file" name={"file_"+id} multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                        className="sr-only" disabled={pending} data-required={r.required?"1":"0"} aria-label={checkout.add+" · "+r.name}
                        onChange={e=>{
                          if(append(e.currentTarget.files))e.currentTarget.closest?.<HTMLElement>(".intake-row")?.focus({preventScroll:true});
                          e.currentTarget.value="";
                        }}/>
                    </label>}
                </div>
                {list.length>0&&<details className="intake-manage">
                  <summary aria-label={intake.details+" · "+r.name}>{intake.details}</summary>
                  {list.map((f,i)=><div className="intake-line" key={i}>
                    <button type="button" className="booking-link" onClick={()=>setReviewFile(f)}>{ui.preview} · <bdi>{f.name}</bdi></button>
                    <label className="booking-link intake-picker">{checkout.replace}
                      <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" className="sr-only"
                        disabled={pending} aria-label={checkout.replace+" · "+r.name+" · "+f.name}
                        onChange={e=>{
                          const next=e.currentTarget.files?.[0];
                          if(next)onFileChange(id,list.map((current,n)=>n===i?next:current));
                          e.currentTarget.value="";
                        }}/>
                    </label>
                    {requirements.length>1&&!reused.current.has(f)&&<button type="button" className="booking-link"
                      disabled={pending} aria-label={copy.move+" · "+f.name}
                      onClick={()=>{removeFile(id,i);setUndo(null);setBatch(prev=>[...prev,f]);requestAnimationFrame(()=>formRef.current?.querySelectorAll<HTMLSelectElement>("select.intake-assign").item(batch.length)?.focus())}}>
                      {copy.move}
                    </button>}
                    <button type="button" className="booking-link" disabled={pending} aria-label={t.remove+" · "+r.name+" · "+f.name}
                      onClick={e=>{e.currentTarget.closest<HTMLElement>(".intake-row")?.focus({preventScroll:true});removeFile(id,i)}}>{t.remove}</button>
                  </div>)}
                  {list.length<3&&<label className="booking-link intake-picker">{intake.page}
                    <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" className="sr-only"
                      aria-label={intake.page+" · "+r.name} disabled={pending}
                      onChange={e=>{append(e.currentTarget.files);e.currentTarget.value=""}}/>
                  </label>}
                </details>}
                {props.travellerHub&&step===1&&sourceMatches&&!list.length&&travellerSource&&
                  travellerSource.reusable.some(d=>d.typeId===id&&(!d.tripSpecific||d.programmeId===visaTypeId))?
                  <TravellerReuse key={travellerSource.id+":"+id} sourceId={travellerSource.id} programmeId={visaTypeId}
                    locale={props.locale} options={travellerSource.reusable.filter(d=>d.typeId===id&&(!d.tripSpecific||d.programmeId===visaTypeId))}
                    onFile={file=>{if(onFileChange(id,[file])){reused.current.add(file);return true}return false}}/>:null}
              </div>;
            })}
          </div>

        </>}
      </section>
        </fieldset>
        {visa&&<>
          {requirements.length>0&&<small className="booking-muted intake-local">{ux.local}<span className="intake-paste-hint"> · {attachment.paste}</span></small>}
          <details className="booking-notes"><summary>{ui.notes}</summary><label className="label sr-only" htmlFor="agencyNotes">{t.notes}</label><textarea id="agencyNotes" name="agencyNotes" value={notes} onChange={e=>setNotes(e.currentTarget.value)} maxLength={1000} rows={2} readOnly={pending} className="input mt-3" placeholder={t.notesPlaceholder} /></details>
        </>}
        </div>
        {country&&<aside className="booking-side p36-quote">
          <div className="p36-view"><ProgrammePhoto country={country}/><h2>{country.name}</h2></div>
          {visa?<><div className="booking-product"><h3>{{fr:"Votre demande",en:"Your application",ar:"طلبك"}[props.locale]}</h3>
            <span title={checkoutCategory}>{processingLabel(visa)}</span>
            {visa.description?.trim()&&<details><summary>{copy.terms}</summary><ProgrammeTerms visa={visa} locale={props.locale}/></details>}
          </div>
          <TravelDeparture locale={props.locale} today={props.today??algeriaToday()} value={departure} programme={visa} disabled={pending||step!==1} onChange={value=>{setDeparture(value);setDirty(true);if(clientError===ops.invalid)setClientError("")}}/>
          <div className="booking-rule">
            <p className="booking-line"><span>{t.walletBalance}</span><strong><bdi>{formatDZD(props.walletBalance)}</bdi></strong></p>
            {canAfford?<p className="booking-line"><span>{t.balanceAfter}</span><strong><bdi>{formatDZD(afterNum)}</bdi></strong></p>
            :<><p className="booking-warning">{ui.missing} · <bdi>{formatDZD(missing)}</bdi></p><a href={topupHref} className="btn-secondary" target="_blank" rel="noopener noreferrer">{t.requestTopup} <span aria-hidden="true">↗</span></a></>}
            <p className="booking-line"><strong>{{fr:"Total",en:"Total",ar:"المجموع"}[props.locale]}</strong><strong className="booking-price"><bdi>{formatDZD(visa.fee)}</bdi></strong></p>
          </div>
          <div className="p36-intent">
            <button type="button" onClick={continuePreparation} disabled={pending||autoBusy} aria-describedby="wizard-step-guidance" className="btn-primary">{actionTitle} <span className="directional" aria-hidden>→</span></button>
            <small data-guidance={!!nameDraft.trim()||!!autoBusy||hasFiles} id="wizard-step-guidance" aria-live="polite" className="wizard-step-guidance">{nextBlock}</small>
          </div>
          {mode&&expectedCatalogue&&<SavePreparation scope={mode.scope} priorId={mode.draftId} locale={props.locale}
            disabled={pending||autoBusy||uncertain||step===3} otherDirty={mode.otherDirty} prepare={()=>({
              mode:"single",countryId,visaId:visaTypeId,country:country.name,programme:visa.name,fingerprint:expectedCatalogue,
              people:[{key:1,name:nameDraft,nationality:nationalityDraft,passport:passportDraft,expiry:passportExpiry,source:travellerSource,files}],
              notes,departure,owner,suppressed:Array.from(autoSuppress.current),reused:checkoutFiles.filter(f=>reused.current.has(f)),batch,active:1
            })}/>}
          </>:<p>{ux.hint}</p>}
        </aside>}
      </section>

      {/* STEP 3 — review & submit */}
      <section data-wizard-section="3" hidden={step!==3} className="wizard-panel booking-grid" data-direction={wizardDirection}>
        <div className="booking-main booking-review checkout-review">
          <div className="checkout-heading"><h2>{checkout.heading}</h2></div>
          <div className="checkout-ticket">
            <div className="checkout-ticket-info"><small>{checkout.destination}</small><h3 className="checkout-country-name">{country?.name}{country?<CountryFlag iso={country.iso} className="checkout-country-code"/>:null}</h3>{!genericProgramme&&visa?.name?<strong className="checkout-programme">{visa.name}</strong>:null}<span>{[checkoutCategory,visa?processingLabel(visa):null].filter(Boolean).join(" · ")}</span></div>
            <button type="button" className="checkout-edit" disabled={pending||uncertain} onClick={()=>editStep(1)} aria-label={ui.edit+" · "+t.sectionVisa}><CheckoutIcon kind="edit"/><span>{ui.edit}</span></button>
          </div>
          <div className="checkout-traveller">
            <div className="checkout-traveller-info" data-testid="wizard-applicant-summary"><small>{t.sectionApplicant}</small><strong><bdi>{nameDraft||"—"}</bdi></strong><span>{t.nationality}: {props.nationalities.find(n=>n.code===nationalityDraft)?.label??nationalityDraft}</span></div>
            <button type="button" className="checkout-edit" disabled={pending||uncertain} onClick={()=>editStep(1)} aria-label={ui.edit+" · "+t.sectionApplicant}><CheckoutIcon kind="edit"/><span>{ui.edit}</span></button>
          </div>
          {directoryExpiry&&passportExpiry&&<small>{guardText.expiry} · <bdi>{formatCivilDate(passportExpiry,props.locale)}</bdi></small>}
          {props.documentIntelligence?<PassportValiditySummary locale={props.locale} today={props.today??algeriaToday()} departure={departure} value={passportExpiry}/>:null}
          {departure?<TravelTiming locale={props.locale} today={props.today??algeriaToday()} value={departure} programme={visa} onEdit={pending||uncertain?undefined:()=>editStep(1)}/>:null}
          {reviewReady&&reviewCheck?.status==="ready"&&reviewCheck.possibleDuplicate?<div className="booking-duplicate-note" role="status"><div><strong>{({fr:"Dossier similaire détecté",en:"Similar application found",ar:"تم العثور على طلب مشابه"}[props.locale])}</strong><p>{({fr:"Vérifiez s’il s’agit du même voyageur ou d’un homonyme.",en:"Check whether this is the same traveller or a different person with the same name.",ar:"تحققوا مما إذا كان المسافر نفسه أو شخصاً آخر يحمل الاسم نفسه."}[props.locale])}</p></div>{typeof reviewCheck.similarApplicationId==="string"&&/^[0-9a-f-]{36}$/i.test(reviewCheck.similarApplicationId)?<a className="booking-link" href={`/portal/applications/${encodeURIComponent(reviewCheck.similarApplicationId)}`} target="_blank" rel="noopener noreferrer">{({fr:"Consulter le dossier ↗",en:"View application ↗",ar:"عرض الطلب ↗"}[props.locale])}</a>:null}</div>:null}
          <div className="checkout-documents">
            <div className="checkout-doc-heading"><h3>{t.summaryDocuments}</h3>{requiredDocs.length>0&&<span className="checkout-count"><bdi>{completedDocs}/{requiredDocs.length}</bdi> {intake.count}</span>}<button type="button" className="checkout-edit" disabled={pending||uncertain} onClick={()=>editStep(2)} aria-label={ui.edit+" · "+t.summaryDocuments}><CheckoutIcon kind="edit"/><span>{ui.edit}</span></button></div>
            {preparing!==null&&<p role="status" className="booking-muted">{preparingLabel(props.locale)}</p>}
            {fileError?<p role="alert" className="booking-warning" data-testid="checkout-file-error">{fileError}</p>:null}
            {requirements.length===0?<p className="booking-muted">{t.noDocumentsRequired}</p>:<div className="checkout-gallery" data-single={requirements.length===1} role="group" aria-label={t.summaryDocuments}>
              {requirements.map(r=>{
                const attached=files[r.documentTypeId]??[];
                return <div className="checkout-document" key={r.documentTypeId}>
                  <div className="checkout-document-label">
                    <strong>{r.name}</strong>
                  </div>
                  {attached.length?attached.map((f,i)=><button key={i} type="button" className="checkout-document-preview" disabled={pending} onClick={()=>setReviewFile(f)} aria-label={ui.preview+" · "+r.name+" · "+f.name}><CheckoutThumbnail file={f} active={step===3}/><span className="checkout-file-caption"><span title={f.name} dir="auto">{f.name}{optimized.current.has(f)?" · "+preparedLabel(props.locale):""}</span><CheckoutIcon kind="expand"/></span></button>):<div className="checkout-missing"><CheckoutIcon kind="file"/><span>{r.required?checkout.missing:ui.optional}</span></div>}
                  <label className="checkout-replace intake-picker" data-disabled={pending||uncertain}>
                    <CheckoutIcon kind="edit"/><span>{attached.length>1?checkout.replaceAll:attached.length?checkout.replace:checkout.add}</span>
                    <input className="sr-only" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" disabled={pending||uncertain} aria-label={(attached.length>1?checkout.replaceAll:attached.length?checkout.replace:checkout.add)+" · "+r.name} onChange={e=>{if(!submittingRef.current&&!pending)onFileChange(r.documentTypeId,e.currentTarget.files);e.currentTarget.value=""}}/>
                  </label>
                </div>;
              })}
            </div>}
            <small className="checkout-verify">{intake.agent}</small>
          </div>
        </div>
        <aside className="booking-side checkout-payment">
          <h2>{ui.payment}</h2><div className="booking-product"><small>{ux.payment}</small><strong className="booking-price"><bdi>{visa?formatDZD(visa.fee):"—"}</bdi></strong></div>
          {!uncertain && <div className="booking-rule"><p className="booking-line"><span>{t.currentBalance}</span><strong><bdi>{formatDZD(displayedBalance)}</bdi></strong></p><p className="booking-line"><span>{t.balanceAfter}</span><strong className={canAfford?undefined:"booking-warning"}><bdi>{canAfford?formatDZD(afterNum):"—"}</bdi></strong></p></div>
          }
          {!uncertain && <p className="booking-muted">{t.chargeNote}</p>}
          <ProgrammeTerms visa={visa} locale={props.locale}/>
          <div className="booking-preflight" aria-live="polite">
            {!reviewCheck||reviewCheck.status==="checking"?<p className="booking-muted">{preflightText.checking}</p>:reviewCheck.status==="unavailable"?<div className="booking-line"><p className="booking-warning">{preflightText.unavailable}</p><button type="button" className="booking-link" disabled={pending} onClick={()=>{setPreflight(null);setPreflightRetry(n=>n+1)}}>{preflightText.retry}</button></div>:quoteChanged?<div><p className="booking-warning">{reviewCheck.catalogueChanged?ops.changed:preflightText.changed}</p><button type="button" className="booking-link" disabled={pending} onClick={()=>window.location.reload()}>{preflightText.refresh}</button></div>:null}
          </div>
          {sending&&transfer?<div className="agency-v2-submit-progress" role="status" aria-live="polite"><strong>{transfer.phase==="files"?`${progressCopy.files} · ${progressCopy.received} ${transfer.done} / ${transfer.total}`:progressCopy.confirm}</strong>{transfer.phase==="files"&&transfer.total>0?<progress aria-label={progressCopy.files} value={transfer.done} max={transfer.total}/>:null}{transfer.phase==="files"?<details className="core-transfer-details"><summary>{t.documents}</summary>{requirements.filter(r=>(files[r.documentTypeId]??[]).length>0).map(r=><div key={r.documentTypeId}><span>{r.name}</span><bdi>{transferItems[r.documentTypeId]??0}/{(files[r.documentTypeId]??[]).length}</bdi></div>)}</details>:null}<p>{progressCopy.notice}</p></div>:null}
          {expiryBlocked?<p className="booking-warning" role="alert">{guardText.block} <button type="button" className="booking-link" onClick={()=>editStep(1)}>{ui.edit}</button></p>:null}
          {!pending&&checkoutGuidance&&(identityBlock||documentsBlock||sessionRecovery||catalogueRecovery)?<div className="checkout-guidance" id="checkout-guidance" role="status" aria-live="polite"><strong>{guidance.remaining}</strong><p>{checkoutGuidance}</p>{identityBlock?<button type="button" className="booking-link" onClick={()=>editStep(1)}>{guidance.fix}</button>:documentsBlock?<button type="button" className="booking-link" onClick={()=>{editStep(2)}}>{guidance.editFiles}</button>:null}</div>:null}
          {uncertain&&!pending ? <RequestRecovery<string>
            locale={props.locale} attempt={idempotencyKey} read={requestReceipt} received={openReceipt}
            amount={visa?formatDZD(visa.fee):undefined}
            retry={!checkoutGuidance&&reviewReady&&canAfford ? ()=>{
              const form=formRef.current;
              if(form) void submit(form,true);
            } : undefined}
          /> : canAfford||!reviewReady?<button type="submit" className="btn-primary w-full" disabled={pending||Boolean(checkoutGuidance)||!reviewReady||!canAfford} aria-describedby={!pending&&(identityBlock||documentsBlock||sessionRecovery||catalogueRecovery)?"checkout-guidance":undefined} data-testid="wizard-submit">{preparing!==null?preparingLabel(props.locale):sending?(checking?copy.checking:t.submitting):<>{interrupted?copy.again:visa&&Number(visa.fee)>0?{fr:"Confirmer et payer",en:"Confirm and pay",ar:"تأكيد ودفع"}[props.locale]:t.submitApplication} · <bdi>{visa?formatDZD(visa.fee):"—"}</bdi></>}</button>:<><p className="booking-warning">{t.insufficientTitle} · <bdi>{formatDZD(missing)}</bdi></p><a href={topupHref} className="btn-primary" data-testid="wizard-topup-cta" target="_blank" rel="noopener noreferrer">{t.requestTopup} <span aria-hidden="true">↗</span></a><p className="booking-muted">{guidance.keep}</p><button type="button" className="btn-secondary w-full" disabled={pending} onClick={()=>{setPreflight(null);setPreflightRetry(n=>n+1)}}>{({fr:"Actualiser le solde",en:"Refresh balance",ar:"تحديث الرصيد"}[props.locale])}</button></>}
        </aside>
      </section>


      {step===3&&<div className="booking-footer" data-step={step}>
        <button type="button" onClick={goBack} disabled={pending||uncertain} className="btn-secondary">
          <span className="directional" aria-hidden>←</span> {t.back}
        </button>
      </div>}
      <dialog ref={reviewDialog} className="booking-review-dialog" onClose={()=>setReviewFile(null)} onCancel={()=>setReviewFile(null)} aria-label={ui.preview}>
        {reviewFile?<><div className="booking-dialog-head"><strong dir="auto">{reviewFile.name}</strong>{step===3&&checkoutFileIndex>=0&&checkoutFiles.length>1?<div className="checkout-dialog-navigation"><button type="button" className="btn-secondary" disabled={checkoutFileIndex===0} onClick={()=>setReviewFile(checkoutFiles[checkoutFileIndex-1]??null)}>{checkout.previous}</button><small><bdi>{checkoutFileIndex+1}/{checkoutFiles.length}</bdi></small><button type="button" className="btn-secondary" disabled={checkoutFileIndex===checkoutFiles.length-1} onClick={()=>setReviewFile(checkoutFiles[checkoutFileIndex+1]??null)}>{checkout.next}</button></div>:null}{reviewFile.type.startsWith("image/")?<button type="button" className="btn-secondary" onClick={()=>setZoom(v=>!v)}>{zoom?assist.fit:ux.full}</button>:null}<button type="button" className="btn-secondary" onClick={()=>{try{reviewDialog.current?.close()}catch{reviewDialog.current?.removeAttribute("open")}setReviewFile(null)}}>{ux.close}</button></div><div className="booking-dialog-body" data-zoom={zoom}><DocumentCrashBoundary key={checkoutFileIndex+":"+reviewFile.lastModified} locale={props.locale} fallback={ui.unavailable}><SafeDocumentPreview file={reviewFile} locale={props.locale}/></DocumentCrashBoundary></div></>:null}
      </dialog>
    </form>
  );
}

function CheckoutIcon({kind}:{kind:"edit"|"expand"|"file"}){
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{kind==="edit"?<><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/></>:kind==="expand"?<path d="M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6"/>:<><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/></>}</svg>;
}
function CheckoutThumbnail({file,active}:{file:File;active:boolean}){
  const image=/^image\/(jpeg|png|webp)$/.test(compatibleMime(file.name,file.type));
  const entry=useSafeObjectUrl(file,active&&image);
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[file]);
  const url=entry?.url??"";
  const extension=(file.name.split(".").pop()??"").slice(0,5).toUpperCase();
  return <span className="checkout-thumb" aria-hidden="true">{image&&url&&!failed?<img src={url} alt="" loading="lazy" decoding="async" onError={()=>{setFailed(true);reportUploadFailure("preview","PREVIEW_UNAVAILABLE",file)}}/>:<span className="checkout-file-glyph"><svg viewBox="0 0 48 60" width="42" height="52" fill="none"><path d="M7 2h24l10 10v46H7z" fill="#fff" stroke="#a9b8c5" strokeWidth="1.4"/><path d="M31 2v11h10M14 23h20M14 30h20M14 37h16" stroke="#a9b8c5" strokeWidth="1.4" strokeLinecap="round"/></svg><span>{extension||"FILE"}</span></span>}</span>;
}
