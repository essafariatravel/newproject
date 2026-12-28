import type {EventKind} from "../gmail.mjs";
export declare const TYPES:readonly EventKind[];
export declare function audienceFor(type:string):"agency"|"staff"|null;
export declare function permits(env:Partial<NodeJS.ProcessEnv>,type:string,audience:string):boolean;
export declare const variants:readonly (readonly [string,EventKind,string])[];
