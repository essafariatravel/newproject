import type {RuleDraftPlan} from "./application-rule-draft";
/** Reminders concern resolved, incomplete minor supporting documents only.
 * Do not prompt users to circumvent a blocked family situation. */
export function missingMinorComplements(plan:RuleDraftPlan,needsReview:boolean){
 if(needsReview||plan.blockers.length)return 0;
 return plan.members.reduce((n,m)=>n+(m.resolution.minor===true&&!m.resolution.blockers.length?m.resolution.requirements.filter(r=>r.section==="minor"&&r.required&&m.missing.includes(r.code)).length:0),0);
}
export function minorReminderCopy(locale:"fr"|"en"|"ar",count:number){
 return ({
 fr:{title:"Chine · Compléments mineur",body:`${count} pièce(s) complémentaire(s) manquante(s). Reprenez votre brouillon pour les ajouter.`},
 en:{title:"China · Minor supporting documents",body:`${count} supporting document(s) missing. Resume your draft to add them.`},
 ar:{title:"الصين · وثائق القاصر الإضافية",body:`الوثائق الإضافية الناقصة: ${count}. استأنف المسودة لإضافتها.`}
 })[locale];
}
