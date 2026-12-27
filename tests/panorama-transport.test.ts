import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";
import { postVersionedForm } from "@/lib/versioned-form-client";

const source=["connection","submission"].map(f=>
  readFileSync("src/app/portal/experience/ui/"+f+".js","utf8")).join("\n");
type Order={path:string;request:Record<string,unknown>;sent?:boolean};
type Client={
  confirmTransfer:(order:{sent?:boolean;request:Record<string,unknown>})=>Promise<string>;
  operation:(action:string,fields?:Record<string,string>)=>Promise<unknown>;
  confirmApplication:(order:Order)=>Promise<unknown>;
  verifiedAttachment:(url:string,file:{mime:string})=>Promise<Blob>;
};
function browser(fetch:typeof globalThis.fetch):Client{
  return new Script(source+"\n;({operation,confirmApplication,verifiedAttachment,confirmTransfer})").runInNewContext({
    fetch,FormData,AbortController,AbortSignal,URL,crypto,Response,Blob,File,
    setTimeout,clearTimeout,live:{scope:"example"},navigator:{onLine:true}
  });
}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});

it("bounds a stalled operation and releases the timer without replaying the write",async()=>{
  vi.useFakeTimers();
  const api=vi.fn<typeof fetch>((_,init)=>new Promise((_,reject)=>{
    init?.signal?.addEventListener("abort",()=>reject(new Error("aborted")),{once:true});
  }));
  const observed=browser(api).operation("cancel",{reason:"A test cancellation"}).catch(e=>e);
  await vi.advanceTimersByTimeAsync(61000);
  expect(api.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  expect(await observed).toMatchObject({code:"TIMEOUT"});
  expect(api).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it("also bounds stalled document bodies after headers have arrived",async()=>{
  vi.useFakeTimers();
  let signal:AbortSignal|null|undefined;
  const api:typeof fetch=async(_,init)=>{
    signal=init?.signal;
    return new Response(new ReadableStream({start(c){signal?.addEventListener("abort",()=>c.error(new Error("aborted")))}}));
  };
  const result=browser(api).verifiedAttachment("/api/documents/test",{mime:"image/jpeg"}).catch(e=>e);
  await vi.advanceTimersByTimeAsync(61000);
  expect(signal?.aborted).toBe(true);
  expect(await result).toMatchObject({code:"TIMEOUT"});
});

it("asks again about a similar dossier after a failed preflight, unless explicitly confirmed",async()=>{
  const booking=readFileSync("src/app/portal/experience/ui/booking.js","utf8");
  const start=booking.indexOf("async function click(b)");
  const end=booking.indexOf("function changes(el)",start);
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const submit=vi.fn((confirmed=false)=>confirmed);
  const click=new Script(booking.slice(start,end)+"\nclick").runInNewContext({
    freezed:false,undo34:false,checkout:null,person:()=>({}),closeDrawer:()=>{},submit,
  }) as (button:{dataset:{vs:string}})=>Promise<void>;
  for(const vs of ["send","retry","confirmed"])await click({dataset:{vs}});
  expect(submit.mock.results.map(result=>result.value)).toEqual([false,false,true]);
});

it("keeps a deadline on public authentication forms without replay",async()=>{
  const api=vi.fn<typeof fetch>(async()=>Response.json({ok:true}));
  vi.stubGlobal("fetch",api);
  await postVersionedForm("/login",new FormData());
  expect(api).toHaveBeenCalledTimes(1);
  expect(api.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
});

const single="/api/agency/requests",groups="/api/agency/groups";
const first="3235ca75-9e31-43ab-b4d0-1f7b315af3d3",second="29a65e2a-9735-4aa1-aa54-65c6341a92af";
const a={applicationId:first,reference:"A"},b={applicationId:second,reference:"B"};
const group=()=>({path:groups,request:{id:crypto.randomUUID(),members:[{},{}]}});
it.each([[a],[a,a],[a,{...b,reference:"A"}],[a,{...b,applicationId:"oops"}],[a,{...b,reference:" "}],[a,b,b]])(
  "rejects incomplete or duplicate group receipts at both boundaries",async(...rows)=>{
    const client=browser(async()=>Response.json({applications:rows}));
    for(const sent of [false,true]) await expect(client.confirmApplication({...group(),sent})).rejects.toMatchObject({code:"INVALID_RECEIPT"});
});
it("accepts a complete group receipt",async()=>{
  expect(await browser(async()=>Response.json({applications:[a,b]})).confirmApplication(group())).toEqual([a,b]);
});
it("checks a single lost receipt using only its opaque attempt, without posting the booking again",async()=>{
  const attempt=crypto.randomUUID(),request={attempt,notes:"do not resend me"};
  const api=vi.fn<typeof fetch>(async()=>Response.json({applicationId:first}));
  expect(await browser(api).confirmApplication({path:single,request,sent:true})).toEqual([{applicationId:first}]);
  expect(api).toHaveBeenCalledTimes(1);
  expect(Object.fromEntries(api.mock.calls[0]?.[1]?.body as FormData)).toEqual({action:"requestReceipt",attempt});
});
it.each([single,groups])("requires an explicit second click if there is no receipt for %s",async path=>{
  const api=vi.fn<typeof fetch>(async()=>Response.json({applicationId:null,applications:null}));
  const order={...group(),path,sent:true};
  await expect(browser(api).confirmApplication(order)).rejects.toMatchObject({code:"NO_RECEIPT"});
  expect(api).toHaveBeenCalledTimes(1);
  expect(order.sent).toBe(false);
});
it("does not interpret an invalid receipt lookup as permission to send again",async()=>{
  const api=vi.fn<typeof fetch>(async()=>Response.json({}));
  const order={...group(),sent:true};
  await expect(browser(api).confirmApplication(order)).rejects.toMatchObject({code:"INVALID_RECEIPT"});
  expect(order.sent).toBe(true);
  expect(api).toHaveBeenCalledTimes(1);
});

it("checks a delayed top-up without resending the money amount or the file",async()=>{
  const order={request:{attempt:first,amount:2500,note:"test"},sent:true};
  const api=vi.fn<typeof fetch>(async()=>Response.json({reference:"TR-2026-1234"}));
  expect(await browser(api).confirmTransfer(order)).toBe("TR-2026-1234");
  expect(api).toHaveBeenCalledTimes(1);
  expect(Object.fromEntries(api.mock.calls[0]?.[1]?.body as FormData)).toEqual({action:"topupReceipt",attempt:first});
});
it("never turns a missing recharge receipt into an automatic write",async()=>{
  const order={request:{attempt:first},sent:true};
  const api=vi.fn<typeof fetch>(async()=>Response.json({reference:null}));
  await expect(browser(api).confirmTransfer(order)).rejects.toMatchObject({code:"NO_TRANSFER"});
  expect(api).toHaveBeenCalledTimes(1);
  expect(order.sent).toBe(false);
});


it("reconciles each draft by document ID, never by display label, without crossing travellers",()=>{
  const rebase=new Script(source+"\n;rebaseDraft").runInNewContext();
  const previous={id:first,countryId:"MA",requirements:[{id:"p",label:"X"},{id:"s",label:"Y"}]};
  const next={...previous,requirements:[{id:"s",label:"New",shared:false},{id:"n",label:"X"},{id:"p",label:"X"}]};
  const one=new File(["one"],"one.pdf"),two=new File(["two"],"two.pdf");
  const people=[{name:"A",note:"1",files:{0:[one],1:[two]}},{name:"B",note:"2",files:{1:[{shared:true}]}}];
  const result=rebase(previous,next,people);
  expect(result[0].files[2][0]).toBe(one);
  expect(result[0].files[0][0]).toBe(two);
  expect(result[0].files[1]).toBeUndefined();
  expect(result[1]).toMatchObject({name:"B",note:"2",files:{}});
  expect(result[1].files[0]).toBeUndefined();
  expect(people[0]!.files[0]?.[0]).toBe(one);
});
it("keeps a draft intact if the selected programme disappears or the new list is malformed",()=>{
  const rebase=new Script(source+"\n;rebaseDraft").runInNewContext();
  const old={id:first,countryId:"MA",requirements:[{id:"p"}]};
  const member={name:"A",files:{0:["passport"]}};
  for(const target of [null,{...old,id:"other"},{...old,countryId:"other"},{...old,requirements:[{id:"x"},{id:"x"}]}])
    expect(()=>rebase(old,target,[member])).toThrow();
  expect(member.files[0]).toEqual(["passport"]);
});

it("stops stale tabs on a session replacement before attempting another operation",async()=>{
  const replace=vi.fn(),clear=vi.fn();
  const client=new Script(source+"\n;({operation})").runInNewContext({
    FormData,AbortController,setTimeout,clearTimeout,live:{scope:"old"},
    document:{body:{replaceChildren:clear}},location:{replace},
    fetch:async()=>Response.json({code:"SESSION_CHANGED"},{status:409}),
  });
  await expect(client.operation("activity")).rejects.toMatchObject({code:"SESSION_CHANGED"});
  expect(clear).toHaveBeenCalledOnce();
  expect(replace).toHaveBeenCalledWith("/login?reason=session-expired");
});
