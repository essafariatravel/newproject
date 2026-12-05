import {describe,it,expect} from "vitest";
import {parsePlan,audienceFor,chooseVariant} from "@/lib/marketing-studio";
import type {Agency,Product,Usage} from "@/lib/marketing-intelligence";
const now=new Date("2026-12-05T12:00:00Z"),p:Product={id:"4e3d5345-7fa2-4f61-9b9c-a53c439f2a7d",countryId:"CN",iso:"CN",name:"Visa",country:"Chine"};
const a:Agency={id:"a",name:"A",status:"consented",frequency:"daily",destinations:[],duplicate:false};
const plan={name:"Test",productId:p.id,segment:"all",subjectA:"First",subjectB:"Second",preheader:"Pre",title:"Title",body:"Body",reviewDate:"2026-12-05",mode:"queued"};
describe("marketing studio",()=>{
 it("validates campaign data and prevents invalid dates, header injection and identical variants",()=>{
  expect(parsePlan(plan,now).mode).toBe("queued");
  for(const input of [{...plan,reviewDate:"2026-02-30"},{...plan,subjectA:"First\nBcc: a@example.com"},{...plan,subjectB:plan.subjectA},{...plan,productId:"x"}])expect(()=>parsePlan(input,now)).toThrow();
 });
 it("separates audience from permission and respects preference and timing",()=>{
  const dates=new Map([["a","2026-12-05"],["b","2026-12-06"]]);
  expect(audienceFor([a],[],p,"discovery",now,dates)[0]?.reason).toBe("review");
  expect(audienceFor([{...a,status:"suppressed"}],[],p,"all",now,dates)[0]?.reason).toBe("permission");
  expect(audienceFor([{...a,destinations:["VN"]}],[],p,"all",now,dates)[0]?.reason).toBe("destination");
  expect(audienceFor([{...a,id:"b"}],[],p,"all",now,dates)[0]?.reason).toBe("frequency");
  expect(audienceFor([{...a,duplicate:true}],[],p,"all",now,dates)[0]?.reason).toBe("duplicate");
 });
 it("distinguishes loyalty, cross-sell and reactivation",()=>{
  const u:Usage={agencyId:"a",productId:p.id,total:2,n30:2,n90:2,n180:2,first:now,last:now};
  const d=new Map([["a","2026-12-05"]]);expect(audienceFor([a],[u],p,"loyalty",now,d)).toHaveLength(1);
  expect(audienceFor([a],[{...u,productId:"other"}],p,"crossSell",now,d)).toHaveLength(1);
  expect(audienceFor([a],[{...u,last:new Date("2026-09-01")}],p,"reactivation",now,d)).toHaveLength(1);
 });
 it("assigns exactly one stable subject variant; no extra send for testing",()=>{
  expect(chooseVariant("c","a",true)).toBe(chooseVariant("c","a",true));expect(chooseVariant("c","a",false)).toBe("A");
 });
});
