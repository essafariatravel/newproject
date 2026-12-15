import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PageSizes, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Certificate } from "./academy-certificate";

const [W,H]=PageSizes.A4.slice().reverse();
const color=(hex:string)=>rgb(...[0,2,4].map(i=>Number.parseInt(hex.slice(i,i+2),16)/255) as [number,number,number]);
const navy=color("0A223D"), blue=color("1B4161"), gold=color("C1964A"), sand=color("F2D398"),
  deepGold=color("856022"), white=color("FFFFFF"), slate=color("40586E"), line=color("D1DCE4");
const arabic=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/;

async function fonts(doc:PDFDocument) {
  const buffers=await Promise.all([
    readFile(path.join(process.cwd(),"public/fonts/Barlow-Regular.ttf")),
    readFile(path.join(process.cwd(),"public/fonts/Barlow-SemiBold.ttf")),
    readFile(path.join(process.cwd(),"public/fonts/IBMPlexSansArabic-Regular.ttf")),
    readFile(path.join(process.cwd(),"public/fonts/IBMPlexSansArabic-SemiBold.ttf")),
  ]);
  return Promise.all(buffers.map(bytes=>doc.embedFont(bytes,{subset:true})));
}

// Separate writing systems before shaping. Keep Latin identifiers and numbers LTR.
function runs(value:string, family:PDFFont[], strong:boolean) {
  const parts=value.split(/(\d+(?:[./-]\d+)*|[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]+(?: +[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]+)*)/).filter(Boolean);
  if(arabic.test(value) && !/^[a-zÀ-ž]/i.test(value))parts.reverse();
  return parts.map(text=>{
    const font=family[(arabic.test(text)?2:0)+(strong?1:0)]!;
    return {text,font,width:font.widthOfTextAtSize(text,1)};
  });
}

function compass(page:PDFPage,x:number,y:number) {
  const ring=(size:number,stroke:number,c=gold)=>page.drawCircle({x,y,size,borderWidth:stroke,borderColor:c});
  for(const radius of [56,65,69])ring(radius,.55);
  for(let i=0;i<72;i++){
    const a=i*Math.PI/36;
    const point=(r:number)=>({x:x+Math.cos(a)*r,y:y+Math.sin(a)*r});
    page.drawLine({start:point(i%3===0?57:60),end:point(64),thickness:i%9===0?1.3:.5,color:sand});
  }
  // A nautical compass rose in two inks.
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4, r=i%2?31:48;
    const ray=(angle:number,radius:number)=>[Math.cos(angle)*radius,Math.sin(angle)*radius].join(" ");
    for(const dir of [-1,1]){
      const d="M0 0 L"+ray(a,r)+" L"+ray(a+dir*Math.PI/8,10)+" Z";
      page.drawSvgPath(d,{x,y,color:dir<0?sand:gold});
    }
  }
  page.drawCircle({x,y,size:6,color:navy,borderColor:sand,borderWidth:1});
  page.drawCircle({x,y,size:2,color:sand});
}

export async function renderCertificate(data:Certificate) {
  const doc=await PDFDocument.create();
  const {copy:c,sample,locale}=data, rtl=locale==="ar";
  doc.setTitle((sample?"SPECIMEN · ":"")+c.title+" · ESSAFARIA Academy");
  doc.setAuthor("ESSAFARIA TRAVEL");
  doc.setCreator("ESSAFARIA Academy");
  doc.setLanguage(locale);
  doc.registerFontkit(fontkit);
  const [family,logo]=await Promise.all([fonts(doc),
    readFile(path.join(process.cwd(),"public/images/essafaria-logo.png")).then(bytes=>doc.embedPng(bytes))]);
  const page=doc.addPage([W!,H!]);
  const w=page.getWidth(),h=page.getHeight(),band=200,panelX=rtl?0:w-band,axis=panelX+band/2;
  const left=(rtl?band:0)+49,right=(rtl?w:w-band)-49,available=right-left;
  const anchor=rtl?right:left,align=rtl?"right":"left";
  function write(value:string,x:number,y:number,height:number,options:{
    bold?:boolean; ink?:ReturnType<typeof color>; max?:number; align?:"left"|"center"|"right";
  }={}){
    if(!value)return;
    const parts=runs(value,family,!!options.bold),em=parts.reduce((sum,p)=>sum+p.width,0);
    const size=Math.min(height,(options.max??available)/Math.max(.01,em)),width=em*size;
    const a=options.align??align;
    let current=x-(a==="right"?width:a==="center"?width/2:0);
    for(const p of parts){
      page.drawText(p.text,{x:current,y:h-y,size,font:p.font,color:options.ink??navy});
      current+=p.width*size;
    }
  }
  function rule(y:number,ink=line,thickness=.75){
    page.drawLine({start:{x:left,y:h-y},end:{x:right,y:h-y},color:ink,thickness});
  }
  function personalized(text:string,baseline:number,maxSize:number,minSize:number,ink=navy,strong=true){
    const em=runs(text,family,strong).reduce((sum,p)=>sum+p.width,0);
    if(em*minSize<=available){write(text,anchor,baseline,maxSize,{ink,bold:strong});return;}
    const chars=Array.from(text),mid=Math.ceil(chars.length/2);
    let cut=mid;
    for(let delta=0;delta<mid*.32;delta++){
      if(chars[mid+delta]===" "){cut=mid+delta;break;}
      if(chars[mid-delta]===" "){cut=mid-delta;break;}
    }
    for(const [i,part] of [chars.slice(0,cut),chars.slice(cut)].entries())
      write(part.join("").trim(),anchor,baseline+(i-.5)*minSize*1.1,minSize,{ink,bold:strong});
  }

  page.drawRectangle({x:0,y:0,width:w,height:h,color:white});
  page.drawRectangle({x:panelX,y:0,width:band,height:h,color:navy});
  page.drawRectangle({x:rtl?band-3:panelX,y:0,width:3,height:h,color:gold});
  // Fine curved parallels, kept away from the certificate text.
  for(let i=0;i<24;i++){
    const rise=62+i*5;
    page.drawSvgPath("M0 "+rise+" C65 "+(rise+18)+" 125 "+(rise-115)+" 200 "+(rise-107),
      {x:panelX,y:h,borderColor:blue,borderWidth:.62});
    page.drawSvgPath("M0 "+(rise+456)+" C62 "+(rise+390)+" 112 "+(rise+420)+" 200 "+(rise+471),
      {x:panelX,y:h,borderColor:blue,borderWidth:.62});
  }
  const center={align:"center",max:164} as const;
  write("ESSAFARIA",axis,90,14,{...center,ink:white,bold:true});
  write("A C A D E M Y",axis,110,10,{...center,ink:sand,bold:true});
  compass(page,axis,h-237);
  write(c.score,axis,359,14,{...center,ink:sand});
  write(data.score+" / 8",axis,406,41,{...center,ink:white,bold:true});
  write(sample?c.sample.toLocaleUpperCase(locale):c.award,axis,435,13,{...center,ink:sand,bold:true});
  write(data.year,axis,551,15,{...center,ink:white,bold:true});

  const logoH=54,logoW=logoH*logo.width/logo.height;
  page.drawImage(logo,{x:rtl?right-logoW:left,y:h-89,width:logoW,height:logoH});
  const end=rtl?left:right,endAlign=rtl?"left":"right";
  write(sample?"SPECIMEN":c.type,end,60,13,{align:endAlign,bold:true,ink:deepGold});
  write("VISA OS   /   "+data.year,end,80,10.5,{align:endAlign,ink:slate});
  rule(109);
  write(c.title,anchor,175,rtl?42:44,{bold:true});
  page.drawRectangle({x:rtl?right-54:left,y:h-198,width:54,height:2.6,color:gold});
  write(c.prefix,anchor,236,16,{ink:slate});
  personalized(data.name,287,36,22);
  personalized(data.agency,326,17,13,slate,false);
  write(c.passed,anchor,365,15,{ink:slate});
  write(c.course,anchor,396,24,{bold:true});
  rule(429);
  write(c.date,anchor,454,11.5,{ink:slate});
  write(data.date,anchor,475,15,{bold:true});
  write(c.version,end,454,11.5,{ink:slate,align:endAlign});
  write("V"+data.bankVersion,end,475,15,{bold:true,align:endAlign});
  rule(497);
  write(c.ref,anchor,523,11,{ink:slate});
  write(data.reference,end,523,11.5,{align:endAlign,bold:true,max:available*.69});
  write(sample?c.disclaimer:c.limit,anchor,555,10.6,{ink:slate});
  return doc.save();
}
