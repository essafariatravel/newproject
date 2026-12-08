import {cleanBundle,type LessonBundle} from "@/app/portal/academy/lms-model";
import type {ModuleId} from "@/app/portal/academy/curriculum";
export function parseStudioImport(text:string,module:ModuleId):LessonBundle|null{
 if(text.length>64000)return null;try{const v:unknown=JSON.parse(text);if(!v||typeof v!=="object"||Array.isArray(v))return null;const x=v as Record<string,unknown>;return x.schema===2&&x.status==="DRAFT_ONLY"&&x.module===module?cleanBundle(x.content):null}catch{return null}
}
