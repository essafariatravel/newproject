import { afterEach,expect,it,vi } from "vitest";
import { monitorAgency } from "@/lib/agency-observability";
import * as events from "@/lib/observability";
afterEach(()=>vi.restoreAllMocks());
it("reports a slow response without reading or changing its body",async()=>{
  const report=vi.spyOn(events,"logEvent").mockImplementation(()=>{});
  const times=[100,2700];
  const result=await monitorAgency("workspace",async()=>Response.json({name:"Private"}),()=>times.shift()!);
  expect(await result.json()).toEqual({name:"Private"});
  expect(report).toHaveBeenCalledWith(expect.objectContaining({eventName:"agency.slow",durationMs:2600}));
  expect(JSON.stringify(report.mock.calls)).not.toContain("Private");
});
it("distinguishes business rejections and service failures without logging arbitrary labels or errors",async()=>{
  const report=vi.spyOn(events,"logEvent").mockImplementation(()=>{});
  const label="Private e-mail traveller@example.test";
  await monitorAgency("operation",async trace=>{
    trace.action(label);trace.failure("INSUFFICIENT_FUNDS");
    return Response.json({passport:label},{status:400});
  });
  expect(report.mock.calls[0]?.[0]).toMatchObject({eventName:"agency.rejected",errorCode:"INSUFFICIENT_FUNDS",action:"operation"});
  await expect(monitorAgency("groups",async()=>{throw new Error(label)})).rejects.toThrow(label);
  expect(report.mock.calls[1]?.[0]).toMatchObject({eventName:"agency.failed",severity:"error"});
  expect(JSON.stringify(report.mock.calls)).not.toMatch(/Private|passport|example\.test/);
});
it("keeps a confirmed response intact if the logger itself fails",async()=>{
  vi.spyOn(events,"logEvent").mockImplementation(()=>{throw Error("unavailable")});
  const times=[0,11000];
  const result=await monitorAgency("requests",async()=>Response.json({ok:true}),()=>times.shift()!);
  expect(result.status).toBe(200);
});
