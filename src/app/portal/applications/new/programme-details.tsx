import {destinationPhoto} from "@/app/portal/agency-destination";
import type {WizardCountry, WizardVisaOption} from "./request-wizard";
import {workflowCopy} from "./workflow-copy";

export function ProgrammePhoto({country, small=false}:{country?:WizardCountry|null;small?:boolean}) {
  const source=destinationPhoto(country?.iso,!small);
  return source?<img className={small?"route-thumb":"route-photo"} src={source} alt="" decoding="async"/>:null;
}

export function ProgrammeTerms({visa,locale}:{visa?: WizardVisaOption|null;locale:keyof typeof workflowCopy}) {
  if (!visa?.description?.trim()) return null;
  return <section className="route-terms">
    <h3>{workflowCopy[locale].terms}</h3>
    <p>{visa.description.split(/(\*\*[^*]+\*\*)/g).map((part,i)=>i%2?<strong key={i}>{part.slice(2,-2)}</strong>:part)}</p>
  </section>;
}
