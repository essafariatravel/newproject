"use client";
import { useEffect,useRef,useState,useCallback,type RefObject } from "react";
import { openLocalPdf,prewarmLocalPdf,type Load,type Pdf,type Page,type Render } from "@/lib/document-pdf-local";
import { boundedPdfScale,fittedSize,rotatedSize,safeImageDimensions,previewError,type PreviewFailure } from "./preview-policy";
import { samplePage,matchesPage,readTd3,type PageQuality,type PassportRead } from "./intelligence";
import { matchingText,type StaffPreviewFile } from "./workspace-policy";
import { workspaceCopy,type Locale } from "./copy";
export type MediaReport={quality?:PageQuality;page:number;repeated?:boolean;passport?:PassportRead|null;readableText?:boolean;ready:boolean};
type MediaProps={blob:Blob;file:StaffPreviewFile;locale:Locale;onReport:(report:MediaReport)=>void;onError:(error:PreviewFailure)=>void;comparison?:boolean};
function useBox(ref:RefObject<HTMLDivElement|null>){
 const [size,setSize]=useState({width:800,height:600});
 useEffect(()=>{const node=ref.current;if(!node)return;const update=()=>setSize({width:Math.max(1,node.clientWidth-24),height:Math.max(1,node.clientHeight-24)});update();
 const observer=new ResizeObserver(update);observer.observe(node);return()=>observer.disconnect()},[ref]);
 return size;
}
async function pageText(page:Page):Promise<string>{
 const c=await page.getTextContent();let text="";
 for(const item of c.items.slice(0,20000)){
  if(!item||typeof item!=="object")continue;
  const i=item as {str?:unknown;hasEOL?:unknown};
  if(typeof i.str!=="string")continue;
  text+=i.str+(i.hasEOL?"\n":" ");if(text.length>=100000)break;
 }
 return text.slice(0,100000);
}
function PaintPage({pdf,n,rotation,fit,zoom,area,visible,thumbnail=false,onReady,onError,file,locale}:{
 pdf:Pdf;n:number;rotation:number;fit:"page"|"width";zoom:number;area:{width:number;height:number};visible:boolean;thumbnail?:boolean;
 onReady?:(quality:PageQuality|undefined,text:string)=>void;onError:(e:PreviewFailure)=>void;file:StaffPreviewFile;locale:Locale;
}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [painted,setPainted]=useState("");
 const [display,setDisplay]=useState({width:1,height:1});
 const callback=useRef(onReady);callback.current=onReady;
 const key=[n,rotation,fit,zoom,area.width,area.height,visible].join(":");
 useEffect(()=>{
  if(!visible)return;
  let cancelled=false,render:Render|undefined,page:Page|undefined;
  const scratch=document.createElement("canvas");const target=canvas.current;
  const timer=setTimeout(()=>{cancelled=true;try{render?.cancel()}catch{}if(!thumbnail)onError("timeout")},20000);
  void(async()=>{
    try{
      page=await pdf.getPage(n);if(cancelled)return;
      const rotationValue=((page.rotate??0)+rotation)%360;
      const base=page.getViewport({scale:1,rotation:rotationValue});
      const size=fittedSize(base.width,base.height,area.width,area.height,fit,zoom);
      const viewport=page.getViewport({scale:boundedPdfScale(base.width,base.height,(size.width/base.width)*(thumbnail?1:Math.min(2,window.devicePixelRatio||1))),rotation:rotationValue});
      scratch.width=Math.max(1,Math.floor(viewport.width));scratch.height=Math.max(1,Math.floor(viewport.height));
      const ctx=scratch.getContext("2d");if(!ctx)throw Error("canvas");
      render=page.render({canvas:scratch,canvasContext:ctx,viewport,annotationMode:0,background:"#fff"});await render.promise;
      if(cancelled||!target)return;target.width=scratch.width;target.height=scratch.height;
      const out=target.getContext("2d");if(!out)throw Error("canvas");out.drawImage(scratch,0,0);
      setDisplay(size);setPainted(key);
      if(!thumbnail&&callback.current){
        let quality:PageQuality|undefined;try{quality=samplePage(scratch,file.typeCode??"",file.label??file.name,scratch.width,scratch.height,true)}catch{}
        // Rendering is usable before text extraction completes.
        callback.current(quality,"");
        try{const text=await pageText(page);if(!cancelled)callback.current?.(quality,text)}catch{/* text unavailable; rendered pixels remain valid */}
      }
    }catch(e){if(!cancelled&&!thumbnail)onError(previewError(e))}
    finally{clearTimeout(timer);scratch.width=scratch.height=0;try{page?.cleanup()}catch{}}
  })();
  return()=>{cancelled=true;clearTimeout(timer);try{render?.cancel()}catch{}if(target)target.width=target.height=0};
 },[pdf,n,rotation,fit,zoom,area.width,area.height,visible,key,thumbnail,onError,file.typeCode,file.label,file.name]);
 const ready=painted===key;
 return <div className={thumbnail?"staff-doc-thumb-canvas":"staff-doc-page-canvas"} style={thumbnail?undefined:{minHeight:ready?display.height:Math.min(area.height,560)}}>
  {!ready&&!thumbnail&&<p role="status">{workspaceCopy[locale].loadingPage}</p>}
  <canvas ref={canvas} hidden={!ready} role="img" aria-label={file.name+" · "+n} style={{width:display.width,height:display.height}}/>
 </div>;
}
function ScrollPage({pdf,n,rotation,fit,zoom,area,file,locale,onError,active,onPage}:{
 pdf:Pdf;n:number;rotation:number;fit:"page"|"width";zoom:number;area:{width:number;height:number};file:StaffPreviewFile;locale:Locale;onError:(e:PreviewFailure)=>void;active:boolean;onPage:(n:number,quality:PageQuality|undefined,text:string)=>void;
}){
 const [visible,setVisible]=useState(false);const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const node=ref.current;if(!node)return;const o=new IntersectionObserver(entries=>setVisible(Boolean(entries[0]?.isIntersecting)),{rootMargin:"120px 0px"});o.observe(node);return()=>o.disconnect()},[]);
 return <div ref={ref} data-page={n} className="staff-doc-scroll-page" aria-label={workspaceCopy[locale].page+" "+n}>
   <span className="staff-doc-page-label">{workspaceCopy[locale].page} <bdi>{n}</bdi></span>
   <PaintPage pdf={pdf} n={n} rotation={rotation} fit={fit} zoom={zoom} area={area} visible={visible||active} file={file} locale={locale} onError={onError} onReady={(q,t)=>onPage(n,q,t)}/>
 </div>;
}
export function PdfWorkspace({blob,file,locale,onReport,onError,comparison=false}:MediaProps){
 const t=workspaceCopy[locale],stage=useRef<HTMLDivElement>(null),area=useBox(stage);
 const [pdf,setPdf]=useState<Pdf|null>(null),[page,setPage]=useState(1),[zoom,setZoom]=useState(100),[fit,setFit]=useState<"page"|"width">("page"),[rotation,setRotation]=useState(0);
 const [mode,setMode]=useState<"page"|"scroll">("page"),[thumbs,setThumbs]=useState(false),[query,setQuery]=useState(""),[search,setSearch]=useState<{query:string;hits:number[];done:boolean;limited:boolean}|null>(null);
 const [jump,setJump]=useState("1"),[currentReport,setCurrentReport]=useState<MediaReport>({page:1,ready:false});
 const reports=useRef(new Map<number,PageQuality>()),texts=useRef(new Map<number,string>()),searchSeq=useRef(0);
 const error=useCallback((e:PreviewFailure)=>onError(e),[onError]);
 useEffect(()=>{
  const controller=new AbortController();let task:Load|undefined,disposed=false;
  const dispose=()=>{if(task&&!disposed){disposed=true;void task.destroy().catch(()=>{})}};
  const timer=setTimeout(()=>{controller.abort();dispose();error("timeout")},30000);
  void(async()=>{try{
    try{await prewarmLocalPdf()}catch{throw new Error("engine")}
    const bytes=await blob.arrayBuffer();task=await openLocalPdf(bytes,controller.signal);
    if(controller.signal.aborted){dispose();return}
    const doc=await task.promise;if(controller.signal.aborted)return;
    if(!Number.isSafeInteger(doc.numPages)||doc.numPages<1)throw Error("pages");
    setPdf(doc);
  }catch(e){if(!controller.signal.aborted)error(e instanceof Error&&e.message==="engine"?"engine":previewError(e))}
  finally{clearTimeout(timer)}})();
  return()=>{clearTimeout(timer);controller.abort();dispose();searchSeq.current++;reports.current.clear();texts.current.clear()};
 },[blob,error]);
 useEffect(()=>onReport(currentReport),[currentReport,onReport]);
 const total=pdf?.numPages??0;
 const go=(n:number)=>{
  if(!total)return;const next=Math.max(1,Math.min(total,Math.floor(n)));if(next!==page){setPage(next);setJump(String(next));setCurrentReport({page:next,ready:false})}else setJump(String(next));
  if(mode==="scroll")stage.current?.querySelector<HTMLElement>('[data-page="'+next+'"]')?.scrollIntoView({block:"start"});
 };
 const report=useCallback((n:number,q:PageQuality|undefined,text:string)=>{
  if(q){if(reports.current.size>=100&&!reports.current.has(n))reports.current.delete(reports.current.keys().next().value!);reports.current.set(n,q)}
  if(text){if(texts.current.size>=8&&!texts.current.has(n))texts.current.delete(texts.current.keys().next().value!);texts.current.set(n,text)}
  if(n!==page)return;
  const repeat=!!q&&[...reports.current.entries()].some(([i,p])=>i!==n&&matchesPage(q,p));
  setCurrentReport({quality:q,page:n,repeated:repeat,passport:file.passport?readTd3(texts.current.get(n)??""):undefined,readableText:Boolean(texts.current.get(n)?.trim()),ready:true});
 },[page,file.passport]);
 async function runSearch(){
  if(!pdf||!query.trim())return;const q=query.trim().slice(0,100),seq=++searchSeq.current,hits:number[]=[];const max=Math.min(120,pdf.numPages),start=Date.now();
  setSearch({query:q,hits:[],done:false,limited:pdf.numPages>max});
  let limited=pdf.numPages>max;
  for(let n=1;n<=max;n++){
    if(seq!==searchSeq.current)return;if(Date.now()-start>18000){limited=true;break}
    try{const p=await pdf.getPage(n);try{const text=await pageText(p);if(matchingText(text,q))hits.push(n)}finally{try{p.cleanup()}catch{}}}catch{limited=true}
    if(seq!==searchSeq.current)return;
    if(n%6===0)setSearch({query:q,hits:[...hits],done:false,limited});
  }
  if(seq===searchSeq.current)setSearch({query:q,hits,done:true,limited});
 }
 useEffect(()=>{if(mode==="scroll"&&total>200)setMode("page")},[mode,total]);
 const restoreScrollPage=useCallback(()=>{
  if(mode!=="scroll"||!stage.current)return;
  const node=stage.current,center=node.getBoundingClientRect().top+Math.min(120,node.clientHeight/3);
  const candidate=[...node.querySelectorAll<HTMLElement>("[data-page]")].find(p=>{const r=p.getBoundingClientRect();return r.top<=center&&r.bottom>=center});
  const n=Number(candidate?.dataset.page);if(!Number.isSafeInteger(n)||n===page||n<1||n>total)return;
  setPage(n);setJump(String(n));const q=reports.current.get(n),text=texts.current.get(n)??"";
  setCurrentReport({page:n,quality:q,ready:!!q||!!text,repeated:!!q&&[...reports.current.entries()].some(([i,p])=>i!==n&&matchesPage(q,p)),passport:file.passport?readTd3(text):undefined,readableText:Boolean(text.trim())});
 },[mode,page,total,file.passport]);
 const shownThumbs=Array.from({length:Math.min(7,total)},(_,i)=>Math.max(1,Math.min(page-3,total-6))+i);
 return <div className="staff-doc-media">
  <div className="staff-doc-media-tools">
    <button type="button" className="staff-doc-tool" disabled={!pdf||page<=1} onClick={()=>go(page-1)} aria-label={t.backPage}>{locale==="ar"?"→":"←"}</button>
    <form className="staff-doc-page-jump" onSubmit={e=>{e.preventDefault();if(/^\d+$/.test(jump))go(Number(jump))}}><label className="sr-only" htmlFor={file.id+"-page"}>{t.page}</label><input id={file.id+"-page"} inputMode="numeric" size={3} value={jump} onChange={e=>setJump(e.target.value.slice(0,7))}/><span>/<bdi>{total||"…"}</bdi></span></form>
    <button type="button" className="staff-doc-tool" disabled={!pdf||page>=total} onClick={()=>go(page+1)} aria-label={t.nextPage}>{locale==="ar"?"←":"→"}</button>
    <button type="button" className="staff-doc-tool" aria-pressed={fit==="page"&&zoom===100} onClick={()=>{setFit("page");setZoom(100)}}>{t.fit}</button>
    <button type="button" className="staff-doc-tool" aria-pressed={fit==="width"&&zoom===100} onClick={()=>{setFit("width");setZoom(100)}}>{t.width}</button>
    <label className="staff-doc-zoom">{t.zoom}<input aria-label={t.zoom} type="range" min={50} max={250} step={25} value={zoom} onChange={e=>setZoom(Number(e.target.value))}/><bdi>{zoom}%</bdi></label>
    <button type="button" className="staff-doc-tool" onClick={()=>setRotation(r=>(r+90)%360)} aria-label={t.rotate}>↻</button>
    {!comparison&&<><button type="button" className="staff-doc-tool" disabled={!total||total>200} aria-pressed={mode==="scroll"} onClick={()=>setMode(m=>m==="page"?"scroll":"page")}>{mode==="page"?t.continuous:t.pageMode}</button>
      <button type="button" className="staff-doc-tool" aria-pressed={thumbs} onClick={()=>setThumbs(v=>!v)}>{t.thumbnails}</button></>}
  </div>
  {!comparison&&<form className="staff-doc-search" onSubmit={e=>{e.preventDefault();void runSearch()}}><input aria-label={t.search} placeholder={t.search} value={query} onChange={e=>{searchSeq.current++;setQuery(e.target.value);setSearch(null)}} maxLength={100}/><button type="submit" className="staff-doc-tool" disabled={!pdf||!query.trim()}>{t.searchButton}</button></form>}
  {search&&<div className="staff-doc-results" aria-live="polite">{!search.done?t.searching:!search.hits.length?t.noResults:null}{search.hits.slice(0,120).map(n=><button type="button" key={n} className="staff-doc-tool" onClick={()=>go(n)}>{t.page} <bdi>{n}</bdi></button>)}{search.limited&&<small>{t.searchLimited}</small>}</div>}
  {thumbs&&pdf&&<div className="staff-doc-thumbs">{shownThumbs.map(n=><button type="button" key={n} aria-label={t.page+" "+n} aria-pressed={n===page} onClick={()=>go(n)}><PaintPage pdf={pdf} n={n} rotation={0} fit="page" zoom={100} area={{width:76,height:92}} visible thumbnail onError={error} file={file} locale={locale}/><bdi>{n}</bdi></button>)}</div>}
  <div ref={stage} className="staff-doc-stage" aria-busy={!pdf} onScroll={mode==="scroll"?restoreScrollPage:undefined}>
   {!pdf?<p role="status">{t.busy}</p>:mode==="scroll"&&!comparison?Array.from({length:total},(_,i)=><ScrollPage key={i+1} pdf={pdf} n={i+1} area={area} rotation={rotation} fit={fit} zoom={zoom} file={file} locale={locale} onError={error} active={page===i+1} onPage={report}/>):<PaintPage pdf={pdf} n={page} rotation={rotation} fit={fit} zoom={zoom} area={area} visible onReady={(q,text)=>report(page,q,text)} onError={error} file={file} locale={locale}/>}
  </div>
 </div>;
}
export function ImageWorkspace({blob,file,locale,onReport,onError}:MediaProps){
 const t=workspaceCopy[locale],stage=useRef<HTMLDivElement>(null),area=useBox(stage),canvas=useRef<HTMLCanvasElement>(null);
 const [bitmap,setBitmap]=useState<ImageBitmap|HTMLImageElement|null>(null),[zoom,setZoom]=useState(100),[rotation,setRotation]=useState(0),[fit,setFit]=useState<"page"|"width">("page"),[display,setDisplay]=useState({width:1,height:1});
 useEffect(()=>{let cancelled=false,b:ImageBitmap|HTMLImageElement|undefined,url="";
  void(async()=>{try{
    if(typeof createImageBitmap==="function")b=await createImageBitmap(blob);
    else {url=URL.createObjectURL(blob);const image=new Image();image.src=url;await image.decode();b=image}
    if(cancelled){if("close" in b)b.close();return}
    if(!safeImageDimensions(b.width,b.height)){if("close" in b)b.close();onError("large");return}
    setBitmap(b);
  }catch{if(!cancelled)onError("invalid")}})();
  return()=>{cancelled=true;if(b&&"close" in b)b.close();if(url)URL.revokeObjectURL(url)};
 },[blob,onError]);
 useEffect(()=>{
  const c=canvas.current;if(!bitmap||!c)return;
  const sizes=rotatedSize(bitmap.width,bitmap.height,rotation),size=fittedSize(sizes.width,sizes.height,area.width,area.height,fit,zoom);
  const scale=boundedPdfScale(sizes.width,sizes.height,Math.min(1,size.width/sizes.width*Math.min(2,window.devicePixelRatio||1)));
  c.width=Math.max(1,Math.floor(sizes.width*scale));c.height=Math.max(1,Math.floor(sizes.height*scale));
  const ctx=c.getContext("2d");if(!ctx){onError("unavailable");return}
  ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.translate(c.width/2,c.height/2);ctx.rotate(rotation*Math.PI/180);ctx.drawImage(bitmap,-bitmap.width*scale/2,-bitmap.height*scale/2,bitmap.width*scale,bitmap.height*scale);
  setDisplay(size);let q:PageQuality|undefined;try{q=samplePage(c,file.typeCode??"",file.label??file.name,sizes.width,sizes.height)}catch{}
  onReport({quality:q,page:1,ready:true});
  return()=>{c.width=c.height=0};
 },[bitmap,area.width,area.height,fit,zoom,rotation,file.typeCode,file.label,file.name,onReport,onError]);
 return <div className="staff-doc-media"><div className="staff-doc-media-tools">
  <button className="staff-doc-tool" type="button" aria-pressed={fit==="page"&&zoom===100} onClick={()=>{setZoom(100);setFit("page")}}>{t.fit}</button>
  <button className="staff-doc-tool" type="button" aria-pressed={fit==="width"&&zoom===100} onClick={()=>{setZoom(100);setFit("width")}}>{t.width}</button>
  <label className="staff-doc-zoom">{t.zoom}<input aria-label={t.zoom} type="range" min={50} max={250} step={25} value={zoom} onChange={e=>setZoom(Number(e.target.value))}/><bdi>{zoom}%</bdi></label>
  <button className="staff-doc-tool" type="button" aria-label={t.rotate} onClick={()=>setRotation(r=>(r+90)%360)}>↻</button>
 </div><div ref={stage} className="staff-doc-stage" aria-busy={!bitmap}>{!bitmap&&<p role="status">{t.busy}</p>}<canvas ref={canvas} hidden={!bitmap} role="img" aria-label={file.name} style={{width:display.width,height:display.height}}/></div></div>;
}
export function MediaViewer(props:MediaProps){
 return props.blob.type==="application/pdf"?<PdfWorkspace {...props}/>:<ImageWorkspace {...props}/>;
}
