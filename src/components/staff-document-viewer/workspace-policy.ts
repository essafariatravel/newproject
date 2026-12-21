/** Display-only metadata from the already authorized server page. No storage keys or document bytes. */
export type ReviewCapability={applicationId:string;checklistItemId:string;version:number;updatedAt:string;canAccept:boolean;canReplace:boolean};
export type StaffPreviewFile={
  id:string;name:string;mime:string|null;href?:string;label?:string;
  scope?:string;reference?:string;subject?:string;agency?:string;version?:number;date?:string;
  status?:string;statusLabel?:string;sizeBytes?:number;sizeLabel?:string;typeCode?:string;family?:string;current?:boolean;
  duplicateCount?:number;review?:ReviewCapability;
  passport?:{number:string|null;expiry:string|null};
};
export function scopedFiles<T extends StaffPreviewFile>(files:readonly T[],selected:T):T[]{
  return files.filter(f=>f.id===selected.id||(selected.scope!==undefined&&f.scope===selected.scope));
}
export function needsAttention(file:StaffPreviewFile):boolean {
  return file.current!==false&&Boolean(file.status&&["UPLOADED","UNDER_REVIEW","REJECTED","RESUBMISSION_REQUIRED"].includes(file.status));
}
export function previousVersion<T extends StaffPreviewFile>(files:readonly T[],selected:T):T|undefined {
  if(!selected.scope||!selected.family||selected.version===undefined)return undefined;
  return files.filter(f=>f.id!==selected.id&&f.scope===selected.scope&&f.family===selected.family&&f.version!==undefined&&f.version<selected.version!)
    .sort((a,b)=>(b.version??0)-(a.version??0))[0];
}
export function nextAttention<T extends StaffPreviewFile>(files:readonly T[],selected:T,completed:ReadonlySet<string>):T|undefined {
  const same=scopedFiles(files,selected),at=same.findIndex(f=>f.id===selected.id);
  return [...same.slice(at+1),...same.slice(0,at)].find(f=>needsAttention(f)&&f.review?.canAccept&&!completed.has(f.id));
}
export function normalizedSearch(text:string):string{return text.normalize("NFKD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/\s+/g," ").trim();}
export function matchingText(text:string,query:string):boolean{const q=normalizedSearch(query);return q.length>0&&normalizedSearch(text).includes(q)}
