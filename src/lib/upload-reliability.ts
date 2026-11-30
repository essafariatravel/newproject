/** Small, allowlisted diagnostic data only. No filename, file bytes, identity or URL. */
export const UPLOAD_CODES = ["FILE_TOO_LARGE","EMPTY_FILE","UNSUPPORTED_TYPE","INVALID_FILENAME","DUPLICATE","SLOT_LIMIT","GUARD_INVALID","GUARD_UNREADABLE","GUARD_PROTECTED","NETWORK","TIMEOUT","HTTP_408","HTTP_413","HTTP_429","HTTP_502","HTTP_503","HTTP_504","VALIDATION","FORBIDDEN","UNAUTHENTICATED","INTERNAL","STORAGE_WRITE_FAILED","STORAGE_READ_FAILED","STORAGE_MISCONFIGURED","RECEIPT_INVALID"] as const;
export const UPLOAD_PHASES = ["selection","inspection","transport","staging","reference","confirmation"] as const;
const MIME: Record<string,string> = {pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
export function uploadExtension(name:string):string {const ext=name.split(".").pop()?.toLowerCase()??"";return Object.hasOwn(MIME,ext)||["heic","heif","tif","tiff","bmp","gif"].includes(ext)?ext:"other";}
export function compatibleMime(name:string,type:string):string {
 const expected=MIME[uploadExtension(name)];const normalized=type.trim().toLowerCase();
 if(expected&&(!normalized||normalized==="application/octet-stream"||normalized==="binary/octet-stream"||(expected==="image/jpeg"&&(normalized==="image/jpg"||normalized==="image/pjpeg"))||(expected==="application/pdf"&&normalized==="application/x-pdf")||(expected==="image/png"&&normalized==="image/x-png")))return expected;
 return normalized;
}
export function uploadBrowser(ua:string):string {
 if(/Edg(?:A|iOS)?\//i.test(ua))return "Edge";
 if(/OPR\/|Opera/i.test(ua))return "Opera";
 if(/SamsungBrowser\//i.test(ua))return "Samsung Internet";
 if(/Firefox\/|FxiOS\//i.test(ua))return "Firefox";
 if(/Chrome\/|CriOS\//i.test(ua))return "Chrome";
 if(/Safari\//i.test(ua))return "Safari";
 return "Other";
}
export function safeUploadCode(code:unknown):string{return typeof code==="string"&&(UPLOAD_CODES as readonly string[]).includes(code)?code:"INTERNAL";}
export function safeUploadFormat(format:unknown):string{return typeof format==="string"&&[...Object.keys(MIME),"heic","heif","tif","tiff","bmp","gif","other"].includes(format)?format:"other";}
export function safeUploadSize(size:unknown):number|null{return typeof size==="number"&&Number.isSafeInteger(size)&&size>=0?Math.min(size,1073741824):null;}
export function retryableUploadStatus(status:number):boolean{return [408,429,502,503,504].includes(status);}
