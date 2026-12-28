// Server-only, no application/agency state. All client data leaves the server
// only for the official Google authorization and token endpoints.
import { randomBytes, createHash, createCipheriv, createDecipheriv } from 'node:crypto';
import { serverDeliveryProbe } from '../gmail.mjs';

const scope = 'https://www.googleapis.com/auth/gmail.send';
const route = '/api/visa-os-mail-server';
const branch = 'codex/isolated-clean-preview-gmail-20261227';
const cookieName = '__Host-visa-mail-pilot';
const neverCache = {'Cache-Control':'private, no-store, max-age=0', 'Referrer-Policy':'no-referrer',
  'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://accounts.google.com"};
const digest = s => createHash('sha256').update(s).digest('base64url');
const random = () => randomBytes(32).toString('base64url');
const fixedEvent = 'edcc022e-08f1-4d0c-b635-85cd352c94c4';
const safeCookie = (value,seconds) => cookieName+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+seconds;

function config(req) {
  const e=process.env, host=e.VERCEL_URL, seal=e.VISA_OS_MAIL_PREVIEW_SEAL_KEY;
  if(e.VERCEL_ENV!=='preview'||e.VISA_OS_GMAIL_MODE!=='internal-test'||e.VERCEL_GIT_COMMIT_REF!==branch||e.DATABASE_SCHEMA!=='visa_os_preview'
    || !host||!/^newproject-[a-z0-9]+-essafaria-travel-s-projects\.vercel\.app$/.test(host)
    ||req.headers.get('host')!==host ||e.VISA_OS_GMAIL_ACCESS==='1'||e.VISA_OS_GMAIL_UPDATES==='1'
    || e.VISA_OS_GMAIL_REGISTRATIONS==='1'||e.VISA_OS_GMAIL_STAFF==='1'
    || !/^[\w-]{43}$/.test(seal||'')||!e.VISA_OS_MAIL_PREVIEW_TO) return null;
  return {origin:'https://'+host,key:Buffer.from(seal,'base64url')};
}

function seal(cfg,kind,payload) {
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',cfg.key,iv);
  cipher.setAAD(Buffer.from(branch+'|'+kind));
  const bytes=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final()]);
  return ['v1',iv.toString('base64url'),bytes.toString('base64url'),cipher.getAuthTag().toString('base64url')].join('.');
}
function open(cfg,kind,record) {
  if(typeof record!=='string'||record.length>32768||!/^v1\.[\w-]{16}\.[\w-]+\.[\w-]{22}$/.test(record))throw Error();
  const [,iv,data,tag]=record.split('.');
  const decipher=createDecipheriv('aes-256-gcm',cfg.key,Buffer.from(iv,'base64url'),{authTagLength:16});
  decipher.setAAD(Buffer.from(branch+'|'+kind));
  decipher.setAuthTag(Buffer.from(tag,'base64url'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data,'base64url')),decipher.final()]).toString('utf8'));
}

async function stateOf(pool) {
  const {rows:[r]}=await pool.query(`SELECT
    EXISTS (SELECT 1 FROM visa_os_mail_preview.oauth_connection WHERE singleton) AS registered,
    EXISTS (SELECT 1 FROM visa_os_mail_preview.portal_send_reservations WHERE event_id=$1::uuid) AS attempted`,[fixedEvent]);
  if(typeof r?.registered!=='boolean'||typeof r?.attempted!=='boolean')throw Error();
  return r;
}
const flash = {
  registered:'Test accepté par Gmail. Autorisation serveur enregistrée.',
  renewed:'Accès renouvelé avec le jeton enregistré. Aucun autre message envoyé.',
  auth_failed:'Le renouvellement Google a échoué. Aucun envoi.',
  blocked:'Configuration incomplète. Aucun envoi.',
  duplicate:'Essai déjà réservé. Renvoi bloqué.',
  quota:'Le plafond de la Preview est atteint.',
  reservation_failed:'Compteur indisponible. Test bloqué.',
  denied:'La demande OAuth n’a pas été acceptée par Google.',
  stale:'Session expirée ou déjà utilisée.',
  exchange:'Échange du code refusé. Vérifier le client et l’adresse de retour.',
  scope:'Autorisation incomplète. Le droit d’envoi et le renouvellement sont requis.',
  recorded_error:'Test accepté. Vérifier le stockage avant toute autre action.',
  unavailable:'Vérification indisponible. Contrôler les réservations avant toute nouvelle tentative.',
  unknown:'Essai déjà réservé. Vérifier Gmail sans renvoyer.',
  rejected:'Gmail a refusé ce message. Le renvoi est bloqué.',
  throttled:'Limite Google atteinte. Renvoi bloqué.',
};
// Keep Origin on same-site form POST. Cross-site OAuth redirects retain no-referrer.
const html=(title,body,headers={},status=200)=>new Response(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Messagerie · ESSAFARIA VISA OS</title>
<style>*{box-sizing:border-box}body{max-width:650px;margin:9vh auto;color:#10233b;font:16px/1.55 system-ui;padding:24px;background:#fafaf8}
header{font-weight:720;border-bottom:1px solid #c9cfd6;padding-bottom:20px;margin-bottom:36px}
small{font-size:12px;color:#9b302b;font-weight:650;letter-spacing:.065em}h1{font-size:clamp(25px,5vw,38px);line-height:1.14;margin:12px 0 20px;letter-spacing:-.04em}
p{color:#415468}label{font-weight:600}input,button{display:block;width:100%;font:inherit;padding:13px 15px;border-radius:8px;border:1px solid #9baabc;margin:7px 0 20px}button{cursor:pointer;background:#10233b;color:white;border:none;font-weight:600;margin-top:26px}
</style><header>ESSAFARIA VISA OS</header><main><small>PREVIEW PRIVÉE</small><h1>${title}</h1>${body}</main></html>`,
  {status,headers:{...neverCache,'Referrer-Policy':'same-origin','Content-Type':'text/html; charset=utf-8',...headers}});
const back=(cfg,outcome)=>new Response(null,{status:303,headers:{...neverCache,
  Location:cfg.origin+route+'?result='+(Object.hasOwn(flash,outcome)?outcome:'unavailable'),'Set-Cookie':safeCookie('',0)}});

async function begin(req,pool,cfg) {
  if(req.headers.get('origin')!==cfg.origin||req.headers.get('sec-fetch-site')!=='same-origin'
    ||!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get('content-type')||'')
    ||Number(req.headers.get('content-length'))>4096)return new Response(null,{status:403,headers:neverCache});
  const state=await stateOf(pool);
  const body=await req.text();
  if(body.length>4096)return back(cfg,'blocked');
  const fields=new URLSearchParams(body);
  if(fields.get('action')==='check'&&state.registered){
    const {rows:[stored]}=await pool.query('SELECT sealed_refresh_token FROM visa_os_mail_preview.oauth_connection WHERE singleton');
    const creds=open(cfg,'credential',stored.sealed_refresh_token);
    return back(cfg,await serverDeliveryProbe(pool,creds,true));
  }
  if(state.registered||state.attempted)return back(cfg,'duplicate');
  const cid=fields.get('id')?.trim(),secret=fields.get('credential')?.trim();
  if(fields.get('action')!=='authorize'||!/^988090627402-[\w-]{12,100}\.apps\.googleusercontent\.com$/.test(cid||'')
    ||!secret||!/^[!-~]{12,256}$/.test(secret))return back(cfg,'blocked');
  const nonce=random(),verifier=random();
  const pending=seal(cfg,'session|'+cfg.origin,{cid,secret,nonce,verifier,until:Date.now()+600000});
  await pool.query("DELETE FROM visa_os_mail_preview.setup_nonce WHERE expires_at<=statement_timestamp()");
  await pool.query("INSERT INTO visa_os_mail_preview.setup_nonce(nonce_hash,expires_at) VALUES($1,statement_timestamp()+interval '10 minutes')",[digest(nonce)]);
  const params=new URLSearchParams({client_id:cid,redirect_uri:cfg.origin+route,response_type:'code',scope,
    access_type:'offline',prompt:'consent',include_granted_scopes:'false',login_hint:'info@essafariavoyages.com',
    hd:'essafariavoyages.com',state:nonce,code_challenge:digest(verifier),code_challenge_method:'S256'});
  return new Response(null,{status:303,headers:{...neverCache,'Set-Cookie':safeCookie(pending,600),
    Location:'https://accounts.google.com/o/oauth2/v2/auth?'+params}});
}

async function finish(req,pool,cfg,params) {
  const encoded=req.headers.get('cookie')?.split(/;\s*/).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  let session;
  try{session=open(cfg,'session|'+cfg.origin,encoded);}catch{return back(cfg,'stale');}
  if(Date.now()>=session.until||params.get('state')!==session.nonce||params.getAll('state').length!==1)return back(cfg,'stale');
  const used=await pool.query('DELETE FROM visa_os_mail_preview.setup_nonce WHERE nonce_hash=$1 AND expires_at>statement_timestamp() RETURNING 1',[digest(session.nonce)]);
  if(used.rowCount!==1)return back(cfg,'stale');
  const code=params.get('code');
  if(params.has('error')||!code||code.length>4096||params.getAll('code').length!==1)return back(cfg,'denied');
  const state=await stateOf(pool);
  if(state.registered||state.attempted)return back(cfg,'duplicate');
  let grant;
  try{
    const res=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
      body:new URLSearchParams({code,client_id:session.cid,client_secret:session.secret,
        redirect_uri:cfg.origin+route,code_verifier:session.verifier,grant_type:'authorization_code'}),
      headers:{'content-type':'application/x-www-form-urlencoded'},signal:AbortSignal.timeout(8000),
      cache:'no-store',redirect:'error',credentials:'omit'});
    if(!res.ok)return back(cfg,'exchange');
    grant=await res.json();
  }catch{return back(cfg,'exchange');}
  if(grant?.scope!==scope||grant.token_type!=='Bearer'||typeof grant.refresh_token!=='string'||
     !/^[!-~]{10,4096}$/.test(grant.refresh_token))return back(cfg,'scope');
  const creds={VISA_OS_GMAIL_CLIENT_ID:session.cid,VISA_OS_GMAIL_CLIENT_SECRET:session.secret,VISA_OS_GMAIL_REFRESH_TOKEN:grant.refresh_token};
  const record=seal(cfg,'credential',creds);
  // Renew first. The pinned Gmail user must accept the single fixed-address probe.
  const result=await serverDeliveryProbe(pool,creds);
  if(result!=='accepted')return back(cfg,result);
  try {
    const saved=await pool.query('INSERT INTO visa_os_mail_preview.oauth_connection(singleton,sealed_refresh_token) VALUES(true,$1) ON CONFLICT DO NOTHING RETURNING 1',[record]);
    return back(cfg,saved.rowCount===1?'registered':'recorded_error');
  } catch {return back(cfg,'recorded_error');}
}

export async function handleServerMail(req,pool) {
  const cfg=config(req);
  if(!cfg)return new Response(null,{status:404,headers:neverCache});
  try {
    if(req.method==='POST')return await begin(req,pool,cfg);
    if(req.method!=='GET')return new Response(null,{status:405,headers:neverCache});
    const params=new URL(req.url).searchParams;
    if(['code','state','error'].some(k=>params.has(k)))return await finish(req,pool,cfg,params);
    const state=await stateOf(pool);
    const result=params.get('result');
    const msg=Object.hasOwn(flash,result)&&(!['registered','renewed'].includes(result)||state.registered)?'<p role="status">'+flash[result]+'</p>':'';
    if(state.registered)return html('Autorisation serveur enregistrée',msg+'<p>Le test unique est verrouillé. Le contrôle ci-dessous renouvelle l’accès sans envoyer de message.</p><form method="post" action="'+route+'"><button name="action" value="check">Vérifier le renouvellement</button></form>');
    if(state.attempted)return html('Essai déjà réservé',msg+'<p>Vérifier les éléments envoyés. Aucun renvoi automatique.</p>');
    return html('Autoriser le serveur Gmail',msg+`<p>Autorisation d’envoi seule pour info@essafariavoyages.com. Un test sans lien ni dossier sera envoyé à la boîte de contrôle définie sur le serveur. Aucun envoi aux agences.</p>
      <form method="post" action="${route}" autocomplete="off">
      <label>Identifiant du client Web Google<input required name="id" autocomplete="off" spellcheck="false" maxlength="180"></label>
      <label>Secret du client Google<input type="password" name="credential" autocomplete="new-password" required maxlength="256"></label>
      <p>Ces données seront chiffrées par le serveur. Ne saisissez pas votre mot de passe Google.</p>
      <button name="action" value="authorize">Autoriser avec Google et tester une fois</button></form>`);
  }catch{return html('Contrôle indisponible','<p>Vérifiez le compteur de la Preview avant de recommencer.</p>',{},503);}
}
