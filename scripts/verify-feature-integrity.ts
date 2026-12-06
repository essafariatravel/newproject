/** Mandatory pure release gate. No DB, network, credentials or mutations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {consolidatedProductionEnabled,consolidatedPreviewEnabled,hubEnabled,vaultEnabled,documentIntelligenceEnabled,parallelStagingEnabled,vaultStorageLimits,FEATURE_INTEGRITY_BRANCH,CONSOLIDATED_BRANCH,COMMERCIAL_RELEASE_BRANCH} from "../src/lib/traveller-hub-policy";
import {groupEnabled} from "../src/lib/group-policy";
import {automaticDatabaseChangesForbidden} from "./lib/build-policy";

const prod={VERCEL:"1",VERCEL_ENV:"production",VERCEL_TARGET_ENV:"production",DATABASE_SCHEMA:"visa_os"};
const preview={VERCEL:"1",VERCEL_ENV:"preview",VERCEL_TARGET_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview",VERCEL_GIT_COMMIT_REF:FEATURE_INTEGRITY_BRANCH};
const features=[consolidatedProductionEnabled,hubEnabled,vaultEnabled,groupEnabled,documentIntelligenceEnabled,parallelStagingEnabled];
for(const ref of [undefined,"main","release/production","codex/auth-deployment-resilience","codex/any-future-hotfix",CONSOLIDATED_BRANCH,COMMERCIAL_RELEASE_BRANCH,FEATURE_INTEGRITY_BRANCH]){
 const e={...prod,VERCEL_GIT_COMMIT_REF:ref};
 for(const enabled of features)assert.equal(enabled(e),true,"Production feature lost on "+String(ref));
 assert.equal(vaultStorageLimits(e).database,400*1024*1024);
}
for(const e of [{...prod,DATABASE_SCHEMA:"visa_os_preview"},{...prod,DATABASE_SCHEMA:undefined},{...prod,VERCEL_TARGET_ENV:"preview"},{...prod,VERCEL_ENV:"development"},{...prod,VERCEL_ENV:undefined}]){
 for(const enabled of features)assert.equal(enabled(e),false,"Unsafe deployment target");
}
assert.equal(consolidatedPreviewEnabled(preview),true);
for(const enabled of [hubEnabled,vaultEnabled,groupEnabled,documentIntelligenceEnabled]){
 assert.equal(enabled(preview),true);
 assert.equal(enabled({...preview,DATABASE_SCHEMA:"visa_os"}),false);
 assert.equal(enabled({...preview,DATABASE_SCHEMA:undefined}),false);
 assert.equal(enabled({...preview,VERCEL_GIT_COMMIT_REF:"unknown"}),false);
}
assert.equal(parallelStagingEnabled({...prod,ESSAFARIA_PARALLEL_STAGING:"false"}),false);
assert.equal(automaticDatabaseChangesForbidden(FEATURE_INTEGRITY_BRANCH),true);
const build=readFileSync("scripts/build.ts","utf8");
for(const check of ["verify-feature-integrity.ts","verify-group.ts","verify-traveller-hub.ts","verify-phase2c.ts","verify-agency-ux.ts"])assert.ok(build.includes(check));
const wizard=readFileSync("src/app/portal/applications/new/page.tsx","utf8");
assert.ok(wizard.includes("documentIntelligence={documentIntelligenceEnabled()}"));
assert.ok(!wizard.includes('VERCEL_GIT_COMMIT_REF==="codex/phase2c-document-intelligence-20261126"'));
console.log("FEATURE_INTEGRITY_PASS: branch-independent production features, preview isolation, storage limits, explicit upload kill switch and mandatory release tests");
