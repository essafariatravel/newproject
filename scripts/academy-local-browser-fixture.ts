/** Disposable CI-only browser fixture. Never execute against a hosted database. */
import {writeFileSync,readFileSync,unlinkSync} from "node:fs";
import {join} from "node:path";
import {randomBytes,createHash} from "node:crypto";
async function main(){
 const expected="postgresql://postgres:postgres@127.0.0.1:5434/essafaria_test";
 if(process.env.GITHUB_ACTIONS!=="true"||process.env.VERCEL||process.env.VERCEL_ENV||process.env.DATABASE_URL!==expected||process.env.DATABASE_SCHEMA!=="public"||!process.env.RUNNER_TEMP)throw Error("ACADEMY_BROWSER_LOCAL_ONLY");
 const path=join(process.env.RUNNER_TEMP,"academy-local-session.json");
 const {testDbReady,teardownTestDb,resetData}=await import("../tests/helpers/pg");
 const {pool}=await import("../src/lib/db");
 const {seedFixtures}=await import("../tests/helpers/fixtures");
 const {moduleIds}=await import("../src/app/portal/academy/curriculum");
 const {builtinBundle}=await import("../src/app/portal/academy/lms-model");
 let closed=false;
 async function cleanup(){if(closed)return;closed=true;try{unlinkSync(path)}catch{}await pool.end().catch(()=>{});await teardownTestDb()}
 process.once("SIGTERM",()=>void cleanup().finally(()=>process.exit(0)));
 process.once("SIGINT",()=>void cleanup().finally(()=>process.exit(0)));
 try{await testDbReady();const check=(await pool.query("select current_database() name,host(inet_server_addr()) address,inet_server_port() port")).rows[0];if(check.name!=="essafaria_test"||check.port!==5434||check.address!=="127.0.0.1")throw Error("LOCAL_FIXTURE_BOUNDARY");
 await resetData();await seedFixtures();const c=await pool.connect();try{await c.query("begin");await c.query("set local search_path to public");await c.query(readFileSync("migrations/proposals/academy_lms_candidate.sql","utf8"));await c.query(readFileSync("migrations/proposals/academy_v1_professional_content.sql","utf8"));await c.query("commit")}catch(e){await c.query("rollback");throw e}finally{c.release()}
 const sessions:Record<string,string>={};let agencyUser:{id:string;agency_id:string}|undefined;
 for(const [role,email] of [["agency","a-admin@test.example"],["owner","superadmin@test.example"]] as const){const u=(await pool.query("select id,agency_id,credential_version from users where email=$1",[email])).rows[0];if(!u)throw Error("MISSING_SYNTHETIC_ACTOR");const token=randomBytes(32).toString("hex");await pool.query("insert into sessions(user_id,token_hash,credential_version,mfa_verified_at,expires_at) values($1,$2,$3,now(),now()+interval '2 hours')",[u.id,createHash("sha256").update(token).digest("hex"),u.credential_version]);sessions[role]=token;if(role==="agency")agencyUser=u}
 if(!agencyUser)throw Error("MISSING_AGENCY");for(const id of moduleIds)await pool.query("insert into academy_learning(user_id,agency_id,module_id,version,completed) values($1,$2,$3,0,true)",[agencyUser.id,agencyUser.agency_id,id]);
 const body={fr:{title:"Guide de démonstration",summary:"Ressource fictive de qualification",body:"Vérifiez les exigences de la prestation."},en:{title:"Demonstration guide",summary:"Synthetic qualification resource",body:"Check the service requirements."},ar:{title:"دليل تجريبي",summary:"مورد اختباري",body:"تحقق من متطلبات الخدمة."},kind:"guide",url:null,reviewedOn:null};
 for(const [kind,key,content] of [["resource","resource-demo",body],["lesson","extra-demo",builtinBundle("documents")]] as const)await pool.query("insert into academy_content_revisions(kind,content_key,version,content,state,published_at,available_at) values($1,$2,1,$3::jsonb,'PUBLISHED',now(),now())",[kind,key,JSON.stringify(content)]);
 writeFileSync(path,JSON.stringify(sessions),{mode:0o600});console.log("ACADEMY_FIXTURE_READY");setInterval(()=>{},60000);
 }catch(e){await cleanup();throw e}
}
main().catch(e=>{console.error("ACADEMY_FIXTURE_FAILED",e instanceof Error?e.message:"unknown");process.exit(1)});
