type Phrase=readonly [string,string,string];
type Correction={label:Phrase;guidance:Phrase;reason:Phrase;expected:Phrase};
export const corrections: readonly Correction[];
export function selectedCorrections(value:string): Correction[];
