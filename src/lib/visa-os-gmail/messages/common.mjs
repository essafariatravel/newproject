import { mailTarget } from './links.mjs';
import { randomUUID } from 'node:crypto';
import { artwork } from './artwork.mjs';
import { ink } from './ink.mjs';
import { isStillImage } from './still-image.mjs';

export const ORIGIN = 'https://visa.essafariavoyages.com';
export const OFFLINE = 'https://preview.example.invalid';
// Best-effort spacing between the safe snippet and the body. Mail clients
// can choose their own excerpt, so sensitive details still stay in the portal.
export const snippetEnd = '\u200c\u00a0'.repeat(72);
export const support = 'visa@essafariavoyages.com';
export function requireFact(ok) { if(!ok) throw new TypeError('MAIL_FACT_INVALID'); }
export function clean(value,optional=false) {
  if(optional && (value==null || value===''))return '';
  requireFact(typeof value==='string' && value.trim().length>0 && value.length<=600);
  // Do not let visible values alter reading order, add headers, or auto-link URLs.
  requireFact(!/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]|(?:https?:|www\.|mailto:|\/\/)/i.test(value));
  return value.trim().replace(/\s+/g,' ');
}
export const escape = x => String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ltr = x => `<span dir="ltr" style="unicode-bidi:isolate">${escape(x)}</span>`;
export function art(keys) {
  return keys.map(key=>{
    const a=artwork[key]??ink[key];
    requireFact(a && isStillImage(a.mime,Buffer.from(a.data,'base64')));
    return {id:key+'.'+randomUUID()+'@essafaria', ...a};
  });
}
export const lang = locale => locale==='ar'||locale==='en'?locale:'fr';
export const words = locale => (fr,en,ar) => locale==='ar'?ar:locale==='en'?en:fr;
export function dateTime(date,locale,zone=true) {
  requireFact(date instanceof Date && Number.isFinite(date.getTime()));
  const t=words(locale);
  const opts={timeZone:'Africa/Algiers',numberingSystem:'latn'};
  const day=new Intl.DateTimeFormat(locale==='en'?'en-GB':locale,{...opts,dateStyle:'long'}).format(date);
  const time=new Intl.DateTimeFormat('fr-FR',{...opts,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
  return day+t(' à ',' at ','، ')+(locale==='fr'?time.replace(':','\u00a0h\u00a0'):time)+
    (zone?t(', heure d’Alger',', Algiers time',' بتوقيت الجزائر'):'');
}
export function money(amount,currency,locale) {
  requireFact(typeof amount==='string' && /^\d{1,15}(?:\.\d{1,2})?$/.test(amount) && /[1-9]/.test(amount));
  requireFact(typeof currency==='string' && /^[A-Z]{3}$/.test(currency));
  const [int,fraction='']=amount.split('.');
  const number=new Intl.NumberFormat(locale==='fr'?'fr-FR':'en-GB').format(BigInt(int));
  return number+(Number(fraction)?(locale==='fr'?',':'.')+fraction.padEnd(2,'0'):'')+'\u00a0'+currency;
}
export function mask(address) {
  const [user,domain]=address.split('@');
  return user.slice(0,1)+'•••@'+domain;
}
export function securePath(input,now=Date.now()) {
  const {type,path,expiresAt,facts}=input;
  const registered=type==='REGISTRATION_ACTIVATION'||(type==='ACTIVATION_REMINDER'&&!facts?.renew);
  const reset=type==='PASSWORD_RESET'||type==='ACTIVATION';
  if(!registered&&!reset) {
    requireFact(path==null&&expiresAt==null);
    return '';
  }
  const ttl=registered?72:24;
  requireFact(typeof path==='string' && (registered?/^\/activate\/[\w-]{43}$/:/^\/reset-access\/[\w-]{43}$/).test(path));
  requireFact(expiresAt instanceof Date && expiresAt.getTime()>=now+60_000 && expiresAt.getTime()<=now+ttl*3_600_000+1000);
  return path;
}
export function destination(input,origin,now) {
  requireFact(origin===ORIGIN||origin===OFFLINE);
  const {type,facts}=input;
  const access=securePath(input,now);
  if(access)return origin+access;
  const to=key=>{
    requireFact(!!mailTarget(key));
    return origin+'/ouvrir/'+key;
  };
  const dossier=()=>{requireFact(typeof facts.applicationId==='string'&&/^[a-f0-9-]{36}$/.test(facts.applicationId));return facts.applicationId;};
  switch(type) {
    case 'REGISTRATION_RECEIVED':case 'PASSWORD_CHANGED':return '';
    case 'ACCOUNT_READY':return origin+'/login';
    case 'WALLET_TOPUP_DECIDED':return to('recharge/'+facts.reference);
    case 'REFUND_CREDITED':return to('credit/'+facts.ledgerReference);
    case 'CANCELLATION_APPROVED':
      dossier();
      return facts.refund?to('credit/'+facts.refund.ledgerReference):to('dossier/'+facts.applicationId);
    case 'TOPUP_REQUESTED':return to('verification/'+facts.topupId);
    case 'ACTIVATION_REMINDER':requireFact(facts.renew===true);return origin+'/forgot-password?invitation=renew';
    case 'MESSAGE_POSTED':return to('conversation/'+dossier());
    case 'DOCUMENT_REQUESTED':case 'MISSING_DOCUMENTS':return to('pieces/'+dossier()+'/'+facts.requestId);
    case 'VISA_READY':return to('visa/'+dossier());
    case 'FIRST_SUBMISSION':case 'APPLICATION_SUBMITTED':
      return facts.next==='documents'?to('pieces/'+dossier()+'/'+facts.requestId):to('dossier/'+dossier());
    case 'APPLICATION_DECISION':case 'CANCELLATION_REFUSED':
      return to('dossier/'+dossier());
    default:throw Error('MAIL_UNSUPPORTED');
  }
}
