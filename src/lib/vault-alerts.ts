import { logEvent } from "@/lib/observability";
import { vaultStorageLimits } from "@/lib/traveller-hub-policy";

export const MAX_VAULT_PROFILE_FILES=50;
type Usage={agency:number;global:number;database:number;profile:number};
export type VaultPressure={
  level:"normal"|"warning"|"critical";
  agency:number;global:number;database:number|null;profile:number;
};

// Expose only maximum utilization percentages. Compare the unrounded byte
// counts first so a quota one byte short of a threshold never trips it.
export function vaultPressure(usage:Usage,env:Record<string,string|undefined>=process.env):VaultPressure|null {
  const limits=vaultStorageLimits(env);
  const percent=(n:number,limit:number)=>Math.floor(100*n/limit);
  const {agency,global,database,profile}=usage;
  if(![agency,global,database,profile].every(v=>Number.isSafeInteger(v)&&v>=0))return null;
  const values={
    agency:percent(agency,limits.agency),global:percent(global,limits.global),
    database:limits.database===null?null:percent(database,limits.database),
    profile:percent(profile,MAX_VAULT_PROFILE_FILES),
  };
  const peak=Math.max(values.global,values.agency,values.profile,values.database??0);
  return {...values,level:peak>=85?"critical":peak>=70?"warning":"normal"};
}

export function reportVaultPressure(values:VaultPressure|null){
  if(values?.level==="normal")return;
  logEvent({eventName:"vault.capacity",action:"vault_capacity",severity:values?.level??"error",
    result:values?.level??"unavailable",metadata:values?{
      agency_pct:values.agency,global_pct:values.global,database_pct:values.database,profile_pct:values.profile,
    }:null});
}
