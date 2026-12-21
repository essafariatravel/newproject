import { CountryFlag } from "@/components/country-flag";

// Only resolve local approved images. Never guess another country's photograph.
export function destinationPhoto(iso:string | null | undefined, wide=false) {
 const code=(iso??"").toLowerCase();
 if(!["eg","cn","qa","id"].includes(code)) return null;
 return "/images/agency/"+code+(wide?(code==="eg"?"-river":"-wide"):"")+".webp";
}

export function DestinationThumbnail({iso}:{iso:string | null | undefined}){
 const src=destinationPhoto(iso);
 return src?<span className="agency-thumb" aria-hidden="true" style={{backgroundImage:"url("+src+")"}}/>:<CountryFlag iso={iso}/>;
}

// Derive the short display from Algiers civil dates. Full timestamps remain available.
export function activityLabel(value:Date|string|null|undefined,locale:"fr"|"en"|"ar",now:Date) {
 if(!value)return "—";
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return "—";
 const timeZone="Africa/Algiers";
 const day=new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"});
 const lang=locale==="ar"?"ar-DZ":locale==="fr"?"fr-FR":"en-GB";
 if(day.format(date)===day.format(now))return date.toLocaleTimeString(lang,{timeZone,hour:"2-digit",minute:"2-digit",hour12:false});
 if(day.format(date)===day.format(now.getTime()-86400000))return {fr:"Hier",en:"Yesterday",ar:"أمس"}[locale];
 const year=new Intl.DateTimeFormat(lang,{timeZone,year:"numeric"});
 return date.toLocaleDateString(lang,{timeZone,day:"numeric",month:"short",year:year.format(date)===year.format(now)?undefined:"numeric"});
}
