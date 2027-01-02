import { spawnSync } from "node:child_process";
import { assertHardeningTarget } from "./lib/hardening-policy";

assertHardeningTarget(process.env);

// These suites use static assets, synthetic in-memory requests and mocked
// sessions only. Never pass credentials, a database URL or an external scope.
const allowed=/^(path|systemroot|windir|comspec|pathext|home|userprofile|appdata|localappdata|tmp|temp|tmpdir|lang|lc_all|ci|no_color)$/i;
const env:NodeJS.ProcessEnv={...Object.fromEntries(Object.entries(process.env).filter(([key])=>allowed.test(key))), NODE_ENV:"test"};
const suites=[
  "hardening-preview","qualification-postgres","agency-failure","agency-observability",
  "panorama-03-6","panorama-agency-live","panorama-transport","panorama-refresh",
  "panorama-permissions","vault-alerts","observability-watchdog",
  "traveller-profile-completion","panorama-passport",
];
function verify(script:string,args:string[]){
  const child=spawnSync(process.execPath,[script,...args],{env,stdio:"inherit",shell:false,windowsHide:true});
  if(child.error||child.status!==0)throw new Error("Hardening check failed at "+script);
}
verify("node_modules/typescript/bin/tsc",["--project","tsconfig.panorama.json"]);
verify("node_modules/vitest/vitest.mjs",["run",...suites.map(name=>"tests/"+name+".test.ts")]);
console.log("[hardening] Verified Panorama types, presentation, permissions, retries and alert thresholds.");
