import { getSessionUser } from "@/lib/auth";
import { isAgencyRole } from "@/lib/types";
import { mfaEnforcementEnabled } from "@/lib/mfa-policy";
import { mailFragment, resumeMail } from "@/lib/visa-os-gmail/messages/links.mjs";

export const dynamic = "force-dynamic";

// A mail link never changes state or downloads a file. The actual portal
// page rechecks the session, permissions, agency and availability of the item.
const headers = {
  "Cache-Control":"private, no-store",
  "X-Robots-Tag":"noindex, nofollow, noarchive",
  "Referrer-Policy":"no-referrer",
};
export async function GET(request:Request, context:{params:Promise<{destination:string[]}>}) {
  const {destination}=await context.params;
  const key=destination.join("/");
  const url=new URL(request.url);
  const fragment=mailFragment(key);
  if(!fragment||url.search||url.pathname!=="/ouvrir/"+key)return new Response(null,{status:404,headers});
  const user=await getSessionUser({allowMfaPending:true});
  const home=!user?"/login":user.mustChangePassword?"/change-password":
    user.mfaPending&&mfaEnforcementEnabled()?"/mfa":isAgencyRole(user.role)?"/portal":"/admin";
  const location=user?resumeMail(home,fragment):home+fragment;
  return new Response(null,{status:307,headers:{...headers,Location:location}});
}
