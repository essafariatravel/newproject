import {describe,it,expect,vi} from "vitest";
import {createMarketingGmailReader,classifyDeliveryStatus} from "@/lib/marketing-gmail-reader-v6";
import {emailFingerprint} from "@/lib/marketing-preferences";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
const profile=()=>json({emailAddress:"info@essafariavoyages.com",historyId:"100"});
describe("V6 Gmail reader",()=>{
 it("verifies identity and uses read-only requests with credentials in headers",async()=>{
  const request=vi.fn(async(_url: URL, _init: RequestInit)=>profile());
  const r=createMarketingGmailReader(async()=>"test-token",request as unknown as typeof fetch);
  expect(await r.verifyIdentity()).toBe("100");
  const [url,init]=request.mock.calls[0] as unknown as [URL,RequestInit];
  expect(url.hostname).toBe("gmail.googleapis.com");
  expect(url.href).not.toContain("test-token");
  expect(init.method).toBe("GET");
  expect(init.redirect).toBe("error");
 });
 it("rejects wrong account",async()=>{
  const r=createMarketingGmailReader(async()=>"test",async()=>json({emailAddress:"other@example.com",historyId:"100"}));
  await expect(r.readHistory("99")).rejects.toThrow("GMAIL_WRONG_ACCOUNT");
 });
 it("reads complete history pages and returns the last cursor",async()=>{
  const request=vi.fn().mockResolvedValueOnce(profile()).mockResolvedValueOnce(json({historyId:"101",history:[],nextPageToken:"p"})).mockResolvedValueOnce(json({historyId:"102",history:[]}));
  const r=createMarketingGmailReader(async()=>"test",request);
  expect(await r.readHistory("99")).toMatchObject({historyId:"102"});
  expect(request.mock.calls[2]?.[0]?.searchParams.get("pageToken")).toBe("p");
 });
 it("fails closed on expired history",async()=>{
  const request=vi.fn().mockResolvedValueOnce(profile()).mockResolvedValueOnce(json({},404));
  await expect(createMarketingGmailReader(async()=>"test",request).readHistory("99")).rejects.toThrow("GMAIL_HISTORY_GAP");
 });
 it("fails on repeated cursor",async()=>{
  const request=vi.fn().mockResolvedValueOnce(profile()).mockImplementation(async()=>json({historyId:"102",nextPageToken:"loop"}));
  await expect(createMarketingGmailReader(async()=>"test",request).readHistory("99")).rejects.toThrow("GMAIL_INVALID_CURSOR");
 });
 it("does not certify an unstructured or temporary bounce",()=>{
  expect(classifyDeliveryStatus("Final-Recipient: rfc822; blocked@example.com\nAction: failed\nStatus: 5.1.1")).toEqual({kind:"hard_bounce",hash:emailFingerprint("blocked@example.com")});
  expect(classifyDeliveryStatus("Final-Recipient: rfc822; blocked@example.com\nAction: delayed\nStatus: 4.2.2")).toEqual({kind:"review"});
  expect(classifyDeliveryStatus("Final-Recipient: rfc822; blocked@example.com\nAction: failed\nStatus: 5.7.1")).toEqual({kind:"review"});
  expect(classifyDeliveryStatus("unsubscribe please")).toEqual({kind:"review"});
 });
});
