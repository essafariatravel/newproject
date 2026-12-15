"use client";
export function MinorEntry({locale,onClick,disabled=false}:{locale:"fr"|"en"|"ar";onClick:()=>void;disabled?:boolean}){
 const t={fr:{question:"Votre voyageur a moins de 18 ans ?",hint:"Dossier adapté aux mineurs, au même tarif.",action:"Postuler pour un mineur"},en:{question:"Is your traveller under 18?",hint:"A tailored minor application at the same price.",action:"Apply for a minor"},ar:{question:"هل المسافر دون 18 سنة؟",hint:"ملف مخصص للقاصر بنفس السعر.",action:"تقديم طلب لقاصر"}}[locale];
 return <div className="minor-entry"><div><strong>{t.question}</strong><small>{t.hint}</small></div><button type="button" className="btn-secondary" data-testid="apply-for-minor" disabled={disabled} onClick={onClick}>{t.action} <span aria-hidden="true">{locale==="ar"?"←":"→"}</span></button></div>
}
