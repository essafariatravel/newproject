import "server-only";
import { Resolver } from "node:dns/promises";

// Only a definitive NXDOMAIN or a single RFC 7505 null MX can stop a send.
// No MX (NODATA) may use an implicit host per RFC 5321 section 5. A timeout or an
// unavailable local resolver is not evidence against the recipient.
export async function domainUnavailable(domain:string,resolve:(host:string)=>Promise<{exchange:string;priority:number}[]>) {
  if(!domain.includes(".")||domain.length>253||!domain.split(".").every(part=>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)))return false;
  try{
    const records=await resolve(domain.toLowerCase()+".");
    const only=records.length===1?records[0]:null;
    return !!only&&only.priority===0&&(only.exchange==="."||only.exchange==="");
  }catch(error){
    return (error as NodeJS.ErrnoException|null)?.code==="ENOTFOUND";
  }
}

export async function checkRecipientDomain(address:string) {
  if(process.env.VERCEL_ENV!=="production"||process.env.DATABASE_SCHEMA!=="visa_os"||
     process.env.NODE_ENV==="test")return false;
  const parts=address.split("@");
  if(parts.length!==2||!parts[0]||!parts[1]||address.length>254)return false;
  try{
    const resolver=new Resolver({timeout:1200,tries:1});
    // Query only the public routing domain via the system's DNS resolver.
    // Never submit an address, fetch URLs or connect to the recipient's hosts.
    return await domainUnavailable(parts[1],host=>resolver.resolveMx(host));
  }catch{return false;}
}
