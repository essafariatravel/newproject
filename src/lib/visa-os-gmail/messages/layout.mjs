import {art,escape as e,ltr,words} from './common.mjs';

const navy='#0b2038',red='#bc2036',slate='#4b6177',line='#d1dce5';
const font="Inter,'Segoe UI',-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif";
const table=(content,extra='',width='100%',style='')=>`<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="${width}" ${extra} style="border-collapse:collapse;width:${width};${style}">${content}</table>`;
const tr=content=>'<tr>'+content+'</tr>';
const td=(value,style='',extra='')=>`<td ${extra} style="font-family:${font};${style}">${value}</td>`;

export function design(m,locale,link) {
  const t=words(locale),rtl=locale==='ar',dir=rtl?'rtl':'ltr',start=rtl?'right':'left',end=rtl?'left':'right';
  const images=art(['logo',m.art]);
  const {layout,section,title,intro,rows,action,note,highlight}=m;
  const finance=['credit','decline','refund','review'].includes(layout);
  const receipt=['receipt','milestone'].includes(layout);
  const list=['list','replace'].includes(layout);
  const label=t('Portail partenaires','Partner portal','بوابة الشركاء');
  const place=t('Alger, Algérie','Algiers, Algeria','الجزائر العاصمة، الجزائر');
  const preview=(highlight?highlight+' · ':'')+intro;
  const row=(value,style='',cls='')=>tr(td(value,'text-align:'+start+';'+style,`class="${cls}"`));
  const figure=(n,width,alt='')=>`<img src="cid:${images[n].id}" alt="${alt}" width="${width}" style="display:block;height:auto;border:0;width:${width}px;max-width:100%">`;
  const header=table(tr(td(figure(0,153),'width:48%;','align="'+start+'"')+
    td(`<span dir="ltr" style="font-size:16px;letter-spacing:1px;color:${navy};font-weight:700">VISA OS</span><br>${m.layout==='review'?t('Équipe ESSAFARIA','ESSAFARIA team','فريق ESSAFARIA'):label}`,
      `color:${slate};font-size:13px;line-height:21px;text-align:${end}`,'class="brand"')),'class="mast"','100%','table-layout:fixed;')
    .replace('alt=""','alt="ESSAFARIA TRAVEL"');
  const eyebrow=/^[\w-]+$/.test(section)?ltr(section):e(section);
  const lead=`<div class="topic" style="font-size:12px;line-height:18px;letter-spacing:${rtl?0:'1.25px'};font-weight:700;text-transform:uppercase;color:${red}">${eyebrow}</div>`+
    `<h1 style="text-wrap:balance;margin:9px 0 0;font-size:${finance?36:41}px;line-height:${rtl?1.34:1.1};font-weight:700;color:${navy};letter-spacing:${rtl?0:'-1.5px'}">${e(title)}<span style="color:${red}">.</span></h1>`;
  const ill=td(figure(1,155),'width:29%;vertical-align:middle;',`class="spot" align="${end}"`);
  const heading=td(lead,`vertical-align:middle;text-align:${start};padding-${end}:12px`);
  const centered=m.art==='ready'||m.art==='visa';
  const compactArt=['note','refused','review','reminder'].includes(m.art);
  const hero=centered?table(tr(td(figure(1,114),'padding:0 0 12px;','align="center"'))+
    tr(td(lead,'text-align:center;')),'class="centered"','100%','table-layout:fixed;'):
    compactArt?table(tr(td(figure(1,110),'width:24%;vertical-align:middle;',`align="${start}"`)+
       td(lead,`vertical-align:middle;text-align:${start};padding-${start}:12px`)),'','100%','table-layout:fixed;'):
    table(tr(heading+ill),'','100%','table-layout:fixed;');
  const paragraph=row(e(intro),`font-size:17px;line-height:26px;color:#243d56;padding:0 0 22px;text-align:${centered?'center':start};`,'intro');
  const number=highlight?row(ltr((['credit','refund'].includes(layout)?'+ ':'')+highlight),`font-size:${finance?38:27}px;line-height:1.25;font-weight:700;letter-spacing:-.6px;color:${navy};padding:${finance?'19px 0 15px':'15px 0'};border-top:1px ${receipt?'dashed':'solid'} ${navy};`,finance?'amount':'reference'):'';
  const entries=rows.map(({label,value,ltr:latin},i)=>{
    const key=e(label),detail=latin?ltr(value):e(value);
    const rule=`border-top:1px solid ${line};`;
    const keyStyle=`${rule}text-align:${start};color:${slate};font-size:14px;line-height:21px;padding:11px 0;`;
    const valueStyle=`color:${navy};font-weight:600;font-size:16px;line-height:23px;`;
    if(list) {
      const emphasize=layout==='replace'&&i===2;
      return row(`<div style="color:${emphasize?red:slate};font-size:14px;font-weight:${emphasize?700:400};line-height:21px;margin-bottom:3px">${key}</div>${detail}`,rule+valueStyle+'padding:11px 0;');
    }
    return tr(td(key,keyStyle+'width:36%;','class="key"')+
      td(detail,rule+valueStyle+`padding:10px 0 10px;text-align:${end};`,'class="value"'));
  });
  const facts=entries.join('');
  const body=table(facts,'class="facts"','100%',`table-layout:fixed;border-bottom:1px solid ${line};`);
  const button=action?row(`<table role="presentation" border="0" cellspacing="0" cellpadding="0" class="button"><tr><td bgcolor="${navy}" style="background-color:${navy};border-radius:7px;text-align:center;mso-padding-alt:15px 23px"><a href="${e(link)}" style="display:block;padding:15px 23px;color:#fff;text-decoration:none;font:bold 16px/22px ${font}">${e(action)}<span aria-hidden="true" style="font-size:19px">&nbsp;&nbsp;${rtl?'←':'→'}</span></a></td></tr></table>`,'padding-top:24px;'):'';
  const aside=note?row(e(note),`padding-top:${action?15:24}px;color:${action?slate:navy};font-size:${action?14:16}px;line-height:23px;`):'';
  const footer=table(tr(td('ESSAFARIA TRAVEL',`text-align:${start};font-size:12px;line-height:19px;font-weight:700;letter-spacing:.8px;color:${navy};`,'dir="ltr"')+
     td(place,`text-align:${end};font-size:13px;line-height:19px;color:${slate};`)));
  const summary=(items)=>row(items.map(x=>`<div style="padding:6px 0"><span style="font-size:14px;color:${slate}">${e(x.label)}</span><br><strong>${x.ltr?ltr(x.value):e(x.value)}</strong></div>`).join(''),
    `border-top:1px solid ${line};font-size:17px;line-height:24px;padding:8px 0 0;`);
  const details=layout==='message'?row(
    `<strong>${e(rows[0].value)}</strong><br>${e(rows[1].value)} · ${e(rows[2].value)}<br><span style="font-size:14px;color:${slate}">${e(rows[3].value)}</span>`,
    `padding:14px 0;border-top:1px solid ${line};border-bottom:1px solid ${line};font-size:16px;line-height:25px;color:${navy};`)
    :layout==='reminder'||layout==='security'?summary(rows)
    :layout==='letter'&&m.art==='continues'?summary(rows.slice(0,1))+row(table(entries.slice(1).join(''),'class="facts"','100%','table-layout:fixed;'),'padding-top:8px;')
    :row(body);
  const middle=layout==='decline'?paragraph+row(table(tr(td(t('Montant demandé','Requested amount','المبلغ المطلوب'),`font-size:14px;color:${slate};width:45%;`)+td(ltr(highlight),`font-size:18px;text-align:${end};font-weight:700;color:${navy};`)),'','100%','table-layout:fixed;'),`padding:13px 0;border-top:1px solid ${navy};`)+details:
    layout==='review'?number+details+row(e(intro),'font-size:16px;line-height:24px;padding-top:16px;'):
    layout==='refund'?paragraph+number+details:
    finance?number+paragraph+details:
    layout==='receipt'?number+details+row(e(intro),'font-size:16px;line-height:25px;padding-top:18px;color:#243d56;'):
    layout==='security'?details+row(e(intro),'font-size:16px;line-height:25px;padding-top:19px;color:#243d56;'):
    paragraph+number+details;
  const inside=row(header,`padding:22px 0;border-bottom:1px solid ${line};`,'top')+
    row(hero,`padding:22px 0 ${finance?'14px':'20px'};`,'hero')+
    middle+button+aside+row('', 'height:28px;font-size:1px;line-height:1px;')+
    row(footer,`border-top:1px solid ${navy};padding:18px 0 25px;`);
  const content=table(tr(td(table(inside,'','100%','table-layout:fixed;'),'padding:0 38px;','class="inside"')),'align="center"','100%','max-width:680px;table-layout:fixed;');
  const html=`<!doctype html><html lang="${locale}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${e(m.subject)}</title>
<style>body{margin:0!important;background:#fff;-webkit-text-size-adjust:100%}table,td{mso-table-lspace:0;mso-table-rspace:0}td,h1,span{overflow-wrap:anywhere}a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
@media only screen and (max-width:600px){.inside{padding:0 21px!important}.centered img{width:84px!important}.mast img{width:132px!important}.brand{font-size:12px!important;line-height:18px!important}.top{padding:18px 0!important}.hero{padding:21px 0 17px!important}.topic{font-size:11px!important;letter-spacing:${rtl?0:'.6px'}!important}h1{font-size:28px!important;letter-spacing:${rtl?0:'-1px'}!important;margin-top:7px!important}.intro{font-size:16px!important;line-height:24px!important;padding-bottom:18px!important}.value{font-size:15px!important}.key{font-size:13px!important}.button{width:100%!important}.button a{padding:14px 9px!important}.amount{font-size:30px!important}.reference{font-size:23px!important}}
@media only screen and (max-width:370px){.inside{padding:0 16px!important}.mast img{width:115px!important}h1{font-size:25px!important}.amount{font-size:26px!important}.button a{font-size:15px!important}}
</style></head><body dir="${dir}" style="margin:0;padding:0;background:#fff;color:${navy}"><div style="display:none;overflow:hidden;max-height:0;mso-hide:all">${e(preview)}</div>${content}</body></html>`;
  const text=['ESSAFARIA VISA OS',section,title+'.',highlight,intro,rows.map(x=>x.label+' · '+x.value).join('\n'),
    action,link,note,'ESSAFARIA TRAVEL\n'+place].filter(Boolean).join('\n\n');
  return {html,images,text,subject:m.subject};
}
