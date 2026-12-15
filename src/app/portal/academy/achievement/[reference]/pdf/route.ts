import { getCertificate } from "../record";
import { renderCertificate } from "@/lib/academy-certificate-pdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = {
  "Cache-Control":"private, no-store, max-age=0",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer",
  "X-Robots-Tag":"noindex, nofollow, noarchive",
};

export async function GET(request:Request,{ params }:{params:Promise<{reference:string}>}) {
  const { reference } = await params;
  // Re-authorize on each download. Neither the visible page nor the URL supplies learner data.
  const data = await getCertificate(reference);
  if (!data) return new Response(null,{status:404,headers});
  const bytes = await renderCertificate(data);
  const disposition = new URL(request.url).searchParams.get("view")==="inline" ? "inline" : "attachment";
  const id = data.sample ? "SPECIMEN" : data.reference.slice(0,8);
  return new Response(new Uint8Array(bytes),{headers:{
    ...headers,
    "Content-Type":"application/pdf",
    "Content-Disposition":disposition+'; filename="ESSAFARIA-Academy-'+id+'-'+data.locale+'.pdf"',
  }});
}
