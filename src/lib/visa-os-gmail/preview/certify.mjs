// Hermetic, no customer data, no query input, no database or mail provider.
import { specimen } from '../gmail.mjs';
import { UPDATE_TYPES } from '../messages/catalog.mjs';
import { notificationAudience } from '../routing.mjs';
import { readMail } from './read-mail.mjs';

const staff = ['REGISTRATION_SUBMITTED','RECOVERY_REQUESTED','REGISTRATION_FILES_RECEIVED','APPLICATION_ASSIGNED',
  'TOPUP_REQUESTED','CANCELLATION_REQUESTED','DOCUMENT_REQUEST_FULFILLED'];
const linked = {ACTIVATION:'reset-access',PASSWORD_RESET:'reset-access',
  REGISTRATION_ACTIVATION:'activate',REGISTRATION_FOLLOWUP:'agency/verification'};
const external = ['REGISTRATION_DECLINED','REGISTRATION_INFORMATION','REGISTRATION_RECEIVED'];
const check = flag => {if (!flag) throw Error('PREVIEW_MAIL_CONTRACT');};
export function certify() {
  const languages = ['fr','ar','en'];
  const templates = [...Object.keys(linked),...UPDATE_TYPES];
  let count=0;
  for(const type of templates) for(const language of languages) {
    const team = staff.includes(type);
    const raw=specimen(type,language,team?'staff':'agency');
    const {headers,text:body,html,images}=readMail(raw);
    check(!/^(Bcc|Cc|Attachment|Content-Disposition):/mi.test(headers));
    check(headers.includes('Reply-To: visa@essafariavoyages.com\r\n'));
    check(headers.includes('From: ESSAFARIA VISA OS <notifications@essafariavoyages.com>\r\n'));
    check(headers.match(/^To: qa@example\.invalid\r?$/gm)?.length===1);
    const subject=Array.from(headers.matchAll(/=\?UTF-8\?B\?([\w+/=]+)\?=/g),m=>Buffer.from(m[1],'base64').toString()).join('');
    check(subject.endsWith(' — ESSAFARIA VISA OS') && !subject.includes('�'));
    check(headers.includes('Content-Type: multipart/alternative;'));
    check(html && images.length >= 2 && images.every(image=>html.includes('src="cid:'+image.id+'"')));
    check(body.startsWith(({ar:'مرحبًا،',fr:'Bonjour,',en:'Hello,'})[language]));
    const links=body.match(/https?:\/\/\S+/g)??[];
    const hrefs=Array.from(html.matchAll(/\shref="([^"]*)"/gi),m=>m[1]);
    check(hrefs.length===links.length && hrefs.every((href,i)=>href===links[i]));
    if(external.includes(type)) check(!links.length);
    else {
      const path=linked[type]?linked[type]+'/'+'x'.repeat(43):(team?'admin':'portal');
      check(links.length===1 && links[0]==='https://visa.essafariavoyages.com/'+path);
    }
    count++;
  }
  const valid={userId:'user',to:'qa@example.invalid',type:'DOCUMENT_REQUESTED',owner:'a',role:'AGENCY_ADMIN',
    agencyId:'a',applicationId:'file',caseOwner:'a',status:'ACTIVE',agencyStatus:'ACTIVE',requestStatus:'OPEN'};
  check(notificationAudience(valid)==='agency');
  const exclusions=[{caseOwner:'other'},{owner:'other'},{agencyStatus:'SUSPENDED'},{status:'SUSPENDED'},
    {pending:true},{requestStatus:'FULFILLED'},{type:'MESSAGE_POSTED',link:'/admin'},{type:'APPLICATION_DECISION'},
    {type:'MARKETING'},{type:'TRAVELLER_PASSPORT_EXPIRES'},{type:'APPLICATION_ASSIGNED'},{type:'WALLET_ADJUSTED'}];
  for (const change of exclusions) check(notificationAudience({...valid,...change})===null);
  check(count===105);
  return {templates:templates.length,languages,rendered:count,blocked:exclusions.length,transport:'offline'};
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
