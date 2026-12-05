import Link from "next/link";
import {cookies} from "next/headers";
import type {AuthUser} from "@/lib/types";
import {marketingOnboardingFor} from "@/lib/marketing-preferences-data";
import {ONBOARDING_COOKIE,onboardingScope} from "@/lib/marketing-onboarding";
import {onboardingCopy} from "@/lib/marketing-onboarding-copy";
import {marketingCopy} from "@/lib/marketing-preferences-copy";
import {declineMarketingOnboarding,snoozeMarketingOnboarding} from "@/app/actions/marketing-preferences";

/** An optional, non-blocking server-rendered invitation. A read failure must
 * never disrupt the agency dashboard or turn an unknown status into consent. */
export async function MarketingOnboardingBanner({user,locale}:{user:AuthUser&{agencyId:string};locale:"fr"|"en"|"ar"}){
 if(user.role!=="AGENCY_ADMIN")return null;
 const state=await (async()=>{
  if((await cookies()).get(ONBOARDING_COOKIE)?.value===onboardingScope(user.id,user.agencyId))return null;
  return marketingOnboardingFor(user);
 })().catch(()=>null);
 if(!state)return null;
 const c=onboardingCopy[locale],m=marketingCopy[locale];
 return <section className="my-4 border-y border-line py-4" aria-labelledby="marketing-onboarding-heading">
  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
   <div className="min-w-0">
    <p className="mb-1 text-xs font-medium text-slate-600">{m.title}</p>
    <h2 id="marketing-onboarding-heading" className="text-lg font-semibold text-navy-900">{c.title}</h2>
    <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">{c.body}</p>
    {state.pending&&<p className="mt-2 text-sm">{c.pending} <strong>{m[state.pending]}</strong></p>}
    <p className="mt-2 text-xs text-slate-500">{c.optional}</p>
   </div>
   <div className="flex shrink-0 flex-wrap items-center gap-3">
    <Link className="btn-primary" href="/portal/profile/marketing?from=onboarding">{c.choose}</Link>
    <form action={snoozeMarketingOnboarding}><button className="text-sm underline underline-offset-4" type="submit">{c.later}</button></form>
    <form action={declineMarketingOnboarding}><button className="text-sm underline underline-offset-4" type="submit">{c.decline}</button></form>
   </div>
  </div>
 </section>;
}
