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
