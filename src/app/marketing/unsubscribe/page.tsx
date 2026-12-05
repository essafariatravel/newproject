import type {Metadata} from "next";
import {redirect} from "next/navigation";
import {getUiLocale} from "@/lib/ui-i18n";
import {marketingCopy} from "@/lib/marketing-preferences-copy";
import {validToken} from "@/lib/marketing-preferences";
import {unsubscribeMarketing} from "@/lib/marketing-preferences-data";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"ESSAFARIA — Marketing preferences",robots:{index:false,follow:false},referrer:"no-referrer"};
async function confirmUnsubscribe(form:FormData){
 "use server";
 let ok=false;try{ok=await unsubscribeMarketing(form.get("token"))}catch{/* No internal error exposed. */}
 redirect("/marketing/unsubscribe?status="+(ok?"success":"error"));
}
export default async function UnsubscribePage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const p=await searchParams,c=marketingCopy[await getUiLocale()],token=typeof p.token==="string"?p.token:"";
 return <main className="mx-auto max-w-xl px-6 py-16"><p className="mb-5 text-sm font-semibold text-navy-900">ESSAFARIA VISA OS</p><h1 className="text-3xl font-semibold tracking-tight">{c.unsubscribe}</h1>
 {p.status==="success"?<p role="status" className="mt-5">{c.unsubscribeDone}</p>:p.status==="error"||!validToken(token)?<p role="alert" className="mt-5">{c.unsubscribeInvalid}</p>:<><p className="mt-5 text-sm leading-relaxed">{c.unsubscribeText}</p><form action={confirmUnsubscribe} className="mt-6"><input type="hidden" name="token" value={token}/><button className="btn-primary" type="submit">{c.unsubscribeButton}</button></form></>}</main>;
}
