import {describe,expect,it} from "vitest";
import {caseQueryFilters,caseDateBoundary,caseTabLink} from "../src/app/portal/applications/case-workspace";
import {nextOutstanding,ownsReply} from "../src/app/portal/applications/register-logic";
import {registerCopy} from "../src/app/portal/applications/register-copy";

describe("agency register",()=>{
  const lina={id:"lina",needs:[1]},other={id:"next",needs:[2]},done={id:"done",needs:[]};
  it("keeps a second correction with its own traveller",()=>{
    expect(nextOutstanding([other,lina],"lina",1)).toBe(lina);
  });
  it("moves forward, wraps once and stops when the queue is exhausted",()=>{
    expect(nextOutstanding([done,other],"lina",0)).toBe(other);
    expect(nextOutstanding([other,done],"lina",2)).toBe(other);
    expect(nextOutstanding([done],"lina",0)).toBeUndefined();
    expect(nextOutstanding([],"lina",0)).toBeUndefined();
  });
  it.each([1,500,10001])("handles a single remaining item in %i rows",n=>{
    const rows=Array.from({length:n},(_,i)=>i===n-1?other:done);
    expect(nextOutstanding(rows,"lina",0)).toBe(other);
  });
  it("rejects stale search responses",()=>{expect(ownsReply(6,5)).toBe(false);expect(ownsReply(6,6)).toBe(true)});
  it("keeps civil dates, named sort and tab when returning",()=>{
    expect(caseQueryFilters({sort:"reverseName",from:"2028-02-29",to:"2029-02-29"})).toMatchObject({caseSort:"reverseName",dateFrom:"2028-02-29",dateTo:undefined});
    expect(caseDateBoundary("2028-02-29",true)?.toISOString()).toBe("2028-02-29T23:00:00.000Z");
    const link=new URL(caseTabLink("case","/portal/applications?sort=name&documents=requested","documents"),"https://local.invalid");
    expect(link.searchParams.get("tab")).toBe("documents");
    const back=new URL(link.searchParams.get("returnTo")!,link.origin);
    expect(back.pathname).toBe("/portal/applications");
    expect(Object.fromEntries(back.searchParams)).toEqual({sort:"name",documents:"requested"});
  });
  it("localizes every action in each language",()=>{
    for(const locale of ["fr","en","ar"] as const)expect(Object.values(registerCopy(locale)).every(x=>!!x.trim())).toBe(true);
  });
});
