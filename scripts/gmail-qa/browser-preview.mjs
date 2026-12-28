// GitHub Linux runner, freshly generated synthetic specimens. No URL or recipient argument.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gallery} from '../../src/lib/visa-os-gmail/preview/gallery.mjs';
const root=mkdtempSync(join(tmpdir(),'visaos-catalogue-'));
try{
 const path=join(root,'index.html');
 const inspect=`<script>
 let checked=0;
 const finish=result=>{document.body.replaceChildren();document.body.textContent='VISAOS_LAYOUT_'+result+'_'+checked};
 const verify=(ok,name)=>{if(!ok)throw new Error(name)};
 async function checkGallery(){
  await new Promise(resolve=>setTimeout(resolve,100));
  verify(jump.options.length===25,'navigation');
  search.value="dossier";search.dispatchEvent(new Event('input'));
  verify(rows.querySelectorAll('button').length>=2,'filter');search.value="";menu();
  for(let i=0;i<data.length;i++){
    select(i);
    for(const who of Object.keys(data[i].versions)){
     to.value=who;to.onchange();
     for(const language of ['fr','ar','en']){
      document.querySelector('#lang button[lang="'+language+'"]').click();
      await new Promise(resolve=>{mail.addEventListener('load',resolve,{once:true})});
      const doc=mail.contentDocument;
      verify(doc&&doc.documentElement.lang===language,'language');
      verify(doc.images.length===(data[i].number==='01'?6:data[i].number.startsWith('02')?3:2)&&Array.from(doc.images).every(img=>img.naturalWidth>0),'CID');
      verify(!doc.querySelector('[href],script,form,iframe'),'inert');
      verify(doc.querySelector('h1').textContent.length>1,'title');
      verify(doc.documentElement.dir===(language==='ar'?'rtl':'ltr'),'direction');
      const original=Array.from(doc.images,img=>img.src);
      // Some mail clients insert the content in an LTR host and drop the
      // original head. Essential direction, hierarchy and actions must survive.
      const sheets=Array.from(doc.querySelectorAll('style'));
      const hosts=[doc.documentElement,doc.body].map(el=>[el,el.dir,el.lang,el.style.cssText]);
      // Inspect both versions before removing the images. Re-decoding CIDs
      // under a virtual clock would race Chrome's end-of-page capture.
      for(const enabled of [true,false]) {
       if(!enabled)for(const img of doc.images){img.removeAttribute('src');img.style.visibility='hidden';}
       for(const stripped of [false,true]){
        for(const style of sheets)if(stripped)style.remove();else doc.head.append(style);
        for(const [el,dir,lang,css] of hosts){
         el.dir=stripped?'ltr':dir;el.lang=stripped?'en':lang;el.style.cssText=stripped?'':css;
        }
        for(const width of (stripped?[320,390]:[320,375,700,1200])){
        mail.style.width=width+'px';fit();
        verify(mail.clientWidth===width,'width');
        verify(doc.documentElement.scrollWidth<=width+1,'overflow');
        const b=doc.querySelector('a[aria-disabled]:not(.contact)');
        const dir=language==='ar'?'rtl':'ltr';
        verify(doc.defaultView.getComputedStyle(doc.querySelector('h1')).direction===dir,'bidi');
        const ctas=doc.querySelectorAll('a[aria-disabled]:not(.contact)');
        verify(ctas.length===(['01','05'].includes(data[i].number)?0:1),'cta');
        if(b)verify(b.getBoundingClientRect().height>=44,'touch');
        for(const el of doc.querySelectorAll('h1,td,div,a,img')){
          if(!el.offsetWidth||!el.offsetHeight)continue;
          const box=el.getBoundingClientRect();
          verify(box.left>=-1&&box.right<=width+1,'bounds');
          if(el.clientWidth)verify(el.scrollWidth<=el.clientWidth+1,'clip');
        }
        verify(doc.body.getBoundingClientRect().height<1800&&doc.body.getBoundingClientRect().height>340,'height');
        verify(doc.body.innerText.length>100,'text');
        verify(!enabled||original.every(url=>url.startsWith('data:image/')),'local');
        checked++;
        }
       }
      }
     }
    }
  }
  mail.style.removeProperty('width');el('narrow').click();verify(mail.clientWidth===375,'phone');
  el('wide').click();verify(mail.clientWidth>540,'desktop');
  verify(checked===900,'count');finish('PASS');
 }
 checkGallery().catch(error=>finish('FAIL_'+error.message.replace(/[^a-zA-Z]/g,'').slice(0,28)));
 </script>`;
 writeFileSync(path,gallery().replace('</body></html>',inspect+'</body></html>'));
 const chrome=spawnSync(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':'google-chrome',['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--disable-extensions','--window-size=1460,1100','--virtual-time-budget=120000','--user-data-dir='+join(root,'browser'),'--dump-dom',pathToFileURL(path).href],{encoding:'utf8',maxBuffer:10e6,timeout:90000});
 const summary=chrome.stdout?.match(/VISAOS_LAYOUT_(?:PASS|FAIL)_[a-zA-Z_0-9]+/g)?.at(-1);
 if(chrome.status!==0||summary!=='VISAOS_LAYOUT_PASS_900')throw Error(summary??('No local Chrome result '+chrome.status+' '+(chrome.error?.code||'')));
 console.log(summary);
}finally{rmSync(root,{recursive:true,force:true,maxRetries:3});}
