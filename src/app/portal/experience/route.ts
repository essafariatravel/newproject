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
