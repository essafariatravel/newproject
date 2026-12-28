// A browser no longer needs an OAuth token. This diagnostic is offline.
// The existing private server pilot is the only path to the fixed probe.
import {internalSample} from "@/lib/visa-os-gmail/gmail.mjs";
import {readMail} from "@/lib/visa-os-gmail/preview/read-mail.mjs";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export function GET(request:Request){
  const env=process.env,host=env.VERCEL_URL;
  const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow",
    "Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"};
  if(env.VERCEL_ENV!=="preview"||env.VERCEL_GIT_COMMIT_REF!=="codex/isolated-clean-preview-gmail-20261227"||
     env.DATABASE_SCHEMA!=="visa_os_preview"||!host||!/^newproject-[a-z0-9]+-essafaria-travel-s-projects\.vercel\.app$/.test(host)||
     request.headers.get("host")!==host||new URL(request.url).search||
     ["ACCESS","UPDATES","REGISTRATIONS","STAFF"].some(k=>env["VISA_OS_GMAIL_"+k]==="1"))
    return new Response(null,{status:404,headers});
  const sample=readMail(internalSample().raw);
  const valid=sample.headers.includes("To: info@essafariavoyages.com\r\n")&&
    sample.headers.includes("From: ESSAFARIA VISA OS <partenaires@essafariavoyages.com>\r\n")&&
    sample.headers.includes("Reply-To: visa@essafariavoyages.com\r\n")&&!sample.html&&!sample.images.length&&!/https?:/i.test(sample.text);
  return Response.json({mode:"offline",valid},{status:valid?200:503,headers});
}
