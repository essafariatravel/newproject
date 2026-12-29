import {snippetEnd} from './common.mjs';

// B2.1 and the two approved static access designs. No slot may contain raw
// markup. The narrow version must work even when a reader discards <style>.
const ink='#0b1c30',text='#243951',muted='#475d72',line='#dbe3ea';
const font="-apple-system,BlinkMacSystemFont,'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif";
const safe='overflow-wrap:anywhere;word-break:break-word;';
const table=(body,attr='',style='')=>`<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" ${attr} style="width:100%;border-collapse:collapse;table-layout:fixed;${style}">${body}</table>`;
const tr=c=>'<tr>'+c+'</tr>';
const cell=(v,s='',cls='',a='left')=>`<td align="${a}" style="${safe}${s}"${cls?' class="'+cls+'"':''}>${v}</td>`;
const row=(...args)=>tr(cell(...args));
const dot='<span style="color:#b62036">.</span>';
const img=(key,w,extra='',css='')=>`<img src="cid:{{image.${key}}}" alt="${key==='logo'?'ESSAFARIA TRAVEL':''}" width="${w}" class="${key}" style="display:block;width:${w}px;max-width:100%;height:auto;border:0;${css}"${extra}>`;
const type=(size=16,lh=24,weight=400,color=text)=>`font-size:${size}px;line-height:${lh}px;font-weight:${weight};color:${color};`;
const h1=(content,size=27)=>`<h1 style="margin:0;text-wrap:balance;font-size:${size}px;line-height:1.14;letter-spacing:-.032em;font-weight:700;color:${ink};${safe}">${content}${dot}</h1>`;
const border=`border-top:1px solid ${line};`;
const small=type(14,21,400,muted);
const title=type(17,24,650,ink);
const value=type(16,23,600,ink);
const body=type(16,24);
const header=security=>row(table(tr(
  cell(img('logo',122),'width:46%;')+
  cell(`<div dir="ltr" style="${type(15,21,700,ink)}letter-spacing:.08em">VISA OS</div>`+
    (security?'{{section}}':'{{partner}}'),type(13,20,400,muted),'brand','right'))),
  `padding:19px 0;border-bottom:1px solid ${line};`,'mast');

const action=table(row(`<a href="{{link}}" style="display:block;border-radius:11px;padding:14px 9px;font-family:${font};${type(16,23,600,'#fff')}text-decoration:none;text-align:center;${safe}">{{action}}</a>`,
  `background:${ink};border-radius:11px;mso-padding-alt:15px 20px;`,'','center'),'class="button"','border-collapse:separate;');
const foot=mode=>{
  const city=`<div style="${type(12,19,400,muted)}">{{place}}</div>`;
  const sign=`<span dir="ltr" style="${type(12,19,600,ink)}letter-spacing:.045em">ESSAFARIA TRAVEL</span>`;
  if(mode==='reset')return row(table(tr(cell(sign,'width:54%;')+cell(city,'','','right'))),border+'padding:16px 0 27px;');
  const email=`<a href="mailto:visa@essafariavoyages.com" class="contact" dir="ltr" style="${type(14,22,600,ink)}unicode-bidi:isolate;display:inline-block;padding:10px 0;text-decoration:underline;text-underline-offset:3px;${safe}">visa@essafariavoyages.com</a>`;
  const identity=sign+`<br><span style="${type(14,21,400,text)}">{{team}}</span><br>`+(mode==='receipt'?email:`<span dir="ltr" style="${type(14,22,600,ink)}">visa@essafariavoyages.com</span>`);
  return row((mode==='receipt'?table(tr(cell(identity,'width:67%;vertical-align:middle;')+
    cell(img('ville',246),'vertical-align:middle;','','right'))):identity)+
    table(tr(cell(city,'width:32%;padding-top:12px;vertical-align:top;')+
      cell('{{license}}',type(12,19,400,muted)+'padding-top:12px;vertical-align:top;','legal','right'))),
    border+'padding:18px 0 25px;','sign');
};
const page=(main,css='',security=false)=>`<!doctype html><html lang="{{lang}}" dir="{{dir}}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,date=no,address=no"><title>${security?'{{heading}}':'{{title}}'}</title>
<style>body{margin:0!important;-webkit-text-size-adjust:100%}table,td{mso-table-lspace:0;mso-table-rspace:0}a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}.button a:hover{background:#163856}.button a:focus-visible,.contact:focus-visible{outline:3px solid #b62036;outline-offset:4px}
@media screen and (min-width:365px){.inside{padding:0 23px!important}.logo{width:136px!important}h1{font-size:30px!important}}
@media screen and (min-width:600px){.inside{padding:0 40px!important}.mast{padding:25px 0!important}.logo{width:165px!important}h1{font-size:43px!important;line-height:1.1!important}.brand{font-size:14px!important}.button a{padding:16px 22px!important}.intro{font-size:17px!important;line-height:26px!important}}
${css}</style></head><body dir="{{dir}}" style="margin:0;padding:0;background:#fff;color:${ink}"><div aria-hidden="true" style="display:none;overflow:hidden;max-height:0;opacity:0;mso-hide:all">${security?'{{privacy}}':'{{preview}}'}${snippetEnd}</div>
<!--[if mso]><table role="presentation" align="center" width="690" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->${table(row(table(header(security)+main),'padding:0 18px;','inside'),'align="center" dir="{{dir}}" lang="{{lang}}" bgcolor="#ffffff"',`max-width:690px;margin:auto;color:${ink};background:#fff;font-family:${font};direction:{{dir}};`)}<!--[if mso]></td></tr></table><![endif]--></body></html>`;

const data=(label,datum)=>row(table(tr(cell(label,small+'display:block;width:100%;vertical-align:top;','field')+
  cell(datum,type(15,22,600,ink)+'display:block;width:100%;vertical-align:top;','entry'))),'padding-top:9px;','detail');
const opening=`<div style="${title}">{{greeting}}</div><div style="${body}">{{received}} <strong>{{agencyDot}}</strong></div><div style="margin-top:8px;${value}">{{wait}}</div>`;
const record=`<div style="${small}margin-top:18px">{{keep}}</div><div class="reference" style="${type(23,30,700,ink)}letter-spacing:-.02em">{{reference}}</div><div style="${small}">{{date}}</div>`;
const journey=table(
  row(`<div class="route-wide" style="display:none;max-height:0;overflow:hidden;mso-hide:all">${img('routewide',610)}</div>`+
      `<div class="route-small">${img('routesmall',545)}</div>`,'','routes','center'))+
  table(tr(cell('{{done}}',type(13,18,700,ink)+'width:33%;vertical-align:top;','step')+
    cell('{{check}}',type(13,18,400,muted)+'width:34%;vertical-align:top;','step','center')+
    cell('{{decision}}',type(13,18,400,muted)+'width:33%;vertical-align:top;','step','right')));
const receiptHero=table(tr(
  cell(h1('{{head1}}<br>{{head2}}<br>{{head3}}',26)+
    `<div class="open-wide" style="display:none;max-height:0;overflow:hidden;mso-hide:all">${opening}${record}</div>`,
    'width:62%;padding-top:12px;vertical-align:top;','main')+
  cell(img('hub',280)+'{{?location}}'+`<div style="${type(12,18,400,muted)}margin-top:4px">${img('pin',12,'','display:inline-block;vertical-align:middle;')}{{location}}</div>`+'{{/location}}',
    'vertical-align:top;','picture','center')));
export const receipt={
  assets:['logo','hub','pin','routewide','routesmall','ville'],
  html:page(row(receiptHero,'padding-top:15px;')+
    row(opening+record,'padding-top:16px;','open-small')+
    row(journey,'padding:24px 0;','track')+
    row(`<h2 style="margin:0 0 8px;${type(20,26,700,ink)}letter-spacing:-.02em">{{next}}</h2>{{process}}`,
      border+body+'padding:21px 0 23px;','intro')+
    row(`<strong style="${type(19,25,700,ink)}">{{agency}}</strong><div style="${small}">{{?agencyPin}}${img('pin',12,'','display:inline-block;vertical-align:middle;')} {{/agencyPin}}{{?city}}{{city}}{{/city}}</div>`,
      border+'padding-top:18px;')+
    data('{{manager}}','{{name}}')+data('{{email}}','{{account}}')+
    '{{?phone}}'+data('{{telephone}}','{{phone}}')+'{{/phone}}'+
    row('{{correction}} <strong>{{answer}}</strong>',type(15,22,400,text)+'padding:20px 0 24px;')+foot('receipt'),
    `@media screen and (max-width:370px){.detail{padding-top:11px!important}}@media screen and (min-width:408px){.field,.entry{display:table-cell!important}.field{width:36%!important}.entry{width:64%!important;text-align:right!important;padding-left:5px!important}}@media screen and (min-width:600px){.main{width:55%!important}.entry{font-size:16px!important}.route-small,.open-small{display:none!important}.open-wide,.route-wide{display:block!important;max-height:none!important;overflow:visible!important}.open-wide{margin-top:23px}.open-wide .reference{font-size:29px!important;line-height:36px!important}.step{font-size:15px!important;line-height:22px!important}.track{padding:26px 0!important}.intro h2{font-size:23px!important}}`)
};

const validity=table(tr(cell(img('icone',19),'width:27px;vertical-align:top;padding-top:2px;')+
  cell(`{{valid}} <strong style="color:${ink}">{{expiry}}</strong> {{local}}`,small)));
const credentials=table(tr(
  cell(`<div style="${small}">{{holder}}</div><div style="${value}">{{name}}</div>`,'display:block;width:100%;','credential')+
  cell(`<div style="${small}">{{login}}</div><div style="${value}">{{account}}</div>`,'display:block;width:100%;padding-top:10px;','credential')));
export const welcome={
  assets:['logo','activation','icone'],
  html:page(row(img('activation',610),'padding:12px 0 18px;','boarding','center')+
    row(h1('{{heading}}',27))+
    row('{{lead}} <strong>{{agency}}</strong> {{end}}',body+'padding-top:12px;','intro')+
    row(table(tr(cell(action,'display:block;width:100%;','activate')+
      cell(validity,'display:block;width:100%;padding-top:16px;','expiry'))),'padding-top:22px;')+
    row('{{private}}',small+'padding:16px 0 20px;')+
    row(credentials,border+'padding:16px 0;','identity')+
    row(`<strong style="${title}">{{help}}</strong><br>{{reply}}`,border+type(15,23)+'padding:20px 0 24px;')+
    foot('welcome'),
    `@media screen and (min-width:600px){.boarding{padding:12px 0 26px!important}.activate{display:table-cell!important;width:45%!important;vertical-align:middle}.expiry{display:table-cell!important;width:50%!important;vertical-align:middle;padding:0 0 0 5%!important}.credential{display:table-cell!important;width:50%!important;vertical-align:top;padding:0!important}}`)
};

export const reset={
  assets:['logo','empreinte'],
  html:page(row(table(tr(
    cell(h1('{{heading}}',24),'padding-right:9px;vertical-align:middle;')+
    cell(img('empreinte',84),'width:24%;vertical-align:middle;','print','right'))),'padding:22px 0 18px;','feature')+
    row('{{intro}}',body,'intro')+
    row(action,'padding:22px 0 13px;')+
    row('{{privacy}}',small+'padding-bottom:22px;')+
    row('{{note}}',border+type(15,23)+'padding:21px 0;')+foot('reset'),
    `@media screen and (min-width:365px){h1{font-size:27px!important}}@media screen and (min-width:600px){.feature{padding:24px 0!important}.print{width:26%!important}.empreinte{width:148px!important}h1{font-size:42px!important;line-height:1.16!important}.button{width:auto!important}}`,true)
};
