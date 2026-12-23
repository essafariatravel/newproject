import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { portalPageUser } from "@/lib/page-auth";
import { panoramaPreview } from "./preview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const approved = "62134f9239e78c271ff8819dddd481d9b5b7e6043bc85b9c61f29d3591dece77";
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export async function GET() {
  if (!panoramaPreview()) return new Response(null, { status: 404, headers });

  // Route handlers do not inherit the portal layout. Enforce the same page gate
  // before reading the artifact, including agency membership and password policy.
  await portalPageUser();
  const [html, fields] = await Promise.all([
    readFile(join(process.cwd(), "src/app/portal/panorama-03-6/ESSAFARIA-Panorama-03.6.html")),
    readFile(join(process.cwd(), "src/app/portal/panorama-03-6/fields.css"), "utf8"),
  ]);
  if (createHash("sha256").update(html).digest("hex") !== approved) {
    return new Response(null, { status: 503, headers });
  }

  // Preserve the signed-off artifact. Only inject versioned local presentation rules.
  // Escape must dismiss an open picker before the enclosing agency drawer.
  const patch = `<style id="panorama-fields">${fields}</style><script id="panorama-picker-keys">
    if (CSS.supports("selector(select:open)")) {
      window.addEventListener("keydown", event => {
        if (event.key === "Escape" && document.querySelector("select:open")) event.stopPropagation();
      }, true);
    }
  </script>`;
  const response = html.toString("utf8").replace("</head>", () => patch + "</head>");
  return new Response(response, {
    headers: {
      ...headers,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "sandbox allow-scripts allow-downloads allow-modals; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; connect-src 'none'; form-action 'none'",
      "X-Panorama-SHA256": createHash("sha256").update(response).digest("hex"),
    },
  });
}
