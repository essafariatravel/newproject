type Copy=(fr:string,en:string,ar:string)=>string;
export function replacement(note:string,doc:string,t:Copy):{reason:string;expected:string}|null;
export function cancellationReason(note:string,t:Copy):string;
