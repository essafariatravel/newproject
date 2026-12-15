import type { UiLocale } from "./ui-locale-values";

const actions = [
  {id:"academy",href:"/portal/academy",title:{fr:"Academy · Formations",en:"Academy · Training",ar:"الأكاديمية والتكوين"},terms:"cours apprendre atelier training course learn دورة تدريب التعلم التكوين"},
  {id:"assessment",href:"/portal/academy?view=assessment",title:{fr:"Évaluation et attestations",en:"Assessment and certificates",ar:"التقييم وشهادات النجاح"},terms:"examen réussite certification pdf test results achievement شهادة إثبات"},
  {id:"groups",href:"/portal/applications/groups",title:{fr:"Dossiers groupes",en:"Group cases",ar:"طلبات المجموعات"},terms:"famille family عائلة"},
  {id:"travellers",href:"/portal/applicants",title:{fr:"Voyageurs",en:"Travellers",ar:"المسافرون"},terms:"profils passeport travelers profile passport جواز السفر المسافرين"},
] as const;

function fold(s:string) {
  return s.normalize("NFD").replace(/[\p{M}ـ]/gu,"").toLowerCase().trim();
}

export function findPortalActions(term:string, locale:UiLocale, visible:{groups:boolean;travellers:boolean}) {
  const terms = fold(term).split(/\s+/);
  return actions.flatMap(({id,href,title,terms:keywords})=>{
    if ((id === "groups" || id === "travellers") && !visible[id]) return [];
    const haystack = fold([...Object.values(title),keywords].join(" "));
    return terms.every(word => haystack.includes(word)) ? [{id,href,title:title[locale]}] : [];
  });
}
