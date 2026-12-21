"use client";
import type {ReactNode} from "react";
import {StaffDocumentViewer,StaffPreviewButton} from "@/components/staff-document-viewer";
type FileItem={id:string;name:string;mime:string;label?:string;version?:number;size?:string;date?:string;status?:string;family?:string;scope?:string};
/** Agency uses the same protected local renderer. No document review capability is passed. */
export function DocumentPreviewButton({id,children,variant="text",locale="en"}:{id:string;children?:ReactNode;variant?:"text"|"button"|"primary";locale?:"fr"|"en"|"ar"}){
 const label={fr:"Aperçu",en:"Preview",ar:"معاينة"}[locale];
 return <StaffPreviewButton id={id} className={variant==="text"?"case-document-preview":(variant==="primary"?"btn-primary":"btn-secondary")+" btn-sm case-document-preview-action"}>{variant!=="text"?<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg>:null}{children??label}</StaffPreviewButton>;
}
export function DocumentViewerProvider({files,locale,children}:{files:FileItem[];locale:"fr"|"en"|"ar";children:ReactNode}){
 return <StaffDocumentViewer locale={locale} surface="agency" files={files.map(f=>({id:f.id,name:f.name,mime:f.mime,label:f.label,version:f.version,scope:f.scope??"current-provider",family:f.family,sizeLabel:f.size,date:f.date,statusLabel:f.status}))}>{children}</StaffDocumentViewer>;
}
