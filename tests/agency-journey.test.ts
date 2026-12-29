import { test } from "vitest";
import { strict as assert } from "node:assert";
import { currentJourneyChoice, journeyCommand, JOURNEY_STAGES } from "../src/lib/agency-journey";

const id = "6a0a0000-0000-4000-8000-000000000003";
const revision = "1c161234-8123-4987-abcd-12345678a900";
const countryId = "41f0c000-f070-4016-966a-54052e944070";
const valid = {action:"signal", revision, stage:"price", countryId, visaTypeId:id};
function parse(fields: Record<string,string>) {
  const form = new FormData();
  for (const [k,v] of Object.entries(fields)) form.set(k,v);
  return journeyCommand(form);
}

for (const stage of JOURNEY_STAGES) {
  test("journey whitelist " + stage, () => {
    const fields: Record<string, string> = stage==="destination" ? {countryId} : {countryId, visaTypeId:id};
    assert.deepEqual(parse({action:"signal",revision,stage,...fields}),{action:"signal",revision,signal:{stage,...fields}});
    if (stage!=="destination") assert.equal(parse({action:"signal",revision,stage,countryId}),null);
  });
}
const negativeCases: Array<Record<string, string>> = [
  {action:"status",extra:"1"}, {action:"choice", enabled:"yes",revision},
  {action:"choice",enabled:"on",revision:"invalid"}, {...valid,action:"send"},
  {...valid,stage:"submitted"}, {...valid,stage:"destination"}, {...valid,stage:""},
  {...valid,revision:"none"}, {...valid,actorId:id}, {...valid,agencyId:id},
  {...valid,name:"any"}, {...valid,fee:"2000"}, {...valid,url:"x"},
  {...valid,countryId:"country"}, {...valid,visaTypeId:"visa"},
];
for (const entry of negativeCases) {
  test("rejects untrusted fields " + Object.keys(entry).join("/") + " " + Object.values(entry).join("/"), () => {
    assert.equal(parse(entry), null);
  });
}
test("does not accept duplicate choice parameters", () => {
  const form=new FormData();
  form.set("action","choice"); form.set("revision","none"); form.set("enabled","on"); form.append("enabled","off");
  assert.equal(journeyCommand(form),null);
});
test("status does not opt in and both choices need an explicit version", () => {
  assert.deepEqual(parse({action:"status"}),{action:"status"});
  assert.deepEqual(parse({action:"choice",revision:"none",enabled:"on"}),{action:"choice",revision:"none",enabled:true});
  assert.deepEqual(parse({action:"choice",revision,enabled:"off"}),{action:"choice",revision,enabled:false});
});
test("only the current administrator's explicit choice enables signals", () => {
  const row = {id:revision,actor_id:id,metadata:{version:"v1",enabled:true}};
  assert.deepEqual(currentJourneyChoice(row,id),{revision,enabled:true});
  assert.deepEqual(currentJourneyChoice(undefined,id),{revision:"none",enabled:false});
  assert.equal(currentJourneyChoice(row,revision).enabled,false);
  for(const metadata of [null,{},true,{version:"v1",enabled:false},{version:"v1",enabled:"true"},{version:"v0",enabled:true}]){
    assert.equal(currentJourneyChoice({...row,metadata},id).enabled,false);
  }
});
