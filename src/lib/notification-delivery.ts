import "server-only";
import { after } from "next/server";

/** Keep provider work out of a request and out of any business transaction. */
export function scheduleDelivery(deliver:()=>Promise<void>) {
  try{after(deliver)}
  catch{ /* Outside a Next request only the persisted inbox is available. */ }
}
