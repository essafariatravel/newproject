import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { Script } from "node:vm";
import { it } from "vitest";

const read=(name:string)=>readFileSync("src/app/portal/experience/ui/"+name+".js","utf8");
const cases=read("cases");
const cut=(a:string,b:string)=>{
 const l=cases.indexOf(a), r=cases.indexOf(b,l+1);
 assert.ok(l>=0&&r>l,a);
 return cases.slice(l,r);
};
const scope={
 live:{today:"2027-01-12"},icon:()=>"<svg></svg>",isRunning:(r:{status:string})=>["sent","filed","review"].includes(r.status),
 isoDay:(at:string)=>at.slice(0,10),timeOf:(at:string)=>at.slice(11,16),when:(day:string)=>day,
};
const ui=new Script(cut("function agencyStage(","const dsPageSize")+
 cut("const dsEnd=","let dsPage=")+cut("function dsSteps(","const docName=")+
 "\n;({stage,agencyStage,dsSteps,journey,trackingNote})").runInNewContext(scope);
it("keeps unconfirmed legacy and direct applications in preparation",()=>{
 for(const code of ["IN_PROCESS","PROCESSING","AWAITING_DECISION"]){
   assert.equal(ui.agencyStage({status:"processing",code,vfs:"ABC"}),"review");
 }
 assert.equal(ui.agencyStage({status:"processing",code:"IN_PROCESS",confirmedAt:"2027-01-10T10:00:00Z"}),"filed");
 assert.equal(ui.agencyStage({status:"embassy",code:"EMBASSY_SENT"}),"filed");
 assert.equal(ui.agencyStage({status:"embassy",code:"AWAITING_DECISION"}),"review");
 assert.equal(ui.agencyStage({status:"replace",confirmedAt:"2027-01-10T10:00:00Z"}),"replace");
});
it("uses four milestones for every visa, including China and group members",()=>{
 for(const country of ["Qatar","Chine","Ghana"]){
   for(const [status,index] of Object.entries({sent:1,review:2,replace:2,filed:3,approved:4,ready:4,refused:4})){
     const item={status,country,groupId:"group"};
     assert.equal(ui.dsSteps(item).length,4);
     const html=ui.journey(item);
     assert.equal((html.match(/aria-current="step"/g)||[]).length,1);
     assert.equal((html.match(/class="isDone"/g)||[]).length,index-1);
   }
 }
 assert.equal(ui.journey({status:"draft"}),"");
 assert.equal(ui.dsSteps({status:"cancelled"}).length,2);
});
it("shows the status change time, not the last message, and suppresses stale warnings",()=>{
 const record={status:"filed",statusAt:"2027-01-10T14:20:00Z",activity:"2027-01-12T09:03:00Z",overdue:true};
 const markup=ui.trackingNote(record);
 assert.match(markup,/2027-01-10 · 14:20/);
 assert.match(markup,/Délai indicatif dépassé/);
 assert.doesNotMatch(markup,/09:03/);
 for(const status of ["draft","refused","approved","ready","replace","cancelled"]){
  assert.doesNotMatch(ui.trackingNote({...record,status}),/dépassé/);
 }
 assert.doesNotMatch(ui.trackingNote({...record,cancelPending:true}),/dépassé/);
});
it("provides all three languages for the four-step labels and alerts",()=>{
 const dictionary=read("languages")+"\n"+cases;
 for(const key of ["Statut mis à jour","Délai dépassé","Délai indicatif dépassé","Date d’envoi","Préparation","Dépôt",...["sent","review","filed","ready","refused","replace"].flatMap(k=>[ui.stage[k].short,ui.stage[k].title,ui.stage[k].next])]){
   const translations=dictionary.split("\n").find(x=>x.startsWith(key+"|"))?.split("|");
   assert.ok(translations?.[1]&&translations[2],key);
 }
});
