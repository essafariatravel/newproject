// This file is also used by the sign-in and MFA forms. No server imports.
// This grammar cannot encode a URL, a credential or an arbitrary query.
// These identifiers are routing hints. They confer no access whatsoever.
const uuid='[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
const record=new RegExp('^('+uuid+')$');
const anchor='#essafaria/';
export function mailTarget(key){
  if(typeof key!=='string'||key.length>100||/[^a-zA-Z0-9/-]/.test(key))return null;
  const parts=key.split('/'),[action,id,request]=parts;
  if(parts.length!==(action==='pieces'?3:2)||!id)return null;
  if(action==='recharge'&&/^TOP-\d{4}-\d{6}$/.test(id))return '/portal/wallet?tab=recharges&rq='+id;
  if(action==='credit'&&/^WLT-\d{4}-\d{6}$/.test(id))return '/portal/wallet?q='+id;
  if(!record.test(id))return null;
  const dossier='/portal/applications/'+id;
  switch(action){
    case 'dossier':return dossier;
    case 'conversation':return dossier+'?tab=messages';
    case 'pieces':return request&&record.test(request)?dossier+'?tab=documents#request-'+request:null;
    case 'visa':return dossier+'#official-decision';
    case 'verification':return '/admin/billing?topup='+id+'#topup-'+id;
    default:return null;
  }
}

// No next/return URL, cookie, local storage or shared state across tabs.
// The login service always decides the authenticated role and required steps.
export function resumeMail(home,fragment){
  if(!['/admin','/portal','/mfa','/change-password'].includes(home)||typeof fragment!=='string'||!fragment.startsWith(anchor))return home;
  const target=mailTarget(fragment.slice(anchor.length));
  if(!target)return home;
  if(home==='/change-password')return home+fragment;
  if(home==='/mfa')return target.startsWith('/admin/')?home+fragment:home;
  return target.startsWith(home+'/')?target:home;
}
export function mailFragment(key){
  return mailTarget(key)?anchor+key:'';
}
