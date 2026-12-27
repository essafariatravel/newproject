// Dedicated Preview only. Google grants a short-lived token in the owner’s browser.
// No token, OAuth secret or code is sent to this application. No database access.
import { randomBytes } from "node:crypto";
import { internalSample } from "@/lib/visa-os-gmail/gmail.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const env = process.env;
  const host = env.VERCEL_URL;
  if (env.VERCEL_ENV !== "preview" || env.VERCEL_GIT_COMMIT_REF !== "codex/isolated-clean-preview-gmail-20261227" ||
      !host || !/^newproject-[a-z0-9]+-essafaria-travel-s-projects\.vercel\.app$/.test(host) ||
      request.headers.get("host") !== host || env.VISA_OS_GMAIL_ACCESS === "1" || env.VISA_OS_GMAIL_UPDATES === "1") {
    return new Response(null, {status:404, headers:{"Cache-Control":"no-store"}});
  }
  const nonce = randomBytes(20).toString("base64");
  const sample = internalSample();
  const document = `<!doctype html>
<html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ESSAFARIA VISA OS · Essai interne</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{max-width:660px;margin:8vh auto;padding:28px;font:16px/1.55 system-ui;color:#10233b;background:#fafaf8}
header{font-weight:700;letter-spacing:.05em;border-bottom:1px solid #c9cfd6;padding-bottom:24px}
small{color:#a73430;letter-spacing:.06em;font-weight:650}h1{font-size:clamp(28px,5vw,42px);line-height:1.15;letter-spacing:-.04em;margin:12px 0}
main{margin:40px 0}p{color:#44556b}dl{margin:28px 0}dt{font-weight:650}dd{margin:0 0 13px;overflow-wrap:anywhere}
input,button{font:inherit;border-radius:8px;padding:12px 16px;width:100%;display:block;margin:8px 0 18px}
input{border:1px solid #9baabc}button{background:#10233b;color:#fff;border:none;cursor:pointer;font-weight:600}
button:disabled{opacity:.55;cursor:default}output{font-weight:600}
</style>
<header>ESSAFARIA VISA OS</header><main><small>PREVIEW PRIVÉE</small>
<h1>Tester la messagerie</h1><p>Un seul message fictif sera envoyé à la boîte de l’équipe.
Aucune agence ne sera contactée. Google autorise uniquement l’envoi pour cet essai.</p>
<dl><dt>Expéditeur</dt><dd>ESSAFARIA VISA OS &lt;notifications@essafariavoyages.com&gt;</dd>
<dt>Destinataire</dt><dd>info@essafariavoyages.com</dd><dt>Réponses</dt><dd>visa@essafariavoyages.com</dd></dl>
<label for="client">Identifiant public du client Google de test</label>
<input id="client" autocomplete="off" spellcheck="false" placeholder="Identifiant se terminant par .apps.googleusercontent.com">
<button disabled id="send">Autoriser et envoyer le test interne</button><output id="status" role="status">Connexion à Google…</output></main>
<script nonce="${nonce}" src="https://accounts.google.com/gsi/client"></script>
<script nonce="${nonce}">
(() => {
  const send=document.getElementById('send'), id=document.getElementById('client'), status=document.getElementById('status');
  const key='visa-os-self-test-v1', scope='https://www.googleapis.com/auth/gmail.send';
  function stop(message){send.disabled=true;status.textContent=message}
  function ready(message){send.disabled=false;status.textContent=message}
  if(localStorage.getItem(key))return stop('Un essai a déjà été lancé depuis cette page. Vérifiez la boîte Gmail.');
  if(!window.google?.accounts?.oauth2)return stop('Service d’autorisation Google indisponible.');
  ready('Le jeton temporaire reste entre ce navigateur et Google.');
  send.onclick=()=>{
    if(send.disabled||localStorage.getItem(key))return;
    const client_id=id.value.trim();
    if(!/^988090627402-[a-zA-Z0-9_-]{12,100}\\.apps\\.googleusercontent\\.com$/.test(client_id))return ready('Vérifiez l’identifiant public du projet de test.');
    stop('En attente de votre autorisation Google…');
    const client=google.accounts.oauth2.initTokenClient({
      client_id,scope,login_hint:'info@essafariavoyages.com',hd:'essafariavoyages.com',prompt:'consent',include_granted_scopes:false,
      error_callback:()=>ready('Autorisation interrompue avant envoi. Vérifiez la fenêtre Google.'),
      callback:async grant=>{
        if(grant.error||grant.scope!==scope||!grant.access_token)return ready('Autorisation absente ou différente du droit d’envoi demandé.');
        if(localStorage.getItem(key))return stop('Essai déjà lancé.');
        localStorage.setItem(key,'pending');stop('Transmission à Gmail…');
        try{
          const res=await fetch('https://gmail.googleapis.com/gmail/v1/users/info%40essafariavoyages.com/messages/send',{
            method:'POST',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
            headers:{'Content-Type':'application/json',Authorization:'Bearer '+grant.access_token},
            body:JSON.stringify(${JSON.stringify(sample)}),signal:AbortSignal.timeout(15000)
          });
          if([400,401,403,404,429].includes(res.status)){
            localStorage.removeItem(key);return ready('Gmail a refusé le test. Code HTTP '+res.status+'.');
          }
          if(res.status===200 && typeof (await res.json()).id==='string'){
            localStorage.setItem(key,'accepted');return stop('Test accepté par Gmail. Vérifiez la réception et le champ de réponse.');
          }
        }catch{}finally{grant.access_token=''}
        stop('Réponse incertaine. Contrôlez les éléments envoyés avant toute nouvelle tentative.');
      }
    });
    client.requestAccessToken();
  };
})();
</script></html>`;
  return new Response(document, {headers:{
    "Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer",
    "X-Robots-Tag":"noindex, nofollow","Cross-Origin-Opener-Policy":"same-origin-allow-popups",
    "Content-Security-Policy":`default-src 'none'; script-src 'nonce-${nonce}' https://accounts.google.com/gsi/client; connect-src https://accounts.google.com https://gmail.googleapis.com; frame-src https://accounts.google.com; style-src 'nonce-${nonce}' https://accounts.google.com/gsi/style; img-src https://accounts.google.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  }});
}
