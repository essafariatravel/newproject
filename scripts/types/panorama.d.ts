// Contracts shared by the classic scripts assembled by experience/script.
// This file is checked by tsconfig.panorama.json only.
declare const photos: Record<string,string>;
declare const icons: Record<string,string>;
declare const logo:string;
declare const lagoon32:string;

type PanoramaActionName="channels"|"bulletin"|"requestReceipt"|"catalogue"|"history"|"parts"|"refresh"|
  "activity"|"notifications"|"seen"|"send"|"replace"|"cancel"|"topupReceipt"|"topup"|"passportSearch"|
  "caseIdentity"|"person"|"personSummary"|"favorites"|"preferences"|"language"|"contact"|"logo"|
  "removeLogo"|"security"|"revoke"|"logout";
type PanoramaSection="agency"|"cases"|"people"|"notices"|"messages"|"finance"|"contact";
type PanoramaSession={authenticated:boolean;idleDeadlineAt:string;absoluteExpiresAt:string;serverNow:string};
type PanoramaReceipt={applicationId:string;reference?:string};
type PanoramaOfferSelection={visaTypeId:string;countryId:string;expectedCatalogue:string;expectedFee:string};
type PanoramaTraveller={attempt:string;name:string;passport:string;expiry:string;nationality:string;
  profileId?:string;notes:string;files:{sha256:string;token:string}[]};
type PanoramaOrder={sent?:boolean;rejected?:boolean}&(
  {path:"/api/agency/groups";request:PanoramaOfferSelection&{id:string;members:PanoramaTraveller[]}}|
  {path:"/api/agency/requests";request:PanoramaOfferSelection&{attempt:string;locale:string;travellerProfileId?:string;
   passportNumber:string;passportExpiry:string;notes:string;fullName:string;nationality:string;tokens:string[]}}
);
type PanoramaTransfer={sent:boolean;request:{attempt:string;amount:number;note:string;file:File}};
type PanoramaError={code?:string;status?:number;feedback?:string};
type PanoramaChoice={
  personId?:string;resume?:boolean;draftRef?:string;program?:string;id36?:string;
  travellers32?:number;group?:boolean;departure34?:string;identity34?:object[];
};
type PanoramaDraft={
  country:string;draftRef:string;personId?:string;program:string;name:string;group:boolean;
  count:number;id36:string;entries:number;names:string[];departure:string;keep:boolean;
};
type PanoramaDayOptions={min?:string;max?:string;value?:string;label?:string;onSelect:(value:string)=>void};
type PanoramaRangeOptions={from:string;to:string;onSelect:(from:string,to:string)=>void};
type PanoramaAction=(button:HTMLButtonElement,action:string,value:string,inside?:boolean)=>boolean|void;
type PanoramaNotice={title:string;titleEn:string;titleAr:string};
type PanoramaFieldId="vsNative35"|"vsSearch"|"dsFiles35"|"dsCountryQ34"|"recipient3"|"searchMsg3"|"countryQuery"|"newsQuery"|"caseSearch"|"cxamount"|"cxfile"|"dsBatch"|"dsField"|"glob3"|"keep36"|"noteSearch3"|"place32"|
 "pr-addr"|"pr-consent"|"pr-logo"|"pr-news"|"pr-search"|"pr-service"|"pr-sound"|"pr-tel"|"vsFind"|"vsImport"|"vsName"|"vsPass";
type PanoramaId<K extends string>=
 K extends "prMail"? HTMLTextAreaElement & {remember34?:()=>void}:
 K extends "vsMemo"|"writeBody3"|"dsReason"?HTMLTextAreaElement:
 K extends "dsSwitch35"|"vsCompare0"|"vsCompare1"|"vsList"|"pr-ref"|"pr-subject"|"pr-topic"|"dsScope"|"dsDensity"|"vsNat"?HTMLSelectElement:
 K extends "dsSend"|"resetFilters"?HTMLButtonElement:
 K extends PanoramaFieldId|`dsFile34-${number}`?HTMLInputElement:HTMLElement;
type PanoramaQuery<K extends string>=
 K extends "details"|"#prAnswers details[open]"?HTMLDetailsElement:
 K extends ".prFav select"?HTMLSelectElement:
 K extends ".restoreMsg34"?HTMLTextAreaElement:
 K extends "[data-dsbox]"|"#vsSearch"?HTMLInputElement:
 K extends "input:not([type=hidden]):not([disabled]),textarea,select"?HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement:
 K extends `[data-do${string}]`|`[data-step=${string}]`|`[data-vs=${string}]`|".sbtn"?HTMLButtonElement:
 K extends `${string},${string}`?HTMLElement:
 K extends `input${string}`?HTMLInputElement:
 K extends `textarea${string}`?HTMLTextAreaElement:
 K extends `select${string}`?HTMLSelectElement:
 K extends `button${string}`?HTMLButtonElement:
 K extends `img${string}`?HTMLImageElement:HTMLElement;

interface Window {
  webkitAudioContext:typeof AudioContext;
  lastPrograms3:Record<string,string>;
  nextVisa3:PanoramaChoice|null;
  extraTranslations3:string;
  afterRequest35:(record:object,next?:object)=>void;
  onClientAction?:PanoramaAction;
}
declare function includeNoticeLabels(notices:PanoramaNotice[]):void;
declare function renderProfile3():void;
declare function profile3(key?:string):void;
declare function helpContact3(ref?:string):void;
declare function agencyName31():string;
declare function currentVisaSelection():{id36:string;count:number;offer:string|null}|undefined;
declare function startVisa(country:string):void;
declare function syncVisaBalance35():void;
declare function rememberVisa3():void;
declare function drafts36():PanoramaDraft[];
declare function draft32(country:string):PanoramaDraft|undefined;
declare function removeLocal36(id:string):(()=>void)|undefined;
declare function visaDraft3():PanoramaDraft|null;
declare function resetVisaDrafts():void;
declare function openCalendar(anchor:HTMLElement,opts:PanoramaDayOptions):void;
declare function openRangeCalendar(anchor:HTMLElement,opts:PanoramaRangeOptions):void;
declare function dismissCalendar():void;
declare function syncFinance():void;
declare function resetClients3():void;
declare function renderPeople():void;
declare function showPerson3(profileId?:string,tab?:string):void;
declare function renderWallet():void;
declare function openBank3():void;
declare function openCapacity35():void;
declare function openRecharge3(amount?:number,note?:string):void;
declare function showTransactions(reference?:string):void;
declare function openRecharge33(ref?:string):void;
declare function receiptFromCase(id:string):void;
declare function receiptAction36(ref:string):string;
declare function clearView36():void;
declare function resetHome32():void;
declare function addTranslations3(rows:string):void;
declare function applyLanguage3(locale:string):void;
declare function translate3(value:string):string;
declare function accountAction3(...args:Parameters<PanoramaAction>):ReturnType<PanoramaAction>;
declare function refineAction31(...args:Parameters<PanoramaAction>):ReturnType<PanoramaAction>;
declare function landingAction32(...args:Parameters<PanoramaAction>):ReturnType<PanoramaAction>;
declare function linksAction33(...args:Parameters<PanoramaAction>):ReturnType<PanoramaAction>;
