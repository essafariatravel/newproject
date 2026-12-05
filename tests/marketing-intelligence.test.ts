import {describe,it,expect} from "vitest";
import {opportunities,campaignObservation,earliestReview,previewHtml,parseContact,type Product,type Agency,type Usage,type Contact} from "@/lib/marketing-intelligence";
import {parseMarketingHistory} from "@/lib/marketing-preferences";
const now=new Date("2026-12-05T12:00:00Z"),day=86400000,d=(n:number)=>new Date(now.getTime()-n*day);
const p=(id:string,iso:string):Product=>({id,countryId:iso,iso,country:iso,name:id});
const a:Agency={id:"a",name:"Agency",status:"consented",frequency:"daily",destinations:[],duplicate:false};
const u=(agencyId:string,productId:string,last:number):Usage=>({agencyId,productId,total:1,n30:last<=30?1:0,n90:last<=90?1:0,n180:last<=180?1:0,first:d(last),last:d(last)});
describe("marketing intelligence",()=>{
 it("promotes unused products and respects preferred destinations",()=>{
  const products=[p("china","CN"),p("vietnam","VN"),p("egypt","EG")],usage=[u("a","china",2),u("b","china",5),u("b","vietnam",5)];
  expect(opportunities(a,products,usage,usage,now).map(x=>x.product.id)).toEqual(["vietnam","egypt"]);
  expect(opportunities({...a,destinations:["EG"]},products,usage,usage,now).map(x=>x.product.id)).toEqual(["egypt"]);
 });
 it("distinguishes discovery and stale product reactivation",()=>{
  expect(opportunities(a,[p("a","CN")],[],[],now)[0]?.kind).toBe("discovery");
  const old=[u("a","a",70)];expect(opportunities(a,[p("a","CN")],old,old,now)[0]?.kind).toBe("reactivation");
 });
 it("only proposes dates for recorded frequencies",()=>{
  expect(earliestReview("none",null,now)).toBeNull();
  expect(earliestReview("daily",now,now)).toBe("2026-12-06");
  expect(earliestReview("weekly",d(10),now)).toBe("2026-12-05");
 });
 it("does not count old product usage or repeated contacts as new conversion",()=>{
  const contact=(agencyId:string,productId:string|null,sentAt:Date,messageId:string):Contact=>({agencyId,productId,sentAt,messageId,campaign:"x",source:"attested"});
  const r=campaignObservation([contact("a","p",d(10),"a"),contact("a","p",d(8),"b"),contact("b","p",d(5),"c"),contact("c",null,d(2),"d")],[u("a","p",7),u("b","p",8)],now);
  expect(r).toMatchObject({eligible:1,alreadyUsed:1,observed7:1,observed30:1,mature7:1,mature30:0,unclassified:1});
 });
 it("allows an optional validated product UUID in new imports, preserves old format",()=>{
  const row={email:"a@example.com",messageId:"abcdef123456",sentAt:"2026-12-05T10:00:00Z",campaign:"test"},id="4e3d5345-7fa2-4f61-9b9c-a53c439f2a7d";
  expect(parseMarketingHistory(JSON.stringify([row]),now)[0]?.productId).toBeUndefined();
  expect(parseMarketingHistory(JSON.stringify([{...row,productId:id}]),now)[0]?.productId).toBe(id);
  expect(()=>parseMarketingHistory(JSON.stringify([{...row,productId:"bad"}]),now)).toThrow();
 });
 it("isolates unclassified history and rejects malformed or future sends",()=>{
  const meta={messageId:"abcdef123456",sentAt:"2026-12-05T10:00:00Z",campaign:"test"};
  expect(parseContact({agencyId:"a",metadata:meta},now)?.productId).toBeNull();
  expect(parseContact({agencyId:"a",metadata:{...meta,sentAt:"2027-01-01"}},now)).toBeNull();
 });
 it("escapes HTML and uses official portal assets without scripts or real recipient tokens",()=>{
  const html=previewHtml({title:"<script>evil</script>",body:"A&B",cta:"View",notice:"Preview",locale:"ar"});
  expect(html).toContain("&lt;script&gt;");expect(html).not.toContain("<script>");expect(html).toContain('dir="rtl"');expect(html).toContain("essafaria-logo-header.webp");expect(html).toContain("Content-Security-Policy");expect(html).not.toContain("unsubscribe?token=");
 });
});
