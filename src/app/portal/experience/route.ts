import { monitorAgency } from "@/lib/agency-observability";
import { randomBytes } from "node:crypto";
import { portalPageUser } from "@/lib/page-auth";
import { safeTravellerRenewals } from "@/lib/traveller-renewals";
import { artwork } from "./artwork";
import { readWorkspace } from "./workspace";
import { experienceEnabled,experiencePath } from "./routing";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const headers={
  "Cache-Control":"private, no-store, max-age=0",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer",
  "X-Robots-Tag":"noindex, nofollow, noarchive",
};

export async function GET(request:Request){
  if(!experienceEnabled())return new Response(null,{status:404,headers});
  // A document handler does not inherit layout.tsx. Keep membership, password
  // renewal, traveller reminders and permission checks at this boundary.
  const member=await portalPageUser();
  return monitorAgency("workspace",async()=>{
  await safeTravellerRenewals(member);
  const lang=new URL(request.url).searchParams.get("lang")??undefined;
  const [art,data]=await Promise.all([artwork(),readWorkspace(member,lang)]);
  const nonce=randomBytes(20).toString("base64");
  const initial=JSON.stringify(data).replace(/[<>&\u2028\u2029]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
  const locale=data.preferences.lang;
  return new Response(`<!DOCTYPE html><html lang="${locale}" dir="${locale==="ar"?"rtl":"ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>ESSAFARIA Visa OS · Panorama 03.6</title>
<link rel="preload" as="script" href="${experiencePath}/script" nonce="${nonce}">
${art.style}<style>
.desk .workspace { grid-template-rows:auto minmax(0,1fr) }
.desk .queueHead.dsListHead { grid-column:1/-1; display:flex; align-items:center; flex-wrap:nowrap; gap:16px; padding:0; min-height:0; border-block-end:1px solid var(--line) }
.desk .workspace .inbox { padding-block-start:10px }
.desk .dsScopes { display:flex; align-items:stretch; gap:clamp(16px,2vw,32px); margin-inline-end:auto }
.desk .dsScope { position:relative; display:flex; align-items:center; justify-content:center; gap:8px; min-height:52px; padding:0 3px; color:#526379; font-size:15px; font-weight:600; line-height:1.35; background:none; border:0; border-radius:0; cursor:pointer }
.desk .dsScope bdi { color:inherit; font-size:14px; font-weight:550; font-variant-numeric:tabular-nums }
.desk .dsScope:hover,.desk .dsScope[aria-pressed=true] { color:#0b263d }
.desk .dsScope[aria-pressed=true]::after { content:""; position:absolute; inset-inline:0; inset-block-end:-1px; height:3px; border-radius:2px; background:currentColor }
.desk .dsScope:focus-visible { outline:2px solid #12588f; outline-offset:-3px; border-radius:4px }
.desk .dsListHead .tiny { flex:none; min-height:44px; margin:0; padding-inline:6px; font-weight:600 }
.desk .dsResultCount { font-size:14px; font-variant-numeric:tabular-nums }
.desk .dsResultCount:not(.dsCountVisible) { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%) }
@media(max-width:960px){
 .desk .workspace { grid-template-rows:auto auto }
 .desk .dsScope { min-height:48px }
 .desk .dsListHead .dsResultCount { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%) }
}
@media(max-width:700px){
 .desk .queueHead.dsListHead { gap:4px }
 .desk .dsScopes { flex:1; gap:5px; justify-content:space-around }
 .desk .dsScope { flex-direction:column; gap:1px; padding:5px 2px; min-height:52px; font-size:14px }
 .desk .dsScope bdi { font-size:13px }
 .desk .dsListHead .tiny { min-width:40px; justify-content:center }
 .desk .dsListHead #sortby { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%) }
 .desk .workspace .inbox { max-height:clamp(300px,46dvh,430px); padding-inline:0; border-inline:0 }
}
@media(max-width:430px){
 body[data-route=cases] .shell #top .topnav { max-width:100%; gap:clamp(1px,1vw,4px); justify-content:space-between }
 body[data-route=cases] .shell #top .topnav button { padding-inline:1px; font-size:clamp(12px,3.6vw,14px) }
 .desk .dsPages .ico-btn { min-width:44px; min-height:44px; flex:none }
 .desk .dsPages { padding-inline:0; gap:4px }
 .desk .dsPages span { min-width:0; text-align:center }
}
@media(max-width:365px){
 .desk .dsScope { font-size:13px; padding-inline:0 }
 .desk .dsScopes { gap:3px }
}
.rec .caseTracking { display:flex; flex-wrap:wrap; align-items:center; gap:5px 8px; margin-block:8px 12px; color:#526379; font-size:14px; line-height:1.5 }
.rec .caseTracking strong { display:inline-flex; align-items:center; gap:6px; color:#99400e; font-weight:600; margin-inline-start:auto }
.queueRow time .caseLate { color:#99400e; font-size:13px; font-weight:600 }
@media(max-width: 560px){ .rec .caseTracking strong { flex-basis:100% } }
/* Keep the two original columns within the message pane on narrow screens. */
.thread-index { display: none }
@media (max-width: 750px) {
  .post3 {
    grid-template-columns: min(350px, 100%) 100%;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    overscroll-behavior-x: contain;
  }
  .post3 > * { scroll-snap-align: start }
  .post3 #room3 { padding-inline: 3px }
  .post3 .thread-index { display: inline-flex; order: -1 }
  .post3 .roomHead3, .post3 .roomHead3 .row, .post3 .writer3 .between { flex-wrap: wrap }
  .post3 .roomHead3 > div:first-of-type { flex: 1 0 50% }
  .post3 .writer3 .between { gap: 4px }
  .post3 .thread3 time { white-space: nowrap }
  [dir=rtl] .post3 .thread-index svg { transform: scaleX(-1) }
  .post3 .thread3 small, .post3 .roomHead3 .mini3 { overflow-wrap: anywhere }
}
@media (max-width: 379px) {
  .post3 .postLeft3, html[lang=ar] .post3 .postLeft3 { padding-inline: 3px }
  .post3 .postLeft3 .chips3 { flex-wrap: wrap }
  .post3 .postLeft3 .chips3 button { padding-inline: 4px }
}
@media (max-width: 350px) {
  body .shell #top .topnav { gap: 2px }
  body .shell #top .topnav button { padding-inline: 2px; font-size: 13px }
}
@media (max-width: 400px) {
  .vsOffer::before { inset-inline: -3.8vw }
}

/* Documents and requested files */
.dsReplace34 .dsMap6:empty,.dsReplace34 .dsReview6[hidden]{display:none}
.dsReplace34 .dsMap6{width:100%;min-width:0}
.dsMap6 label{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:10px;margin-top:7px;font-size:15px}
.dsMap6 select.field{width:100%;min-width:0;min-height:44px;text-overflow:ellipsis}
.dsReplace34 .dsReview6{min-height:44px;cursor:pointer}
.dsReplace34 #dsHint35,.dsReplace34 .dsError34,.dsReplace34 .dsBlocked6{overflow-wrap:anywhere}
.dsReplace34 .dsInput34 .sbtn,.dsLibrary .dsFileBtn,.dsLibrary .ico-btn,.dsLibrary .dsFix{min-height:44px}
.dsLibrary .ico-btn{min-width:44px}
.dsLibrary .dsLibQuery .find,.dsLibrary .dsLibQuery input{min-width:0}
@media(max-width:1120px){
 .dsLibrary .dsLibQuery{flex-wrap:wrap}
 .dsLibrary .docTabs33{order:5;flex:0 0 100%;margin:0}
 .dsLibrary .dsLibTable table,.dsLibrary .dsLibTable tbody{display:block;min-width:0;width:100%}
 .dsLibrary .dsLibTable thead{position:absolute;clip-path:inset(50%);height:1px;width:1px;overflow:hidden;white-space:nowrap}
 .dsLibrary .dsLibTable tbody tr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto 44px;grid-template-areas:"file person state download" "format date state download";column-gap:12px;align-items:center;border-bottom:1px solid var(--line);padding:10px 0}
 .dsLibrary .dsLibTable td{border:0;padding:0;min-width:0;overflow-wrap:anywhere}
 .dsLibrary .dsLibTable td:first-child{grid-area:file}
 .dsLibrary .dsLibTable td:nth-child(2){grid-area:person}
 .dsLibrary .dsLibTable td:nth-child(3){grid-area:state}
 .dsLibrary .dsLibTable td:nth-child(4){grid-area:format;color:var(--muted)}
 .dsLibrary .dsLibTable td:nth-child(5){grid-area:date;color:var(--muted)}
 .dsLibrary .dsLibTable td:last-child{grid-area:download}
 .dsLibrary .docTabs33 button,.dsLibrary .dsPages button,.dsLibrary .dsLibQuery button.qbutton,.dsLibrary .resetq{min-height:44px}
 .dsLibrary .dsPages button{min-width:44px}
}
@media(max-width:720px){
 .dsLibrary .deskTop{flex-wrap:wrap;gap:8px}
 .dsLibrary .dsLibQuery{display:grid;grid-template-columns:minmax(0,1fr) 46px;gap:8px}
 .dsLibrary .dsLibQuery .find,.dsLibrary .docTabs33{grid-column:1/-1;width:100%}
 .dsLibrary .dsLibQuery .qbutton{min-width:0;justify-content:space-between}
 .dsLibrary .docTabs33 button{flex:1;min-width:0;padding:5px 2px;flex-wrap:wrap;font-size:14px;gap:4px;overflow-wrap:anywhere}
 .dsLibrary .dsLibTable tbody tr{grid-template-columns:minmax(0,1fr) auto 44px;grid-template-areas:"file file download" "person person person" "state state state" "format date date";gap:6px 8px;padding-block:14px}
 .dsLibrary .dsLibTable .dsFileBtn span b,.dsLibrary .dsLibTable .dsFileBtn span small{white-space:normal;overflow-wrap:anywhere;line-height:1.35}
 .dsLibrary .dsLibTable td:nth-child(4),.dsLibrary .dsLibTable td:nth-child(5){font-size:14px}
 .dsLibrary .dsLibTable td:nth-child(5){text-align:end}
 .dsReplace34 .dsInput34,.dsReplace34 .dsTop35{flex-wrap:wrap;gap:6px}
 .dsReplace34 .dsInput34 .sbtn{flex:1 1 150px;max-width:100%}
 .dsReplace34 .dsInput34 .tiny{min-height:44px}
}

#roomMatches6[hidden]{display:none}
#fly .bellPair6{background:var(--soft);border-radius:12px;padding-bottom:2px}
#fly .bellPair6 .pick{min-width:0;white-space:normal}
#fly .bellPair6 .pick>span{min-width:0;overflow-wrap:anywhere}
#fly .bellPair6 .tiny{display:flex;align-items:center;gap:7px;min-height:44px;padding:0 13px;margin-inline-start:22px}
#fly .bellPair6 .tiny:hover{background:#e5eef6}
#noteList3 [data-do="moreNotices6"]{display:flex;justify-content:center;gap:9px;align-items:center;min-height:44px;margin:14px auto}

.vsProfiles .vsPerson{height:auto;min-height:52px;padding-block:6px}
.vsProfiles .vsPerson>span:last-child{min-width:0}
.vsIdentity6{display:block;font-size:13px;line-height:1.35;font-weight:500;color:#45576c;white-space:normal;overflow-wrap:anywhere}
.vsFund6{display:flex;flex-wrap:wrap;gap:0 16px;align-items:center;margin:0 0 9px}
.vsFund6 p{width:100%;font-size:14px;line-height:1.4;color:#485e74;margin:0}
.vsFund6 button{padding-inline:0;text-align:start;white-space:normal;min-height:38px}
.vsRoot .vsLabel .vsNote6,.vsPane .vsNote6{display:block;white-space:normal;overflow-wrap:anywhere;line-height:1.38;font-size:14px;color:#486078;margin-block-start:4px}
.vsFiles .vsFile:has(.vsNote6),.vsFiles .vsFileName:has(.vsNote6){height:auto;min-height:60px;padding-block:5px}
.vsProfiles .vsPerson{max-width:100%;text-align:start;white-space:normal;overflow-wrap:anywhere}
.firstVisa6{max-width:100%;text-align:start;white-space:normal}
.guideVisa6 ol{padding-inline-start:1.4em;display:grid;gap:16px;line-height:1.5;margin:8px 0 24px}
.guideVisa6 li::marker{font-weight:700;color:var(--ink)}
.destName32{min-width:0;overflow-wrap:anywhere}
.destName32 small,.answer32 .totalPrice6{display:block;margin-top:3px;font-size:14px;line-height:1.35}
.answer32 .cost32{text-align:end}
.countryGrid33 .pick:has(.totalPrice6),.countryGrid33 .pick:has(small+small){height:auto;min-height:91px}
.countryGrid33 .pick>span:last-child{min-width:0;white-space:normal;overflow-wrap:anywhere}
@media(max-width:520px){
.answer32:has(.totalPrice6){display:grid;grid-template-columns:auto minmax(0,1fr) auto}
.answer32:has(.totalPrice6) .cost32{grid-column:2/-1;text-align:start;margin-inline:0!important;white-space:normal;width:100%}
.answer32:has(.totalPrice6) .totalPrice6{display:inline;margin-inline-start:9px}
.countryGrid33 .pick .miniPhoto33{width:64px;height:56px}
}

</style></head><body><header class="shell"><div class="wrap top" id="top"></div></header>
<main class="wrap" id="view"></main>
<div id="overlay"></div><div id="fly"></div><div id="alerts" role="status" aria-live="polite"></div>
<script type="application/json" id="workspace-data" nonce="${nonce}">${initial}</script>
<script id="panorama-picker-keys" nonce="${nonce}">
if(CSS.supports("selector(select:open)"))window.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&document.querySelector("select:open"))event.stopPropagation();
},true);
</script><script src="${experiencePath}/script" nonce="${nonce}"></script>
<noscript>Activez JavaScript pour accéder à votre espace agence.</noscript>
${art.notices}</body></html>`,{
    headers:{...headers,"Content-Type":"text/html; charset=utf-8",
      "Content-Security-Policy":`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; font-src data:; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:; frame-src blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`}
  });
  });
}
