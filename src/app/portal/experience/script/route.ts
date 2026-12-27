import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { artwork } from "../artwork";
import { experienceEnabled } from "../routing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The script contains presentation code and the original drawings only.
// No session, cookie or database value ever enters the cached bytes.
// Keep the explicit paths for serverless output tracing. The traveller and
// wallet panels share the same lexical context in clients.js.
async function assemble() {
  const parts = await Promise.all([
    readFile(join(process.cwd(), "src/app/portal/experience/ui/navigation.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/cases.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/calendar.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/submission.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/booking.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/clients.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/shell.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/comms.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/account.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/home.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/motion.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/flow.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/languages.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/connection.js"),"utf8"),
    readFile(join(process.cwd(), "src/app/portal/experience/ui/live.js"),"utf8"),
  ]);
  const code = (await artwork()).assets + parts.join("\n\n") + "\n";
  return { code, tag: '"' + createHash("sha256").update(code).digest("hex") + '"' };
}
let cached: ReturnType<typeof assemble> | undefined;
export async function GET(request: Request) {
  if (!experienceEnabled()) return new Response(null,{status:404});
  const {code,tag}=await (process.env.NODE_ENV==="development"?assemble():cached??=assemble());
  const headers = {
    "Content-Type":"text/javascript; charset=utf-8", "Cache-Control":"private, no-cache",
    "X-Content-Type-Options":"nosniff", "X-Robots-Tag":"noindex, nofollow", "ETag":tag,
    "Cross-Origin-Resource-Policy":"same-origin",
  };
  if(request.headers.get("if-none-match")===tag)return new Response(null,{headers,status:304});
  return new Response(code,{headers});
}
