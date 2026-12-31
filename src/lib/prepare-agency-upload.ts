import { MAX_UPLOAD_BYTES } from "./types";
import { fileNameProblem } from "./filename";
import { compatibleMime, uploadExtension } from "./upload-reliability";
import { reportUploadFailure } from "./upload-recovery-browser";

type Locale = "fr" | "en" | "ar";
export const MAX_AGENCY_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_PIXELS = 50_000_000;

export const uploadLimitLabel = (locale: Locale) => ({
  fr: "PDF, JPEG, PNG, WEBP jusqu’à 20 Mo si compressibles à 2 Mo · DOC, DOCX jusqu’à 2 Mo",
  en: "PDF, JPEG, PNG, WEBP up to 20 MB if reducible to 2 MB · DOC, DOCX up to 2 MB",
  ar: "PDF وJPEG وPNG وWEBP حتى 20 ميغابايت إذا أمكن ضغطها إلى 2 ميغابايت · DOC وDOCX حتى 2 ميغابايت"
})[locale];
export const preparingLabel = (locale: Locale) => ({
  fr: "Optimisation sur cet appareil…", en: "Optimizing on this device…", ar: "جارٍ الضغط على هذا الجهاز…"
})[locale];
export const preparedLabel = (locale: Locale) => ({
  fr: "Copie optimisée", en: "Optimized copy", ar: "نسخة مضغوطة"
})[locale];
const messages = {
  SOURCE_LIMIT: {
    fr: "Ce fichier dépasse 20 Mo. Choisissez une copie plus légère.",
    en: "This file exceeds 20 MB. Choose a smaller copy.",
    ar: "يتجاوز الملف 20 ميغابايت. اختاروا نسخة أصغر."
  },
  WORD_LIMIT: {
    fr: "Les fichiers Word sont limités à 2 Mo. Réduisez le fichier ou exportez-le en PDF.",
    en: "Word files are limited to 2 MB. Reduce the file or export it as a PDF.",
    ar: "الحد الأقصى لملفات Word هو 2 ميغابايت. قلّلوا الحجم أو صدّروا الملف بصيغة PDF."
  },
  PDF_PROTECTED: {
    fr: "Ce PDF signé, protégé ou interactif doit rester intact. Choisissez une version de 2 Mo maximum.",
    en: "This signed, protected or interactive PDF cannot be modified. Choose a version up to 2 MB.",
    ar: "لا يمكن تعديل ملف PDF الموقّع أو المحمي أو التفاعلي. اختاروا نسخة لا تتجاوز 2 ميغابايت."
  },
  INVALID_SOURCE: {
    fr: "Vérifiez le nom et le format du fichier ou choisissez une autre copie.",
    en: "Check the file name and format or choose another copy.",
    ar: "تحققوا من اسم الملف وصيغته أو اختاروا نسخة أخرى."
  },
  CANNOT_REDUCE: {
    fr: "Impossible de préparer une copie de 2 Mo sur cet appareil. L’original est intact. Choisissez une version plus légère.",
    en: "Could not prepare a 2 MB copy on this device. Your original is unchanged. Choose a smaller version.",
    ar: "تعذّر إعداد نسخة بحجم 2 ميغابايت على هذا الجهاز. بقي الأصل دون تعديل. اختاروا نسخة أصغر."
  }
};
export function preparationMessage(error: unknown, locale: Locale) {
  const code = error instanceof Error ? error.message : "";
  return (Object.prototype.hasOwnProperty.call(messages, code)
    ? messages[code as keyof typeof messages] : messages.CANNOT_REDUCE)[locale];
}
export function needsPreparation(files: File[]) {
  return files.some(file => file.size > MAX_UPLOAD_BYTES);
}

// Read only a bounded header before allocating a bitmap. Never flatten animated media.
function dimensions(bytes: Uint8Array, mime: string) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (i: number) => String.fromCharCode(...bytes.subarray(i, i + 4));
  const fail = (): never => { throw new Error("INVALID_SOURCE"); };
  if (bytes.length < 24) return fail();
  if (mime === "image/png" && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && tag(12) === "IHDR") {
    for (let i=8; i+8<=bytes.length; i+=12+view.getUint32(i)) {
      if (tag(i+4)==="acTL") return fail();
      if (tag(i+4)==="IDAT") return [view.getUint32(16),view.getUint32(20)] as const;
    }
  }
  if (mime === "image/webp" && tag(0)==="RIFF" && tag(8)==="WEBP" && bytes.length>=30) {
    if(tag(12)==="VP8X" && !(view.getUint8(20)&2)) {
      const u24=(i:number)=>view.getUint16(i,true)+65536*view.getUint8(i+2);
      return [1+u24(24),1+u24(27)] as const;
    }
    if(tag(12)==="VP8L" && bytes[20]===0x2f) {
      const bits=view.getUint32(21,true);
      return [1+(bits&16383),1+((bits>>>14)&16383)] as const;
    }
    if(tag(12)==="VP8 ") return [view.getUint16(26,true)&16383,view.getUint16(28,true)&16383] as const;
  }
  if (mime==="image/jpeg" && view.getUint16(0)===0xffd8) {
    let i=2;
    while (i+9<=bytes.length && bytes[i]===0xff) {
      while (i<bytes.length && bytes[i]===0xff) i++;
      if (i+8>bytes.length) break;
      const marker=view.getUint8(i++), length=view.getUint16(i);
      if (length<2 || marker===0xda || marker===0xd9) break;
      if ([0xc0,0xc1,0xc2].includes(marker)) return [view.getUint16(i+5),view.getUint16(i+3)] as const;
      i+=length;
    }
  }
  return fail();
}

async function optimizeImage(file: File, mime: string) {
  const [w,h] = dimensions(new Uint8Array(await file.slice(0,1024*1024).arrayBuffer()),mime);
  if (!w || !h || w*h>MAX_PIXELS || Math.max(w,h)>20000) throw new Error("CANNOT_REDUCE");
  const bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
  const canvas=document.createElement("canvas");
  try {
    if (bitmap.width*bitmap.height!==w*h) throw new Error("INVALID_SOURCE");
    const longer=Math.max(bitmap.width,bitmap.height);
    for (const edge of [3200,2560,2048,1680]) {
      const scale=Math.min(1,edge/longer);
      const width=Math.max(1,Math.round(bitmap.width*scale));
      if (canvas.width===width && canvas.height===Math.max(1,Math.round(bitmap.height*scale)) && edge!==3200) continue;
      canvas.width=width;
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext("2d",{alpha:false});
      if(!context) break;
      context.fillStyle="#fff";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.imageSmoothingQuality="high";
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const quality of [0.92,0.83,0.74]){
        const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
        if(blob?.type==="image/jpeg" && blob.size>0 && blob.size<=MAX_UPLOAD_BYTES) {
          return new File([blob],file.name.replace(/\.[^.]+$/,".jpg"),{type:blob.type,lastModified:file.lastModified});
        }
      }
    }
    throw new Error("CANNOT_REDUCE");
  } finally {
    bitmap.close();
    canvas.width=canvas.height=0;
  }
}

function checkSource(file: File) {
  if (!file.size || fileNameProblem(file.name)) throw new Error("INVALID_SOURCE");
  const ext=uploadExtension(file.name);
  if (ext==="doc" || ext==="docx") throw new Error("WORD_LIMIT");
  if (file.size>MAX_AGENCY_SOURCE_BYTES) throw new Error("SOURCE_LIMIT");
  const mime=compatibleMime(file.name,file.type);
  const expected=compatibleMime(file.name,"");
  if (!expected || expected!==mime || !["application/pdf","image/jpeg","image/png","image/webp"].includes(mime))
    throw new Error("INVALID_SOURCE");
  return mime;
}

// Work sequentially. Return a complete new list or reject without changing any selection.
// The original File object is required for traveller references and staging retries.
export async function prepareAgencyFiles(files: File[]): Promise<File[]> {
  const result: File[]=[];
  let current: File | undefined;
  try {
    const types=files.map(file=>{
      current=file;
      return file.size>MAX_UPLOAD_BYTES ? checkSource(file) : null;
    });
    for(const [index,file] of files.entries()) {
      const mime=types[index];
      if(!mime){result.push(file);continue;}
      current=file;
      const copy=mime==="application/pdf"
        ? await (await import("./optimize-scan-pdf")).optimizeScanPdf(file,MAX_UPLOAD_BYTES)
        : await optimizeImage(file,mime);
      if(!copy.size || copy.size>MAX_UPLOAD_BYTES || fileNameProblem(copy.name)) throw new Error("CANNOT_REDUCE");
      result.push(copy);
    }
    return result;
  } catch (error) {
    const message=error instanceof Error ? error.message : "";
    reportUploadFailure("selection",message==="INVALID_SOURCE"?"UNSUPPORTED_TYPE":message==="PDF_PROTECTED"?"GUARD_PROTECTED":
      message==="SOURCE_LIMIT"||message==="WORD_LIMIT"?"FILE_TOO_LARGE":"OPTIMIZATION_FAILED",current);
    throw error;
  }
}
