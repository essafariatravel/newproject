import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { expect, it, vi } from "vitest";

const ui=readFileSync("src/app/portal/experience/ui/booking.js","utf8");
function part(from:string,to:string){
  const begin=ui.indexOf(from),end=ui.indexOf(to,begin+from.length);
  if(begin<0||end<=begin)throw Error("Missing booking function");
  return ui.slice(begin,end);
}
const api=part("const identity=p=>","const shell=document.createElement");
const sample={id:"11111111-1111-4111-8111-111111111111",name:"Test A",nationality:"Algérie",passport:"",expiry:"2036-08-10"};

it("checks saved travellers in one call before uploads and maps a conflict to the correct member",async()=>{
  const second={...sample,id:"22222222-2222-4222-8222-222222222222",name:"Test B"};
  const jsonPost=vi.fn(async()=>({changed:[second.id]}));
  const check=new Script(api+part("async function changedMember()","function reviewProfile(")+"\nchangedMember")
    .runInNewContext({jsonPost,nationalityCode:()=>"DZ",members:[sample,{...sample,id:""},second]});
  expect(await check()).toBe(2);
  expect(jsonPost).toHaveBeenCalledExactlyOnceWith("/api/agency/travellers",{action:"checkProfiles",
    profiles:[sample,second].map(p=>({...p,nationality:"DZ"}))});
  const submit=part("async function submit(ok=false)","async function savedLists");
  expect(submit.indexOf("return reviewProfile(changed)")).toBeGreaterThan(0);
  expect(submit.indexOf("return reviewProfile(changed)")).toBeLessThan(submit.indexOf("await prepareApplication"));
});

it("writes only the confirmed passport data and preserves the draft and files on the same profile",async()=>{
  const person={...sample,expiry:"",files:{0:[{name:"passport.pdf"}]}};
  const source={...person,version:1,nationality:"DZ"};
  const fields={...sample,note:"private draft",files:person.files,source};
  const jsonPost=vi.fn(async()=>({id:person.id,version:2}));
  const usePerson=vi.fn(), active={};
  const confirm=new Script(api+part("async function confirmPassport(","async function refreshPerson(")+"\nconfirmPassport")
    .runInNewContext({jsonPost,nationalityCode:()=>"DZ",person:()=>person,active,api:active,
      completion:{person,fields,source},usePerson,toast:vi.fn(),freezed:false});
  await confirm({isConnected:true,setAttribute:vi.fn(),removeAttribute:vi.fn()});
  expect(jsonPost).toHaveBeenCalledExactlyOnceWith("/api/agency/travellers",{
    action:"completePassport",...sample,nationality:"DZ",version:1,confirmed:true
  });
  expect(usePerson).toHaveBeenCalledExactlyOnceWith(fields);
  expect(fields.files).toBe(person.files);
  expect(fields.note).toBe("private draft");
  expect(fields.source).toMatchObject({version:2,id:person.id,expiry:sample.expiry});
});

it("does not offer a blind retry for a changed profile and keeps the receipt path for uncertain requests",()=>{
  const submit=part("async function submit(ok=false)","async function savedLists");
  expect(submit).toContain("!checkout&&currentScreen()&&e?.code==='TRAVELLER_CHANGED'");
  expect(submit).toContain("if(!confirmed)confirmed=await confirmApplication(checkout)");
});
