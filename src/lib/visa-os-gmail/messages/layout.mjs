// Only curated strings and the canonical URL already authorized by the text composer.
// Never pass a case description, recipient, decision, amount or note to the layout.
import {randomUUID} from 'node:crypto';
import {editorial} from './editorial.mjs';
import {lead} from './lead.mjs';
import {pictures} from './pictures.mjs';
import {approvalPicture} from './approval-picture.mjs';
import {isStillImage} from './still-image.mjs';

const direction = {
  REGISTRATION_RECEIVED: ['alger','welcome'], REGISTRATION_SUBMITTED: ['terminal','brief'],
  REGISTRATION_INFORMATION: ['arcade','brief'], REGISTRATION_FOLLOWUP: ['arcade','secure'],
  REGISTRATION_FILES_RECEIVED: ['terminal','brief'], REGISTRATION_APPROVED: ['approval','welcome'],
  REGISTRATION_DECLINED: ['dunes','brief'], REGISTRATION_ACTIVATION: ['approval','welcome'],
  AGENCY_ONBOARDED: ['approval','welcome'], ACTIVATION: ['arcade','secure'],
  ACCOUNT_READY: ['shore','welcome'], RECOVERY_REQUESTED: ['arcade','secure'],
  PASSWORD_RESET: ['arcade','secure'], PASSWORD_CHANGED: ['facade','secure'],
  APPLICATION_SUBMITTED: ['terminal','welcome'], APPLICATION_ASSIGNED: ['terminal','brief'],
  STATUS_CHANGED: ['wake','welcome'], MESSAGE_POSTED: ['shore','brief'],
  APPLICATION_DECISION: ['alger','welcome'], APPLICATION_COMPLETED: ['wing','welcome'],
  DOCUMENTS_REQUIRED: ['terminal','brief'], DOCUMENT_REQUESTED: ['arcade','brief'],
  DOCUMENT_REQUEST_FULFILLED: ['shore','brief'], DOCUMENT_ACCEPTED: ['wake','welcome'],
  DOCUMENT_REJECTED: ['dunes','brief'], RESUBMISSION_REQUIRED: ['terminal','brief'],
  CANCELLATION_REQUESTED: ['terminal','brief'], CANCELLATION_APPROVED: ['shore','brief'],
  CANCELLATION_REFUSED: ['dunes','brief'], TOPUP_REQUESTED: ['facade','finance'],
  WALLET_TOPUP_DECIDED: ['facade','finance'], WALLET_ADJUSTED: ['facade','finance'],
  PRICE_ADJUSTED: ['dunes','finance'], APPLICATION_CREATED: ['terminal','welcome'],
  REGISTRATION_REJECTED: ['dunes','brief'],
};
const copy = {
  fr:{agency:'Espace agence',staff:'Équipe',access:'Portail B2B', steps:['Demande reçue','Examen','Réponse'],license:'Licence'},
  en:{agency:'Agency portal',staff:'Staff',access:'Partner portal',steps:['Received','Review','Response'],license:'Licence'},
  ar:{agency:'مساحة الوكالة',staff:'الفريق',access:'بوابة الشركاء',steps:['استلام الطلب','المراجعة','الرد'],license:'رخصة'},
};
const table = 'role="presentation" cellspacing="0" cellpadding="0" border="0"';
const font = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const navy = '#0b2038';
const red = '#b22c31';
const escape = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const assets = new Map();
function photo(name) {
  if (!assets.has(name)) {
    const mime = name === 'logo' || name === 'approval' ? 'image/png' : 'image/jpeg';
    const bytes = Buffer.from(name === 'approval' ? approvalPicture : pictures[name],'base64url');
    if (!isStillImage(mime, bytes)) throw new TypeError('MAIL_STILL_IMAGE_REQUIRED');
    assets.set(name,{mime,data:bytes.toString('base64')});
  }
  return {id:randomUUID()+'@visa.essafariavoyages.com',...assets.get(name)};
}

export function design({type,locale,audience,text}) {
  const lang=typeof locale==='string' ? /^(fr|en|ar)(?:-[a-z]{2})?$/i.exec(locale)?.[1]?.toLowerCase()??'fr' : 'fr';
  const rtl=lang==='ar', dir=rtl?'rtl':'ltr', side=rtl?'right':'left', end=rtl?'left':'right';
  const family=rtl?'Tahoma, Arial, sans-serif':font;
  const c=copy[lang];
  const [scene,style]=type==='ACTIVATION' && audience==='agency'
    ? direction.REGISTRATION_ACTIVATION : direction[type];
  const background=scene==='approval'?'#ffffff':'#f3f5f7';
  const [logo,hero]=[photo('logo'),photo(scene)];
  const {section,heading,action}=editorial(type,lang,audience);
  const intro=lead(type,lang,audience);
  const parts=text.split('\n\n');
  const href=parts[2]?.startsWith('https://')?parts[2]:'';
  const lifetime=parts.length===6?parts[3]:'';
  const note=parts[parts.length-2];
  if (!!href!==!!action || !intro || !note || (href && !/^https:\/\/visa\.essafariavoyages\.com\/(?:admin|portal|(?:activate|reset-access)\/[a-zA-Z0-9_-]{20,90}|agency\/verification\/[a-zA-Z0-9_-]{43})$/.test(href))) throw new TypeError('MAIL_ACTION_INVALID');
  const finance=style==='finance',welcome=style==='welcome',secure=style==='secure';
  const mast=audience==='staff'?c.staff:(type.startsWith('REGISTRATION_')||secure?c.access:c.agency);
  const banner=(inset=false)=>`<tr><td class="${inset?'inset':''}" style="padding:${inset?'0 44px 32px':'0'};line-height:0;font-size:0;"><img src="cid:${hero.id}" width="${inset?552:640}" alt="" style="display:block;width:100%;height:auto;max-width:100%;border:0;"></td></tr>`;
  const eyebrow=`<table ${table} dir="${dir}"><tr><td width="24" valign="middle" style="width:24px;"><table ${table} width="24"><tr><td bgcolor="${finance?'#f48782':red}" height="2" style="height:2px;line-height:2px;font-size:1px;">&nbsp;</td></tr></table></td><td style="padding-${side}:10px;color:${finance?'#ffffff':red};font-family:${family};font-size:${rtl?14:11}px;line-height:17px;letter-spacing:${rtl?0:'1.7px'};font-weight:bold;text-transform:uppercase;">${escape(section)}</td></tr></table>`;
  const title=`<h1 class="title" style="margin:13px 0 0;color:${finance?'#ffffff':navy};font-family:${family};font-size:${rtl?34:36}px;font-weight:700;line-height:${rtl?1.35:1.12};letter-spacing:${rtl?0:'-1.26px'};text-wrap:balance;">${escape(heading)}</h1>`;
  const actionButton=action?`<table ${table} dir="${dir}" class="button" style="margin:0;"><tr><td bgcolor="${navy}" align="center" style="background-color:${navy};border-radius:7px;mso-padding-alt:15px 24px;"><a href="${escape(href)}" style="display:block;padding:15px 23px;color:#ffffff;text-decoration:none;font-family:${family};font-size:${rtl?17:15}px;line-height:21px;font-weight:bold;border-radius:7px;">${escape(action)}<span aria-hidden="true" style="font-family:Arial,sans-serif;font-size:18px;font-weight:400;">&nbsp;&nbsp;&nbsp;${rtl?'&#8592;':'&#8594;'}</span></a></td></tr></table>`:'';
  const tracking=type==='REGISTRATION_RECEIVED'?`<table ${table} dir="${dir}" width="100%"><tr>${c.steps.map((step,i)=>`<td width="33%" valign="top" style="padding-${end}:6px;"><table ${table} width="100%"><tr><td style="border-top:3px solid ${i?'#dce3ea':navy};padding-top:9px;font: ${i?'normal':'bold'} 13px/18px ${family};color:${i?'#536379':navy};">${step}</td></tr></table></td>`).join('')}</tr></table>`:'';
  const expiry=escape(lifetime).replace(/([0-9]{2}:[0-9]{2}:[0-9]{2})/g,'<strong dir="ltr" style="color:#0b2038;white-space:nowrap;">$1</strong>').replace('Ne le partagez pas.','Ne le partagez pas.').replace('Do not share it.','Do not share it.');
  const timing=lifetime?`<tr><td style="padding-top:20px;"><table ${table} dir="${dir}" width="100%"><tr><td style="border-${side}:2px solid #bd4443;padding:1px 0;padding-${side}:13px;font-family:${family};color:#3e5269;font-size:${rtl?15:14}px;line-height:1.55;">${expiry}</td></tr></table></td></tr>`:'';
  const headingArea=`<tr><td class="inset" align="${side}" dir="${dir}" bgcolor="${finance?navy:'#ffffff'}" style="padding:${welcome?32:30}px 44px ${finance?29:0}px;${welcome||finance?'':'border-top:1px solid #dce3ea;'}">${eyebrow}${title}</td></tr>`;
  const html=`<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${escape(heading)}</title>
<style>
body{margin:0!important;padding:0!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table,td{mso-table-lspace:0;mso-table-rspace:0;border-collapse:collapse}
img{border:0;outline:0;text-decoration:none} a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
@media only screen and (max-width:540px){
.shell{padding:0!important}.inset{padding-left:23px!important;padding-right:23px!important}
.mast{padding:20px 23px!important}.logo{width:123px!important}
.title{font-size:29px!important;line-height:${rtl?1.4:1.14}!important;letter-spacing:${rtl?0:'-.85px'}!important}
.intro{font-size:${rtl?17:16}px!important}.button{width:100%!important}.button a{padding:14px 10px!important}
}
</style></head>
<body style="background-color:${background};color:${navy};font-family:${family};">
<div style="display:none!important;max-height:0;overflow:hidden;opacity:0;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;">${escape(intro)}</div>
<table ${table} width="100%" bgcolor="${background}" dir="${dir}"><tr><td class="shell" align="center" style="padding:24px 12px;">
<div style="max-width:640px;margin:0 auto;">
<!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table ${table} align="center" bgcolor="#ffffff" width="100%" dir="${dir}" style="width:100%;max-width:640px;table-layout:fixed;background-color:#ffffff;">
<tr><td class="mast" style="padding:23px 44px;"><table ${table} width="100%" dir="${dir}"><tr>
<td align="${side}" valign="middle"><img class="logo" src="cid:${logo.id}" width="145" alt="ESSAFARIA TRAVEL" style="display:block;width:145px;max-width:100%;height:auto;color:${navy};font:bold 12px Arial,sans-serif;"></td>
<td align="${end}" valign="middle" style="font-family:${family};font-size:12px;line-height:17px;color:#576a7b;"><span dir="ltr" style="font:700 16px/20px Arial,sans-serif;letter-spacing:1.3px;color:${navy};white-space:nowrap;">VISA OS</span><br>${mast}</td>
</tr></table></td></tr>
${welcome?banner():''}${headingArea}
<tr><td class="inset" align="${side}" style="padding:${finance?27:17}px 44px ${secure?28:33}px;">
<table ${table} width="100%" dir="${dir}"><tr><td class="intro" style="font-family:${family};font-size:${rtl?18:17}px;line-height:${rtl?1.72:1.55};color:#344960;text-align:${side};">${escape(intro)}</td></tr>
${actionButton||tracking?`<tr><td align="${side}" style="padding-top:25px;">${actionButton}${tracking}</td></tr>`:''}${timing}
</table></td></tr>
${welcome?'':banner(secure)}
<tr><td class="inset" align="${side}" style="padding:0 44px;"><table ${table} width="100%" dir="${dir}">
<tr><td style="padding:22px 0 21px;${(welcome||secure)?'border-top:1px solid #dce3ea;':''}font-family:${family};color:#53657a;font-size:${rtl?15:14}px;line-height:1.55;text-align:${side};">${escape(note)}</td></tr></table></td></tr>
<tr><td class="inset" bgcolor="#f9fafb" style="padding:17px 44px;border-top:1px solid #e2e7ed;"><table ${table} width="100%" dir="${dir}"><tr>
<td align="${side}" dir="ltr" style="font:700 10px/17px Arial,sans-serif;letter-spacing:.7px;color:#43566c;">ESSAFARIA TRAVEL</td>
<td align="${end}" style="font:normal 11px/17px ${family};color:#52657b;"><span dir="ltr" style="white-space:nowrap;">IATA 03217141</span> &nbsp;·&nbsp; <span style="white-space:nowrap;">${c.license} 2220</span></td>
</tr></table></td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</div>
</td></tr></table></body></html>`;
  return {html,images:[logo,hero]};
}
