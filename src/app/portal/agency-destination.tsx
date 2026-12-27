import { CountryFlag } from "@/components/country-flag";

import imageAE from "./panorama-images/AE.webp";
import imageAM from "./panorama-images/AM.webp";
import imageAZ from "./panorama-images/AZ.webp";
import imageBJ from "./panorama-images/BJ.webp";
import imageBT from "./panorama-images/BT.webp";
import imageDJ from "./panorama-images/DJ.webp";
import imageET from "./panorama-images/ET.webp";
import imageFR from "./panorama-images/FR.webp";
import imageGH from "./panorama-images/GH.webp";
import imageJO from "./panorama-images/JO.webp";
import imageKH from "./panorama-images/KH.webp";
import imageLB from "./panorama-images/LB.webp";
import imageLK from "./panorama-images/LK.webp";
import imageMG from "./panorama-images/MG.webp";
import imageOM from "./panorama-images/OM.webp";
import imageTH from "./panorama-images/TH.webp";
import imageTR from "./panorama-images/TR.webp";
import imageTZ from "./panorama-images/TZ.webp";
import imageUG from "./panorama-images/UG.webp";
import imageUZ from "./panorama-images/UZ.webp";
import imageVN from "./panorama-images/VN.webp";
import imageZA from "./panorama-images/ZA.webp";

const agencyPhotos = new Map([
  ["ae", imageAE.src],
  ["am", imageAM.src],
  ["az", imageAZ.src],
  ["bj", imageBJ.src],
  ["bt", imageBT.src],
  ["dj", imageDJ.src],
  ["et", imageET.src],
  ["fr", imageFR.src],
  ["gh", imageGH.src],
  ["jo", imageJO.src],
  ["kh", imageKH.src],
  ["lb", imageLB.src],
  ["lk", imageLK.src],
  ["mg", imageMG.src],
  ["om", imageOM.src],
  ["th", imageTH.src],
  ["tr", imageTR.src],
  ["tz", imageTZ.src],
  ["ug", imageUG.src],
  ["uz", imageUZ.src],
  ["vn", imageVN.src],
  ["za", imageZA.src],
]);

// Only resolve local approved images. Never guess another country's photograph.
export function destinationPhoto(iso:string | null | undefined, wide=false) {
 const code=(iso??"").toLowerCase();
 if(!["eg","cn","qa","id"].includes(code)) return agencyPhotos.get(code) ?? null;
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
