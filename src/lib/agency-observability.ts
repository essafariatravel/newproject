import { logEvent } from "@/lib/observability";

type Surface="workspace"|"operation"|"requests"|"groups"|"travellers"|"vault";
type Trace={action:(name:string)=>void;failure:(code:string)=>void};
const actions=new Set(["activity","send","parts","history","notifications","topup","topupReceipt",
  "requestReceipt","replace","cancel","passportSearch","person","personSummary","caseIdentity","catalogue",
  "contact","logo","security","channels","revoke","seen","preferences","language","logout"]);
const errors=new Set(["INSUFFICIENT_FUNDS","ATTEMPT_CHANGED","IDEMPOTENCY_CONFLICT","TOPUP_PENDING",
  "TOPUP_STATUS_UNVERIFIED","VAULT_CAPACITY","STORAGE_READ_FAILED","STORAGE_WRITE_FAILED","UNAUTHENTICATED",
  "FORBIDDEN","SESSION_CHANGED","STALE","TRAVELLER_CHANGED","VALIDATION","FILE_TOO_LARGE","RATE_LIMITED",
  "VISA_TYPE_INVALID","CATALOGUE_CHANGED","SERVICE_UNAVAILABLE","INTERNAL","AUDIT_FAILED"]);

// Durations and bounded categories only. Never clone a response, inspect a
// request body, record a URL, or include an exception from a provider.
export async function monitorAgency<T extends Response>(surface:Surface,run:(trace:Trace)=>Promise<T>,now=()=>performance.now()):Promise<T>{
  const start=now();
  let status=500,action:string=surface,errorCode:string|undefined;
  try{
    const response=await run({
      action:name=>{if(actions.has(name))action=name},
      failure:code=>{if(errors.has(code))errorCode=code},
    });
    status=response.status;
    return response;
  }finally{
    const durationMs=Math.max(0,Math.round(now()-start));
    const slow=durationMs>=(surface==="groups"||surface==="requests"||surface==="vault"?6000:2000);
    if(status>=400||slow){
      const failed=status>=500,rejected=status>=400&&!failed;
      try{
        logEvent({eventName:failed?"agency.failed":rejected?"agency.rejected":"agency.slow",
          action,route:surface,durationMs,errorCode,severity:failed?"error":"warning",
          classification:failed?"BUSINESS_FAILURE":rejected?"SAFE_PREVENTION":undefined,
          result:failed?"failed":rejected?"rejected":"slow",metadata:{http_status:status,slow}});
      }catch{ /* Never change an operation's outcome when telemetry fails. */ }
    }
  }
}
