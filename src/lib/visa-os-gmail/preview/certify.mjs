import {variants,permits,audienceFor} from '../messages/catalog.mjs';
import {specimen} from '../gmail.mjs';
import {readMail} from './read-mail.mjs';

const check=flag=>{if(!flag)throw Error('PREVIEW_MAIL_CONTRACT');};
export function budget(number) {
  if(number==='01')return {images:6,html:20500,mime:284000};
  if(number==='02'||number==='02m')return {images:3,html:13500,mime:165000};
  if(number==='03')return {images:2,html:7400,mime:65000};
  return {images:2,html:17000,mime:120000};
}

export function certify(){
  const languages=['fr','ar','en'];
  const flags=Object.fromEntries(['ACCESS','UPDATES','REGISTRATIONS','STAFF'].map(f=>['VISA_OS_GMAIL_'+f,'1']));
  let rendered=0;
  for(const [number,type] of variants) for(const language of languages){
    const raw=specimen(number,language);
    const {headers,text,html,images}=readMail(raw);
    check(headers.includes('From: ESSAFARIA VISA OS <partenaires@essafariavoyages.com>\r\n'));
    check(headers.includes('Reply-To: visa@essafariavoyages.com\r\n'));
    check(headers.match(/^To: contact@rivage\.example\r?$/gm)?.length===1);
    const subject=Array.from(headers.matchAll(/=\?UTF-8\?B\?([\w+/=]+)\?=/g),m=>Buffer.from(m[1],'base64').toString()).join('');
    check(subject.length>5&&!subject.includes('�')&&text.length>100);
    const b=budget(number);
    check(images.length===b.images && Buffer.byteLength(html)<=b.html && Buffer.from(raw,'base64url').length<=b.mime);
    check(html.includes('<html lang="'+language+'" dir="'+(language==='ar'?'rtl':'ltr')+'">'));
    check(!/https:\/\/visa\.essafariavoyages\.com|data:image\/|<script/i.test(html+text));
    const action=/ href="([^"]+)"/.exec(html)?.[1]?.replaceAll('&amp;','&');
    if(number==='05')check(!action);
    else if(number==='01')check(action==='mailto:visa@essafariavoyages.com');
    else if(number==='17m')check(action==='https://preview.example.invalid/forgot-password?invitation=renew'&&text.includes(action)&&!html.includes('reset-access'));
    else check(action?.startsWith('https://preview.example.invalid/')&&text.includes(action));
    const role=number==='13'?'staff':'agency';
    check(audienceFor(type)===role && permits(flags,type,role) && !permits(flags,type,role==='staff'?'agency':'staff'));
    rendered++;
  }
  const exclusions=['REGISTRATION_FOLLOWUP','REGISTRATION_APPROVED','REGISTRATION_DECLINED','AGENCY_ONBOARDED',
    'DOCUMENT_REJECTED','DOCUMENT_UPLOADED','DOCUMENT_ACCEPTED','DOCUMENT_REQUEST_FULFILLED',
    'APPLICATION_COMPLETED','APPLICATION_ASSIGNED','STATUS_CHANGED','CANCELLATION_REQUESTED',
    'PRICE_ADJUSTED','WALLET_ADJUSTED','RECOVERY_REQUESTED','MARKETING','TRAVELLER_PASSPORT_EXPIRES','INTERNAL_TEST'];
  for(const type of exclusions)check(!permits(flags,type,'agency')&&!permits(flags,type,'staff'));
  check(rendered===75);
  return {templates:18,variants:variants.length,languages,rendered,blocked:exclusions.length,transport:'offline'};
}

export function isMailPreview(request) {
  const env=process.env;
  return !(env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!=='codex/isolated-clean-preview-gmail-20261227'
    || env.DATABASE_SCHEMA!=='visa_os_preview'||!env.VERCEL_URL||request.headers.get('host')!==env.VERCEL_URL
    || ['VISA_OS_GMAIL_ACCESS','VISA_OS_GMAIL_UPDATES','VISA_OS_GMAIL_REGISTRATIONS','VISA_OS_GMAIL_STAFF'].some(k=>env[k]==='1')
    || new URL(request.url).search);
}

export function previewReport(request) {
  const env=process.env;
  const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex,nofollow','X-Content-Type-Options':'nosniff'};
  if(!isMailPreview(request)) return new Response(null,{status:404,headers});
  try {return Response.json({revision:env.VERCEL_GIT_COMMIT_SHA,...certify()},{headers});}
  catch {return Response.json({error:'PREVIEW_MAIL_CONTRACT'},{status:503,headers});}
}
