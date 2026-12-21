import { blankPdfPage, differenceHash, imageSignals, documentKind, type ImageSignals } from "../../lib/document-intelligence";
export type PageQuality={signals:ImageSignals;fingerprint:string;issues:string[]};
/** Bounded local sampling, not consular or identity validation. */
export function samplePage(canvas:HTMLCanvasElement,kindCode:string,kindName:string,originalWidth=canvas.width,originalHeight=canvas.height,pdf=false):PageQuality {
  const sample=document.createElement("canvas");
  const scale=Math.min(1,384/Math.max(canvas.width,canvas.height));
  sample.width=Math.max(3,Math.round(canvas.width*scale));sample.height=Math.max(3,Math.round(canvas.height*scale));
  try{
    const ctx=sample.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("sample");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,sample.width,sample.height);ctx.drawImage(canvas,0,0,sample.width,sample.height);
    const signals=imageSignals(ctx.getImageData(0,0,sample.width,sample.height).data,sample.width,sample.height,originalWidth,originalHeight);
    const kind=documentKind(kindCode,kindName),issues:string[]=[];
    if(blankPdfPage(signals))issues.push("blank");
    else{
      if(!pdf&&Math.min(originalWidth,originalHeight)<300)issues.push("resolution");
      if(signals.sharpness<(kind==="photo"?22:35))issues.push("blur");
      if(signals.mean<45||signals.mean>240)issues.push("exposure");
      if(signals.contrast<18)issues.push("contrast");
    }
    const tiny=document.createElement("canvas");tiny.width=9;tiny.height=8;
    try{const x=tiny.getContext("2d");if(!x)throw Error("sample");x.drawImage(sample,0,0,9,8);
      const p=x.getImageData(0,0,9,8).data;const fingerprint=differenceHash(Array.from({length:72},(_,i)=>.299*p[i*4]!+.587*p[i*4+1]!+.114*p[i*4+2]!));
      return {signals,fingerprint,issues};
    }finally{tiny.width=tiny.height=0}
  }finally{sample.width=sample.height=0}
}
export function matchesPage(a:PageQuality,b:PageQuality):boolean {
  if(a.issues.includes("blank")||b.issues.includes("blank")||a.signals.contrast<18||b.signals.contrast<18)return false;
  if(Math.abs(a.signals.ratio/b.signals.ratio-1)>.035||Math.abs(a.signals.mean-b.signals.mean)>20||Math.abs(a.signals.contrast-b.signals.contrast)>22)return false;
  return a.fingerprint.length===64&&b.fingerprint.length===64&&[...a.fingerprint].filter((s,i)=>s!==b.fingerprint[i]).length<=4;
}
/** ICAO TD3 checksum validation; no inference from unverified/partial characters. */
export function mrzCheck(value:string,check:string):boolean{
  if(!/^[A-Z0-9<]+$/.test(value)||!/^\d$/.test(check))return false;
  const sum=[...value].reduce((n,c,i)=>n+(c==="<"?0:/\d/.test(c)?Number(c):c.charCodeAt(0)-55)*[7,3,1][i%3]!,0);
  return sum%10===Number(check);
}
export type PassportRead={number:string;birthYYMMDD:string;expiryYYMMDD:string;nationality:string;name:string};
export function readTd3(text:string):PassportRead|null {
  // Keep real line boundaries where PDF.js supplies them; tolerate separated character fragments.
  const lines=text.toUpperCase().split(/[\r\n]+/).map(l=>l.replace(/\s+/g,"")).filter(l=>/^[A-Z0-9<]{44}$/.test(l));
  for(let i=0;i+1<lines.length;i++){
    const a=lines[i]!,b=lines[i+1]!;
    if(!/^P[A-Z<][A-Z<]{3}[A-Z<]{39}$/.test(a)||!/^([A-Z0-9<]{9})\d[A-Z<]{3}\d{6}\d[MF<]\d{6}\d[A-Z0-9<]{14}[0-9<]\d$/.test(b))continue;
    if(!mrzCheck(b.slice(0,9),b[9]!)||!mrzCheck(b.slice(13,19),b[19]!)||!mrzCheck(b.slice(21,27),b[27]!)||!mrzCheck(b.slice(0,10)+b.slice(13,20)+b.slice(21,43),b[43]!))continue;
    return {number:b.slice(0,9).replace(/<+$/,""),birthYYMMDD:b.slice(13,19),expiryYYMMDD:b.slice(21,27),nationality:b.slice(10,13),name:a.slice(5).replace(/<+/g," ").trim()};
  }
  return null;
}
export function passportMatch(read:PassportRead,declared:{number:string|null;expiry:string|null}):{number:"match"|"different"|"unknown";expiry:"match"|"different"|"unknown"}{
  const n=declared.number?.toUpperCase().replace(/\s/g,""),e=declared.expiry?.match(/^\d{4}-\d{2}-\d{2}$/)?declared.expiry.slice(2).replace(/-/g,""):null;
  return {number:n?(n===read.number?"match":"different"):"unknown",expiry:e?(e===read.expiryYYMMDD?"match":"different"):"unknown"};
}
