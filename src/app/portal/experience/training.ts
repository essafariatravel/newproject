import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { referenceDigest } from "./artwork";

// Optional "Tester les 32 parcours". Never send any part of the workspace
// into this document. It runs in an opaque origin without network access.
export async function trainingDocument(reset=false) {
  const [bytes,fields]=await Promise.all([
    readFile(join(process.cwd(),"src/app/portal/panorama-03-6/ESSAFARIA-Panorama-03.6.html")),
    readFile(join(process.cwd(),"src/app/portal/panorama-03-6/fields.css"),"utf8")
  ]);
  if (createHash("sha256").update(bytes).digest("hex")!==referenceDigest) throw Error("Unknown guide");
  const bindings=`
    if(CSS.supports("selector(select:open)"))window.addEventListener("keydown",event=>{
      if(event.key==="Escape"&&document.querySelector("select:open"))event.stopPropagation();
    },true);
    const leaveGuide=()=>window.parent.postMessage("panorama:exit","*");
    document.addEventListener("click",event=>{
      const button=event.target.closest("[data-do]");
      if(!button)return;
      if(button.dataset.do==="exitTest"||button.dataset.do==="logout3"&&!window.activeTest3){
        event.preventDefault();event.stopImmediatePropagation();leaveGuide()
      }
    },true);
    boot();
    go("test");
    ${reset?'window.testAction3(null,"replayAsk");':""}
    window.parent.postMessage("panorama:ready","*");`;
  const html=bytes.toString("utf8");
  // Keep the signed document's restrictive meta CSP, notably connect-src 'none'.
  if(!html.includes("connect-src 'none'")||!html.includes("form-action 'none'"))throw Error("Unsafe guide");
  return {guide:html.replace("</head>",()=>`<style id="panorama-fields">${fields}</style></head>`)
    .replace("<script>",'<script nonce="__PANORAMA_FRAME_NONCE__">')
    .replace("\nboot();\n</script>",()=>bindings+"\n</script>")
    .replace("if(!window.activeTest3||['test','out'].includes(route)||!b)return;",
      "if(['test','out'].includes(route)||!b)return;")
    .replace("nn(activeTest3)","(window.activeTest3?nn(window.activeTest3):'Guide')")};
}
