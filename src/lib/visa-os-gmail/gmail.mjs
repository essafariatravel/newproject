// Server-only. No third-party mail SDK and no access to the inbox.
import { mailEnvironment } from './mail-runtime.mjs';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { design } from './messages/layout.mjs';
import { composePortalMessage } from './messages/compose.mjs';
import { reservePreviewSend } from './preview/reserve-preview-send.mjs';
import { reservePortalSend } from './limites/reserve-portal-send.mjs';

const ACCOUNT = 'info@essafariavoyages.com';
const ORIGIN = 'https://visa.essafariavoyages.com';
const FROM = 'ESSAFARIA VISA OS <notifications@essafariavoyages.com>';
const REPLY = 'visa@essafariavoyages.com';
const OAUTH = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/gmail.send';
// Pin the Google user. A token for another mailbox must not silently change the sender.
const SEND = 'https://gmail.googleapis.com/gmail/v1/users/' + encodeURIComponent(ACCOUNT) + '/messages/send';
const ACCESS = ['ACTIVATION', 'REGISTRATION_ACTIVATION', 'PASSWORD_RESET', 'REGISTRATION_FOLLOWUP'];
import { UPDATE_TYPES as UPDATES } from './messages/catalog.mjs';
const registrations = ['REGISTRATION_RECEIVED','REGISTRATION_DECLINED','REGISTRATION_INFORMATION','REGISTRATION_FOLLOWUP'];
const staffOnly = ['RECOVERY_REQUESTED','REGISTRATION_FILES_RECEIVED','REGISTRATION_SUBMITTED',
  'APPLICATION_ASSIGNED','DOCUMENT_REQUEST_FULFILLED','TOPUP_REQUESTED','CANCELLATION_REQUESTED'];
const secretNames = ['VISA_OS_GMAIL_CLIENT_ID', 'VISA_OS_GMAIL_CLIENT_SECRET', 'VISA_OS_GMAIL_REFRESH_TOKEN'];

export function gmailReadiness(env = mailEnvironment()) {
  const missing = [];
  if (env.TRANSACTIONAL_EMAIL_PROVIDER !== 'gmail-api') missing.push('TRANSACTIONAL_EMAIL_PROVIDER=gmail-api');
  for (const key of secretNames) {
    if (typeof env[key] !== 'string' || !/^[!-~]{1,4096}$/.test(env[key])) missing.push(key);
  }
  const pilot = env.VERCEL_ENV === 'preview' && env.VISA_OS_GMAIL_MODE === 'internal-test'
    && env.DATABASE_SCHEMA === 'visa_os_preview' && env.VERCEL_GIT_COMMIT_REF === 'codex/isolated-clean-preview-gmail-20261227'
    && env.VISA_OS_GMAIL_STAFF !== '1' && env.VISA_OS_GMAIL_REGISTRATIONS !== '1'
    && typeof env.VERCEL_URL === 'string' && /^[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL || '')
    && (!env.TRANSACTIONAL_EMAIL_APP_ORIGIN || env.TRANSACTIONAL_EMAIL_APP_ORIGIN === 'https://' + env.VERCEL_URL)
    && env.VISA_OS_GMAIL_ACCESS !== '1' && env.VISA_OS_GMAIL_UPDATES !== '1';
  const live = env.VERCEL_ENV === 'production' && env.VISA_OS_GMAIL_MODE === 'transactional'
    && env.DATABASE_SCHEMA === 'visa_os' && !env.VISA_OS_MAIL_PREVIEW_SEAL_KEY && !env.VISA_OS_MAIL_PREVIEW_TO
    && env.VERCEL_GIT_COMMIT_REF !== 'codex/isolated-clean-preview-gmail-20261227'
    && env.TRANSACTIONAL_EMAIL_APP_ORIGIN === ORIGIN
    && (env.VISA_OS_GMAIL_ACCESS === '1' || env.VISA_OS_GMAIL_UPDATES === '1');
  if (!pilot && !live) missing.push('GMAIL_MODE_OR_ORIGIN_INVALID');
  return {ready: missing.length === 0, provider: 'gmail-api', missing};
}

function recipient(address) {
  if (typeof address !== 'string' || address.length > 254 || /[^!-~]/.test(address)) return false;
  const parts = address.split('@');
  if (parts.length !== 2) return false;
  const [user, domain] = parts;
  // Deliberately narrow syntax. Unusual addresses stay on the manual path.
  if (!/^[a-zA-Z0-9_+%.-]{1,64}$/.test(user) || /^\.|\.$|\.\./.test(user)) return false;
  return domain.includes('.') && domain.split('.').every(part =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part));
}

function encodedSubject(value) {
  const words = [];
  let chunk = '';
  for (const c of value) {
    if (Buffer.byteLength(chunk + c) > 42) {
      words.push(chunk);
      chunk = '';
    }
    chunk += c;
  }
  words.push(chunk);
  return words.map(w => '=?UTF-8?B?' + Buffer.from(w).toString('base64') + '?=').join('\r\n ');
}

function mime(input) {
  const {to, type, locale, path, expiresAt} = input;
  if (!recipient(to)) throw new TypeError('RECIPIENT_INVALID');
  if (ACCESS.includes(type) && (!(expiresAt instanceof Date) || expiresAt.getTime() < Date.now() + 60000)) {
    throw new TypeError('ACCESS_LIFETIME_TOO_SHORT');
  }
  const {subject, text} = type === 'DELIVERY_PROBE' ? {
    subject: 'Test de réception — ESSAFARIA VISA OS',
    text: 'Bonjour,\n\nCe message vérifie la réception des e-mails du portail ESSAFARIA VISA OS. Aucune action n’est nécessaire.\n\nESSAFARIA TRAVEL',
  } : composePortalMessage({type, locale, path, expiresAt, audience:input.audience});

  const headers = [
    'From: ' + FROM,
    'Reply-To: ' + REPLY,
    'To: ' + to,
    'Date: ' + new Date().toUTCString(),
    'Subject: ' + encodedSubject(subject),
    'MIME-Version: 1.0',
    'Auto-Submitted: auto-generated',
  ];
  const fold = data => data.match(/.{1,76}/g).join('\r\n');
  const encoded = value => fold(Buffer.from(value.replace(/\r?\n/g, '\r\n')).toString('base64'));
  const plain = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', encoded(text)];
  if (type === 'INTERNAL_TEST' || type === 'DELIVERY_PROBE') {
    headers.push(...plain, '');
  } else {
    const {html,images}=design({type,locale,audience:input.audience,text});
    // A readable fallback first. The HTML alternative owns the inline pictures.
    const alt='a_'+randomUUID(), related='r_'+randomUUID();
    headers.push('Content-Type: multipart/alternative; boundary="'+alt+'"','',
      '--'+alt,...plain,
      '--'+alt,'Content-Type: multipart/related; boundary="'+related+'"','',
      '--'+related,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',encoded(html));
    for (const img of images) {
      headers.push('--'+related,'Content-Type: '+img.mime,'Content-ID: <'+img.id+'>',
        'Content-Disposition: inline','Content-Transfer-Encoding: base64','',fold(img.data));
    }
    headers.push('--'+related+'--','--'+alt+'--','');
  }
  return Buffer.from(headers.join('\r\n')).toString('base64url');
}

// Fixed self-test. No request data, account link or customer information.
export function internalSample() {
  return { raw: mime({to: ACCOUNT, type: 'INTERNAL_TEST', locale: 'fr'}) };
}

// No network or external input. The Preview contract checks the very same MIME builder.
export function specimen(type, locale, audience, now = Date.now()) {
  const route = {ACTIVATION:'reset-access', PASSWORD_RESET:'reset-access',
    REGISTRATION_ACTIVATION:'activate',REGISTRATION_FOLLOWUP:'agency/verification'};
  if (!UPDATES.includes(type) && !ACCESS.includes(type)) throw new TypeError('SPECIMEN_TYPE');
  const access = ACCESS.includes(type) ? {path:'/'+route[type]+'/'+'x'.repeat(43), expiresAt:new Date(now+1800000)} : {};
  return mime({type,locale,audience,to:'qa@example.invalid',...access});
}

function post(url, headers, body, timeoutMs) {
  return fetch(url, {method:'POST', redirect:'error', cache:'no-store', credentials:'omit',
    headers, body, signal: AbortSignal.timeout(timeoutMs)});
}

async function accessToken(env) {
  const res = await post(OAUTH, {'content-type':'application/x-www-form-urlencoded'}, new URLSearchParams({
    client_id: env.VISA_OS_GMAIL_CLIENT_ID,
    client_secret: env.VISA_OS_GMAIL_CLIENT_SECRET,
    refresh_token: env.VISA_OS_GMAIL_REFRESH_TOKEN,
    grant_type: 'refresh_token',
  }), 5000);
  if (!res.ok) throw new Error('OAUTH_FAILED');
  const data = await res.json();
  if (data?.token_type !== 'Bearer' || typeof data.access_token !== 'string'
    || !/^[!-~]{1,4096}$/.test(data.access_token)
    || (data.scope !== undefined && data.scope !== SCOPE)
    || !Number.isFinite(data.expires_in) || data.expires_in <= 30) throw new Error('OAUTH_INVALID');
  return data.access_token;
}

// Never include Google error bodies, addresses, raw MIME, or OAuth data in results.
// The caller is a trusted server module, never a browser or public webhook.
export async function sendGmail(pool, input) {
  const env = mailEnvironment();
  if (!gmailReadiness(env).ready) return 'disabled';
  const {type, eventId} = input;
  if (env.VERCEL_ENV === 'preview') {
    if (type !== 'INTERNAL_TEST' || input.to !== ACCOUNT || input.path != null || input.expiresAt != null) return 'blocked';
  } else if (!(ACCESS.includes(type) && env.VISA_OS_GMAIL_ACCESS === '1') &&
             !(UPDATES.includes(type) && env.VISA_OS_GMAIL_UPDATES === '1')) return 'blocked';
  if ((input.audience === 'staff' && env.VISA_OS_GMAIL_STAFF !== '1') ||
      (staffOnly.includes(type) && input.audience !== 'staff') ||
      (registrations.includes(type) && env.VISA_OS_GMAIL_REGISTRATIONS !== '1') ||
      (UPDATES.includes(type) && (input.path != null || input.expiresAt != null))) return 'blocked';
  let raw;
  try { raw = mime(input); } catch { return 'invalid'; }
  try {
    const reserve = env.VERCEL_ENV === 'preview' ? reservePreviewSend : reservePortalSend;
    const slot = await reserve(pool, eventId);
    if (!slot.allowed) return slot.reason;
  } catch { return 'reservation_failed'; }
  let token;
  try { token = await accessToken(env); } catch { return 'auth_failed'; }
  if (ACCESS.includes(type) && input.expiresAt.getTime() <= Date.now() + 15000) return 'expired';
  return submitRaw(raw, token);
}

async function submitRaw(raw, token) {
  try {
    const res = await post(SEND, {'content-type':'application/json', authorization: 'Bearer ' + token},
      JSON.stringify({raw}), 8000);
    if (res.status === 429) return 'throttled';
    if (res.status === 403) {
      const err = await res.json().catch(() => null);
      const reason = err?.error?.errors?.[0]?.reason;
      return ['userRateLimitExceeded','rateLimitExceeded','dailyLimitExceeded','quotaExceeded'].includes(reason)
        ? 'throttled' : 'rejected';
    }
    if ([400, 401, 404].includes(res.status)) return 'rejected';
    if (res.status !== 200) return 'unknown';
    const data = await res.json();
    return typeof data?.id === 'string' && /^[a-zA-Z0-9_-]{1,256}$/.test(data.id) ? 'accepted' : 'unknown';
  } catch { return 'unknown'; }
}

// The caller supplies only the credentials obtained with the one-time consent.
// This function never accepts an arbitrary recipient, content or event id.
export async function serverDeliveryProbe(pool, credentials, refreshOnly = false) {
  const env = mailEnvironment();
  if (env.VERCEL_ENV !== 'preview' ||
      env.VERCEL_GIT_COMMIT_REF !== 'codex/isolated-clean-preview-gmail-20261227' ||
      env.DATABASE_SCHEMA !== 'visa_os_preview' || env.VISA_OS_GMAIL_ACCESS === '1' ||
      env.VISA_OS_GMAIL_UPDATES === '1' || !recipient(env.VISA_OS_MAIL_PREVIEW_TO)) return 'blocked';
  let token;
  try { token = await accessToken(credentials); } catch { return 'auth_failed'; }
  if (refreshOnly) return 'renewed';
  const raw = mime({type:'DELIVERY_PROBE', to:env.VISA_OS_MAIL_PREVIEW_TO});
  try {
    const slot = await reservePreviewSend(pool,'edcc022e-08f1-4d0c-b635-85cd352c94c4');
    if (!slot.allowed) return slot.reason;
  } catch { return 'reservation_failed'; }
  return submitRaw(raw, token);
}
