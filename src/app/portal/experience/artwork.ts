import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The approved document is the only source of imagery, fonts, CSS and icons.
// Extract literal assets only. Its script, example PDFs and sample data never run.
export const referenceDigest = "62134f9239e78c271ff8819dddd481d9b5b7e6043bc85b9c61f29d3591dece77";
export function extractArtwork(bytes: Buffer, fields: string) {
  if (createHash("sha256").update(bytes).digest("hex") !== referenceDigest) throw Error("Unknown Panorama artwork");
  const html = bytes.toString("utf8");
  const start = html.indexOf('<link rel="icon"');
  const end = html.indexOf("</head>");
  const images = html.indexOf("const lagoon32=");
  const after = html.indexOf(", samplePdf=");
  const license = html.lastIndexOf("</script><!--");
  if (start < 0 || !(start < end && end < images && images < after && after < license)) throw Error("Invalid Panorama layout");
  return {
    style: html.slice(start, end) + `<style id="panorama-fields">${fields}</style>`,
    assets: html.slice(images, after) + ";\n",
    notices: html.slice(license + "</script>".length, html.indexOf("</body>",license)),
  };
}
async function loadArtwork() {
  const [bytes, fields] = await Promise.all([
    readFile(join(process.cwd(),"src/app/portal/panorama-03-6/ESSAFARIA-Panorama-03.6.html")),
    readFile(join(process.cwd(),"src/app/portal/panorama-03-6/fields.css"),"utf8"),
  ]);
  return extractArtwork(bytes, fields);
}
let cached: ReturnType<typeof loadArtwork> | undefined;
export function artwork() {
  return cached ??= loadArtwork();
}
