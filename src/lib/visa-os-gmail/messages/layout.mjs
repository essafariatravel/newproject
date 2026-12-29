import {art,escape as e,ltr,words,snippetEnd} from './common.mjs';

// Narrow, inline baseline for clients that discard the whole head. Screen
// rules only add space; no fact or action depends on them or on a bitmap.
const navy='#0b1c30',red='#b62036',slate='#475d72',line='#dbe3ea';
const table=(content,attr='',style='')=>`<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" ${attr} style="border-collapse:collapse;width:100%;table-layout:fixed;${style}">${content}</table>`;
const tr=html=>'<tr>'+html+'</tr>';
const wrap='overflow-wrap:anywhere;word-break:break-word;';
const td=(v,s='',attr='')=>`<td ${attr} style="vertical-align:middle;${wrap}${s}">${v}</td>`;
const bdi=s=>`<span dir="auto" style="unicode-bidi:isolate">${e(s)}</span>`;
const mobile=(locale,ar,latin)=>locale==='ar'?ar:latin;
const numeric='font-variant-numeric:tabular-nums;';

export function design(m,locale,link){
  const t=words(locale),rtl=locale==='ar',dir=rtl?'rtl':'ltr',start=rtl?'right':'left',end=rtl?'left':'right';
  const font=mobile(locale,"'Geeza Pro',Tahoma,'Segoe UI',Arial,sans-serif",
    "-apple-system,BlinkMacSystemFont,'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif");
  const track=em=>rtl?'0':em+'em';
  const row=(v,style='',cls='')=>tr(td(v,`text-align:${start};${style}`,cls?'class="'+cls+'"':''));
  const images=art(['logo',m.art]);
  const place=t('Alger, Algérie','Algiers, Algeria','الجزائر العاصمة، الجزائر');
  const {art:key,title,lead,action,note,amount,route,reference,internal}=m;
  const identity=key==='visa'?m.rows.slice(0,m.group?2:1):[];
  const rows=m.rows.slice(identity.length);
  const panorama=['ready','first','visa'].includes(key);
  const discussion=key==='note'||key==='thread';
  const list=key==='missing',replace=key==='replace',receipt=key==='receipt'||key==='first';
  const longList=list&&(rows.length>3||rows.some(x=>x.value.length>46));
  const center=key==='ready'||key==='visa';
  const align=center?'center':start;
  const textAlign=`text-align:${align};`;
  const figure=(index,width,cls,alt='')=>`<img src="cid:${images[index].id}" alt="${alt}" width="${width}" class="${cls}" style="border:0;display:block;width:${width}px;height:auto;max-width:100%;font:600 13px/20px ${font};color:${navy}">`;
  const mast=table(tr(td(figure(0,122,'logo','ESSAFARIA TRAVEL'),'width:46%;','align="'+start+'"')+
    td(`<div dir="ltr" style="color:${reference&&!internal?slate:navy};font-size:${reference&&!internal?12:15}px;font-weight:700;letter-spacing:.075em;line-height:21px">VISA OS</div>`+
      (reference&&!internal?`<span class="serial" style="font-size:14px;font-weight:600;color:${navy}">${ltr(reference)}</span>`:e(m.header)),
      `color:${internal?red:slate};font-size:13px;line-height:20px;text-align:${end};${numeric}`,'class="brand"')));
  const header=row(mast,`padding:19px 0;border-bottom:1px solid ${line};`,'mast');
  const narrow=key==='first'&&m.due;
  const strip=panorama?row(`<div style="margin:0 auto;max-width:${narrow?300:456}px">${figure(1,narrow?300:456,'vista')}</div>`,
    'text-align:center;padding:18px 0 0;','horizon'):'';
  const compact=key==='secure'||key==='refused'||key==='continues'||key==='renew';
  const heading=`<h1 style="margin:0;text-wrap:balance;color:${navy};font-size:${compact?25:27}px;line-height:${rtl?1.43:1.15};font-weight:700;letter-spacing:${track(-.031)};${wrap}">${e(title)}<span style="color:${red}">.</span></h1>`;
  const itinerary=route.length?`<div class="trip" style="margin-top:9px;font-size:16px;line-height:23px;font-weight:600;color:${slate}">${route.map((v,i)=>receipt&&i===2?`<span style="white-space:nowrap">${bdi(v)}</span>`:bdi(v)).join(' · ')}</div>`:'';
  const atAGlance=identity.length?`<div style="margin-top:10px;line-height:23px;font-size:15px;color:${navy}">${e(identity[0].label)} · <strong>${bdi(identity[0].value)}</strong>`+
    (identity[1]?`<br>${e(identity[1].label)} · <strong>${bdi(identity[1].value)}</strong>`:'')+'</div>':'';
  const heroText=heading+itinerary+atAGlance;
  const vignette=td(figure(1,60,'mark'),'width:21%;text-align:'+end+';','class="markcell" align="'+end+'"');
  const main=td(heroText,`text-align:${start};padding-${end}:10px;`);
  const hero=row(panorama||amount?heroText:table(tr(main+vignette)),
    textAlign+`padding:${panorama?'14':'26'}px 0 0;`,panorama?'scene':'hero');
  const para=lead?row(bdi(lead),`${textAlign}color:#243951;font-size:16px;line-height:${rtl?27:24}px;padding-top:15px;`,'paragraph'):'';
  const valueStyle=`color:${navy};font-weight:600;font-size:15px;line-height:22px;${numeric}`;
  const keyStyle=`color:${slate};font-size:14px;line-height:21px;`;
  const rule=`border-top:1px solid ${line};`;
  const display=x=>x.latin?ltr(x.value):bdi(x.value);

  function balance(){
    const big=amount.length>16;
    const size=big?17:amount.length>12?22:28;
    const [value,code]=amount.split('\u00a0');
    const sign=m.positive?'+\u00a0':'';
    // Keep the ISO code intact. A very large amount has its own full line.
    const digits=`<span dir="ltr" class="figures" style="unicode-bidi:isolate;display:inline-block;font-weight:700;line-height:1.28;letter-spacing:-.025em;font-size:${size}px;${numeric}">${e(sign+value)} <span style="display:inline-block;font-size:.76em;white-space:nowrap;letter-spacing:0">${e(code)}</span></span>`;
    const descriptor=`<div style="${keyStyle}margin-top:3px">${e(m.amountLabel)}</div>`;
    const ref=internal?`<div style="margin-top:4px;color:${slate};font-size:14px;line-height:20px">${ltr(reference)}</div>`:'';
    return row(table(tr(td((big?descriptor:digits+descriptor)+ref,'text-align:'+start+';')+vignette))+
      (big?' '+digits:''),'padding-top:18px;','money '+(big?'large':amount.length>12?'medium':'regular'));
  }
  function facts(){
    if(replace){
      const [traveller,current,reason,expected]=rows;
      const block=(x,detail,emphasis)=>row(
        `<div style="${keyStyle}${emphasis?'color:'+red+';font-weight:600;':''}">${e(x.label)}</div>`+
        `<div style="${valueStyle}margin-top:3px">${display(x)}</div>`+
        (detail?`<div style="color:${slate};font-size:15px;line-height:22px;margin-top:3px">${display(detail)}</div>`:''),
        rule+'padding:12px 0;');
      return row(table(row(`<span style="${keyStyle}">${e(traveller.label)}</span>  ·  <strong>${display(traveller)}</strong>`,
        'font-size:15px;line-height:22px;padding:0 0 13px;')+block(current,reason,false)+block(expected,null,true)),
        'padding-top:17px;');
    }
    if(list){
      // A list can contain an entire group. Retain every name marker and
      // requirement, including adjacent people who share initials.
      const body=rows.map(x=>tr(td(display(x),rule+valueStyle+`text-align:${start};padding:12px 8px 12px 0;`)+
        td(bdi(x.label),rule+keyStyle+`text-align:${end};width:30%;padding:12px 0;`))).join('');
      return row(table(body),'padding-top:18px;');
    }
    if(discussion){
      return row((key==='thread'?e(rows[0].label)+' · ':'')+bdi(rows[0].value),keyStyle+'padding-top:10px;');
    }
    const tight=['ready','secure','reminder','renew'].includes(key);
    const body=rows.map((x,i)=>{
      const top=!i&&receipt?`border-top:1px dashed #9dafbf;`:i===0||!tight?rule:'';
      const wideMoney=x.latin&&['partial','declined'].includes(key)&&x.value.length>15;
      const boxed=wideMoney||tight&&(x.value.length>46||key==='renew'&&x.latin||key==='secure'&&x.latin&&x.value.length>20);
      const label=`${top}${keyStyle}text-align:${start};padding:10px 0;`;
      if(boxed)return tr(td(`${e(x.label)}<br><span style="${valueStyle}">${display(x)}</span>`,label,'colspan="2"'));
      return tr(td(e(x.label),label+((key==='partial'||key==='declined')&&x.latin?'width:44%;':'width:34%;'),'class="key"')+
        td(display(x),top+valueStyle+`text-align:${end};padding:10px 0;padding-${start}:8px;`,'class="value"'));
    }).join('');
    return row(table(body),'padding-top:20px;','facts');
  }
  const actionBlock=action?row(
    `<table role="presentation" class="button" border="0" cellpadding="0" cellspacing="0" width="100%" align="${align}" style="border-collapse:separate;width:100%"><tr><td align="center" bgcolor="${navy}" style="background:${navy};border-radius:11px;mso-padding-alt:15px 24px">`+
    `<a href="${e(link)}" style="display:block;border-radius:11px;padding:14px 12px;color:#fff;font-family:${font};text-align:center;text-decoration:none;font-size:16px;font-weight:600;line-height:23px;${wrap}">${e(action)}</a></td></tr></table>`,
    'padding-top:'+(longList||discussion||center?'22px':'15px')+';','action'):'';
  const limits=replace&&note?.split(' · ');
  const noteHtml=limits&&limits.length===2?
    ltr(limits[0])+(dir==='rtl'?'<br>':' · ')+'<span dir="'+dir+'" style="white-space:nowrap;unicode-bidi:isolate">'+e(limits[1])+'</span>':e(note||'');
  const aside=note?row((m.warning?`<strong style="display:block;margin-bottom:4px;color:${navy};font-size:16px">${e(m.warning)}</strong>`:'')+
    noteHtml,`color:${slate};font-size:${m.warning?15:14}px;line-height:22px;padding-top:${replace?0:16}px;`,'aside'):'';
  const instruction=m.instruction?row(e(m.instruction),`color:${slate};font-size:14px;line-height:21px;padding-top:12px;`,'instruction'):'';
  const money=amount?balance():'';
  const info=facts();
  let body=para+info+actionBlock+aside;
  if(amount)body=money+para+info+actionBlock;
  else if(key==='secure')body=aside+info+para;
  else if(receipt&&m.due)body=para+actionBlock+info;
  else if(key==='visa')body=para+actionBlock+info;
  else if(replace)body=info+aside+actionBlock+instruction;
  else if(list)body=longList?para+actionBlock+instruction+info:para+info+actionBlock+instruction;
  const footer=row(table(tr(td(`<span dir="ltr" style="letter-spacing:.045em">ESSAFARIA TRAVEL</span>`,
    `padding-top:15px;width:54%;color:${navy};font-weight:600;text-align:${start}`)+td(e(place),'padding-top:15px;text-align:'+end+';')),'',
    `${rule}font-size:12px;color:${slate};line-height:19px;`),
    'padding:28px 0;','closing');
  const content=table(tr(td(table(header+strip+hero+body+footer),'padding:0 18px;','class="inside"')),
    `lang="${locale}" dir="${dir}" align="center" bgcolor="#ffffff"`,
    `width:100%;max-width:636px;margin:auto;background:#fff;color:${navy};font-family:${font};direction:${dir};`);
  const html=`<!doctype html><html lang="${locale}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="format-detection" content="telephone=no,date=no,address=no"><title>${e(m.subject)}</title>
<style>body{margin:0!important;-webkit-text-size-adjust:100%}table,td{mso-table-lspace:0;mso-table-rspace:0}a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}.button a:hover{background:#163856}.button a:focus-visible{outline:3px solid ${red};outline-offset:4px}
@media screen and (min-width:365px){.inside{padding:0 23px!important}.logo{width:136px!important}.serial{font-size:15px!important}h1{font-size:29px!important}.mark{width:68px!important}.regular .figures{font-size:31px!important}.medium .figures{font-size:25px!important}.large .figures{font-size:20px!important}}
@media screen and (min-width:540px){.inside{padding:0 40px!important}.mast{padding:27px 0!important}.logo{width:155px!important}.brand{font-size:14px!important}.serial{font-size:16px!important}.mark{width:103px!important}.hero{padding-top:37px!important}.horizon{padding-top:22px!important}h1{font-size:38px!important;line-height:${rtl?1.34:1.1}!important}.trip{font-size:18px!important;line-height:26px!important}.paragraph{font-size:17px!important;line-height:27px!important;padding-top:19px!important}.facts{padding-top:26px!important}.value,.key{padding-top:12px!important;padding-bottom:12px!important}.value{font-size:16px!important}.regular .figures,.medium .figures{font-size:39px!important}.large .figures{font-size:28px!important}.button{width:auto!important;min-width:222px}.button a{padding:15px 30px!important}.action{padding-top:23px!important}.closing{padding:35px 0!important}}
</style></head><body dir="${dir}" style="margin:0;padding:0;background:#fff;color:${navy}">
<div aria-hidden="true" style="display:none;overflow:hidden;max-height:0;max-width:0;mso-hide:all;opacity:0">${e(m.preview)}${snippetEnd}</div>
<!--[if mso]><table role="presentation" align="center" width="636" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->${content}<!--[if mso]></td></tr></table><![endif]--></body></html>`;
  const direction=s=>rtl?'\u2066'+s+'\u2069':s;
  const email=link?.startsWith('mailto:')?link.slice(7):'';
  const entries=rows.filter(x=>!email||x.value!==email).map(x=>x.label+' · '+(x.latin?direction(x.value):x.value)).join('\n');
  const target=action&&link?action+'\n'+(email||link):'';
  const early=longList||receipt&&m.due||key==='visa',secure=key==='secure';
  const text=['ESSAFARIA VISA OS',internal||!reference?m.header:'',reference?direction(reference):'',
    title+'.',route.join(' · '),...identity.map(x=>x.label+' · '+x.value),amount?m.amountLabel+' · '+direction((m.positive?'+ ':'')+amount):'',
    secure?m.warning:lead,secure?note:'',early?target:'',longList?m.instruction:'',entries,replace?note:'',early?'':target,longList?'':m.instruction,secure?lead:replace?'':note,'ESSAFARIA TRAVEL\n'+place]
    .filter(Boolean).join('\n\n');
  return {html,images,text,subject:m.subject};
}
