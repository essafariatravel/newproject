import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { it } from "vitest";
import { agencyOrder } from "../src/app/portal/experience/workspace";

// Exercise the same classic script used by the portal, with no network or account.
const source=readFileSync("src/app/portal/experience/ui/cases.js","utf8");
const desk=new Script(source+`
  caseOrder=requestedOrder;
  const allMatches=filterList({...filters,scope:"all"});
  const results=ordered();
  ({refs:results.map(r=>r.ref),counts:dsScopeCounts(allMatches),size:dsPageSize,
    pages:dsPages(results.length,0,"dsPage")})
`);

function item(n:number,status:string,activity:string,name="Voyageur "+n,country="Chine"){
  return {id:String(n),ref:"EVT-"+n,status,activity,submitted:activity,created:activity,
    name,country,passport:"1234",day:activity.slice(0,10),time:activity.slice(11,16),cancelPending:false};
}
type RecordItem=ReturnType<typeof item>;
function list(rows:RecordItem[],options:Record<string,string>={},requestedOrder="recent"){
  return desk.runInNewContext({
    rows,requestedOrder,filters:{scope:"all",status:"all",search:"",...options},
    window:{},document:{addEventListener:()=>{}},live:{today:"2027-01-12"},
    isRunning:(r:RecordItem)=>["sent","review","filed"].includes(r.status),
    icon:()=>"",action:()=>"",hasUnread3:()=>false,matchedPassport:()=>false,
    translate3:(x:string)=>x,refTerm34:(x:string)=>x,norm:(x:string)=>x.toLowerCase().trim(),
  }) as {refs:string[];counts:{all:number;active:number;todo:number};size:number;pages:string};
}

it("shows new submissions ahead of 100 downloadable visas, even within the same minute",()=>{
  const archive=Array.from({length:100},(_,i)=>item(i,"ready","2026-11-15T13:00:00Z"));
  const older=item(102,"review","2027-01-12T11:00:03Z");
  const newer=item(101,"sent","2027-01-12T11:00:47Z");
  const data=[...archive,older,newer];
  const view=list(data);
  assert.equal(view.size,15);
  assert.match(view.pages,/Page 1 sur 7/);
  assert.deepEqual(Array.from(view.refs.slice(0,2)),[newer.ref,older.ref]);
  assert.equal(new Set(view.refs).size,data.length);
  assert.equal(list(archive.slice(0,15)).pages,"");
  assert.match(list(archive.slice(0,16)).pages,/Page 1 sur 2/);
});

it("orders by latest activity, regardless of the decision or original submission date",()=>{
  const sent=item(1,"sent","2027-01-12T09:00:00Z");
  const last={...item(2,"ready","2026-11-01T12:15:00Z"),activity:"2027-01-12T10:00:00Z"};
  assert.equal(list([sent,last]).refs[0],last.ref);
});

it("pins only pending document requests in priority mode and retains an alphabetical sort",()=>{
  const ready=item(1,"ready","2026-11-15T00:00:00Z","Amel");
  const latest=item(2,"sent","2027-01-12T09:00:00Z","Zineb");
  const fix=item(3,"replace","2026-11-10T00:00:00Z","Lina");
  const data=[ready,latest,fix];
  assert.deepEqual(Array.from(list(data,{},"priority").refs),[fix.ref,latest.ref,ready.ref]);
  assert.deepEqual(Array.from(list(data,{},"name").refs),[ready.ref,fix.ref,latest.ref]);
});

it("counts distinct active and actionable cases within the search, destination and date range",()=>{
  const now="2027-01-12T09:00:00Z";
  const data=["sent","review","filed","replace","draft","ready","approved","refused","cancelled"]
    .map((status,i)=>item(i,status,now));
  data.push({...item(10,"replace",now),cancelPending:true},{...item(11,"sent",now),cancelPending:true},
    item(12,"sent",now,"Voyageur 12","Ghana"),item(13,"replace","2026-11-01T00:00:00Z"),item(14,"review",now,"Autre"));
  const filter={country:"Chine",search:"voyageur",from:"2027-01-01",to:"2027-01-12"};
  const all=list(data,filter);
  assert.deepEqual({...all.counts},{all:11,active:3,todo:1});
  assert.equal(all.refs.length,all.counts.all);
  assert.deepEqual(Array.from(list(data,{...filter,scope:"active"}).refs).sort(),["EVT-0","EVT-1","EVT-2"]);
  assert.deepEqual(Array.from(list(data,{...filter,scope:"todo"}).refs),["EVT-3"]);
  assert.deepEqual(Array.from(list(data,{...filter,status:"ready"}).refs),["EVT-5"]);
  assert.deepEqual({...list(data,{search:"introuvable"}).counts},{all:0,active:0,todo:0});
});

it("migrates legacy priority to recent while respecting a member's explicit preferences",()=>{
  assert.equal(agencyOrder("me"),"recent");
  assert.equal(agencyOrder("me",undefined,"me.priority"),"recent");
  assert.equal(agencyOrder("me",undefined,"me.name"),"name");
  assert.equal(agencyOrder("me","other.priority","other.name"),"recent");
  assert.equal(agencyOrder("me","me.unknown"),"recent");
  for(const sort of ["recent","priority","name"]){
    assert.equal(agencyOrder("me","me."+sort,"me.name"),sort);
  }
});
