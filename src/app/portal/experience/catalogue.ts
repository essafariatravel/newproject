import "server-only";
import { readCatalogueChanges } from "@/lib/catalogue-changes";
import { listRequirementsForVisaTypes } from "@/lib/requests";
import { countryName } from "@/lib/country-names";
import { configName,configDescription } from "@/lib/config-localization";
import { bookingCatalogueFingerprint } from "@/lib/booking-catalogue-fingerprint";
import { sharedDocumentCode } from "@/lib/group-policy";
import { panoramaLabel } from "./labels";
import { agencyDocumentName } from "../agency-document-name";

const order = ["CN","EG","ID","QA","AM","AZ","BJ","BT","DJ","ET","GH","JO","KH","LB","LK","MG","OM","TH","TR","TZ","UG","UZ","VN","ZA"];
const rank=(iso:string|null)=>{const position=order.indexOf(iso??"");return position<0?order.length:position};

// Keep the short display labels and order of the approved picker. Availability,
// prices, processing times and the exact submission fingerprint come from one read.
export async function catalogueForWorkspace() {
  const {programmes,changes}=await readCatalogueChanges();
  const requirements=await listRequirementsForVisaTypes(programmes.map(p=>p.id));
  const offers=programmes.map(p=>{
    const check= requirements[p.id]??[];
    const iso=p.countryIso2??"";
    const country=iso==="VN"?"Vietnam":countryName({name:p.countryName,iso2:p.countryIso2},"fr");
    const title=configName(p,"fr").trim().replace(/\s+/g," ");
    const name=iso==="CN"?title.replace(/^Visa Sticker /i,""):title;
    return {
      id:p.id,countryId:p.countryId,country,iso,name,code:p.code,
      price:Number(p.fee),fee:p.fee,min:p.minDays,max:p.maxDays,
      desc:(configDescription(p,"fr")??"").trim().replace(/\s+/g," ").replace(/ ; /g,". ").replace(/\*\*([^*]+)\*\*/g,"$1"),fingerprint:bookingCatalogueFingerprint(p,check),
      requirements:check.map(d=>({
        id:d.documentTypeId,code:d.code,required:d.required,notes:d.notes,shared:sharedDocumentCode(d.code),
        label:panoramaLabel(agencyDocumentName(d.code,d.name,"fr",d.nameFr)),
        en:agencyDocumentName(d.code,d.name,"en"),ar:agencyDocumentName(d.code,d.name,"ar",d.nameAr),
      })),
      en:{name:configName(p,"en"),desc:configDescription(p,"en")},
      ar:{name:configName(p,"ar"),desc:configDescription(p,"ar")},
    };
  }).sort((a,b)=>rank(a.iso)-rank(b.iso)||a.country.localeCompare(b.country,"fr")||
    a.name.localeCompare(b.name,"fr"));
  const stories=changes.flatMap(change=>{
    const offer=offers.find(p=>p.id===change.programmeId);
    if(!offer)return [];
    return [{id:offer.id,kind:change.kind,at:change.at,before:change.before,after:change.after}];
  });
  return {offers,stories};
}
