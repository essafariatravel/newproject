import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { verifiedRecoveryDocument } from "../scripts/lib/dr-document";

const bytes = Buffer.from("%PDF-1.4\n% synthetic proof\n%%EOF\n");
const expected = { size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), mime: "application/pdf" };
const response = (data = bytes, headers:Record<string,string> = {}, status = 200) =>
  new Response(data, { status, headers: { "Content-Type": "application/pdf", ...headers } });

it("checks the actual bytes of a restored file with or without a transport length", async()=>{
  expect(await verifiedRecoveryDocument(response(),expected)).toBe(true);
  expect(await verifiedRecoveryDocument(response(bytes,{"Content-Length":String(bytes.length)}),expected)).toBe(true);
  const split = new ReadableStream<Uint8Array>({start(c){c.enqueue(bytes.subarray(0,4));c.enqueue(bytes.subarray(4));c.close();}});
  expect(await verifiedRecoveryDocument(new Response(split,{headers:{"Content-Type":"application/pdf"}}),expected)).toBe(true);
});

it("fails a missing, truncated, oversized or same-size wrong file and incorrect metadata", async()=>{
  for(const r of [
    response(bytes,{},403),response(bytes,{"Content-Type":"text/html"}),response(bytes,{"Content-Length":"3"}),
    response(bytes.subarray(0,-1)),response(Buffer.concat([bytes,bytes])),response(Buffer.alloc(bytes.length)),
    new Response(null,{status:200}),
  ]) expect(await verifiedRecoveryDocument(r,expected)).toBe(false);
  expect(await verifiedRecoveryDocument(response(),{...expected,sha256:null})).toBe(false);
});
