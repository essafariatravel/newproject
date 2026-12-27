import { expect,it } from "vitest";
import { assertLocalMfaDrill } from "../scripts/lib/dr-local-mfa";

const local = {
  url: "http://127.0.0.1:3317/", ref:"LOCAL-SYNTHETIC-APP-E2E-0001", mode:"LOCAL",
  database:"postgresql://postgres@127.0.0.1:5441/essafaria_dr_target",schema:"visa_os",
  environment:"RESTORE_TEST",account:"dr-staff@example.invalid",role:"SUPER_ADMIN",synthetic:true,
};

it("permits a real second-factor challenge only for the fresh synthetic recovery account",()=>{
  expect(()=>assertLocalMfaDrill(local)).not.toThrow();
  for(const change of [
    {url:"https://example.invalid/"},{url:"http://127.0.0.1:3317/other"},{mode:"REMOTE_DISPOSABLE"},
    {database:"postgresql://postgres@example.invalid:5441/essafaria_dr_target"},
    {database:local.database+"?host=example.invalid"},{database:local.database.replace("_target","_source")},
    {database:local.database.replace("5441","5432")},{schema:"visa_os_preview"},{ref:"unrelated"},
    {role:"ADMIN"},{account:"someone@example.invalid"},{environment:"PRODUCTION"},{synthetic:false},
  ]) expect(()=>assertLocalMfaDrill({...local,...change})).toThrow(/synthetic/i);
});
