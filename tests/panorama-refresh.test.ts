import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { expect, it, vi } from "vitest";

const code=readFileSync("src/app/portal/experience/ui/connection.js","utf8");
function workspace(fetch:typeof globalThis.fetch){
  const live={scope:"current",can:{ledger:true},finance:{deferred:true},unavailable:[]};
  const applyState=vi.fn((data:object)=>Object.assign(live,data));
  const replace=vi.fn(),syncFinance=vi.fn();
  const {refreshWorkspace,partsForNotices}=new Script(code+"\n;({refreshWorkspace,partsForNotices})").runInNewContext({
    fetch,live,FormData,setTimeout,clearTimeout,AbortController,applyState,window:{syncFinance},
    head:vi.fn(),toast:vi.fn(),document:{body:{replaceChildren:vi.fn()}},location:{replace},
  });
  return {refreshWorkspace,partsForNotices,applyState,replace,syncFinance,live};
}
it("coalesces simultaneous reads by section without requesting the catalogue",async()=>{
  const api=vi.fn<typeof fetch>(async()=>Response.json({scope:"current",people:[],cases:[],unavailable:[]}));
  const w=workspace(api);
  await Promise.all([w.refreshWorkspace("people"),w.refreshWorkspace("cases","people")]);
  expect(api).toHaveBeenCalledOnce();
  const body=api.mock.calls[0]![1]!.body as FormData;
  expect(body.get("action")).toBe("parts");
  expect(body.getAll("parts").sort()).toEqual(["cases","people"]);
  expect(w.applyState).toHaveBeenCalledOnce();
  expect(w.syncFinance).not.toHaveBeenCalled();
});
it("queues the read after a mutation behind an older in-flight read and recovers after failure",async()=>{
  let release!:(input:Response)=>void;
  const first=new Promise<Response>(res=>{release=res});
  const api=vi.fn<typeof fetch>().mockReturnValueOnce(first)
    .mockResolvedValueOnce(Response.json({scope:"current",finance:{ledger:[1]},unavailable:[]}));
  const w=workspace(api);
  const a=w.refreshWorkspace("finance");
  await vi.waitFor(()=>expect(api).toHaveBeenCalledOnce());
  const b=w.refreshWorkspace("finance");
  release(Response.json({code:"UNAVAILABLE"},{status:503}));
  await expect(a).rejects.toMatchObject({code:"UNAVAILABLE"});
  await b;
  expect(api).toHaveBeenCalledTimes(2);
  expect(w.applyState).toHaveBeenCalledOnce();
  expect(w.syncFinance).toHaveBeenCalledOnce();
  expect(w.live.finance).toEqual({ledger:[1]});
});
it("never applies a response associated with another login",async()=>{
  const w=workspace(async()=>Response.json({scope:"stale",cases:[]}));
  await expect(w.refreshWorkspace("cases")).rejects.toMatchObject({code:"SESSION_CHANGED"});
  expect(w.replace).toHaveBeenCalledOnce();
  expect(w.applyState).not.toHaveBeenCalled();
});
it("limits polling work to affected sections and keeps unopened data deferred",()=>{
  const w=workspace(vi.fn());
  expect(w.partsForNotices([{kind:"message"}])).toEqual(["cases"]);
  expect(w.partsForNotices([{kind:"person"},{kind:"person"}])).toEqual(["people"]);
  expect(w.partsForNotices([{kind:"wallet"}])).toEqual(["agency"]);
  w.live.finance.deferred=false;
  expect(w.partsForNotices([{kind:"wallet"}]).sort()).toEqual(["agency","finance"]);
});

it.each([503,403,401,429])("recovers independent sections only after a server failure, polling status %i",async status=>{
  const previous=[{id:"known",kind:"case",read:true}];
  const live={scope:"current",can:{ledger:true},notices:previous,unavailable:["notices","contact","banks"]};
  const requests:string[][]=[];
  let poll!:()=>Promise<void>;
  const session=new Script(code+"\n;observeSession").runInNewContext({
    live,notice3:previous,FormData,setTimeout,clearTimeout,AbortController,head:vi.fn(),toast:vi.fn(),
    window:{addEventListener:vi.fn(),syncFinance:vi.fn()},location:{replace:vi.fn()},
    document:{addEventListener:vi.fn(),body:{replaceChildren:vi.fn()}},popup:true,
    setInterval(fn:()=>Promise<void>,ms:number){if(ms===45000)poll=fn},
    applyState:(update:object)=>Object.assign(live,update),
    fetch:async(path:string,{body}:{body?:FormData})=>{
      if(path==="/api/session")return new Response(null,{status:503});
      requests.push([String(body!.get("action")),...body!.getAll("parts").map(String).sort()]);
      if(body!.get("action")==="notifications")return Response.json({code:"UNAVAILABLE"},{status});
      return Response.json({scope:"current",contact:{address:"Restored"},finance:{banks:[]},unavailable:[]});
    },
  });
  session();
  await poll();
  expect(requests).toEqual(status===503?[["notifications"],["parts","contact","finance"]]:[["notifications"]]);
  expect(live.notices).toBe(previous);
  if(status===503){
    expect(live.unavailable).toEqual(["notices"]);
    expect(live).toMatchObject({contact:{address:"Restored"},finance:{banks:[]}});
    await poll();
    expect(requests.at(-1)).toEqual(["notifications"]);
    expect(requests).toHaveLength(3);
  }
});
