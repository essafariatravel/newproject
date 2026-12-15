import {describe,it,expect,vi} from "vitest";
import {randomUUID} from "node:crypto";
import {CHINA_FIRST_VISA_CODE} from "@/lib/china-minor-policy";
import {planRuleDraft,type RuleDraft,type CatalogueRequirement} from "@/lib/application-rule-draft";
import {draftSubjectFingerprint} from "@/lib/smart-rule-file-subject";
import {verifyDraftSubmission,type RegistryEntry,type StoredDraftFile} from "@/lib/smart-rule-submission-verification";
import {sha256Hex} from "@/lib/file-integrity";
import {algeriaToday} from "@/lib/travel-deadline";
import type {AuthUser} from "@/lib/types";
vi.mock("server-only",()=>({}));
const isolated=process.env.VERCEL_ENV==="preview"&&process.env.DATABASE_SCHEMA==="visa_os_preview"&&process.env.VERCEL_GIT_COMMIT_REF==="codex/essafaria-autonomous-completion-smart-rules-v1-20261215"&&process.env.SMART_RULES_DB_QA==="true";
describe.skipIf(process.env.SMART_RULES_QA_RUNNER!=="true")("Smart rules live PostgreSQL rollback qualification",()=>{
 it("executes actual atomic commit, verifies document/ledger/snapshot, rejects insufficient funds and rolls back all changes",async()=>{
  expect(isolated,"Explicit Preview branch/schema/QA flag required").toBe(true);
  const {pool}=await import("@/lib/db");
  const {qualifiedTable:qt}=await import("@/lib/database-schema");
  const {commitVerifiedSmartDraft}=await import("@/lib/smart-rule-atomic-commit");
  const {configuredStorageProvider}=await import("@/lib/storage-config");
  expect(configuredStorageProvider()).toBe("db");
  const c=await pool.connect();
  const ids:string[]=[];
  let agencyId="",before="";
  try{
   await c.query("begin");
   await c.query("set local lock_timeout='4s'");
   await c.query("set local statement_timeout='15s'");
   const actors=await c.query<AuthUser>(`select u.id,u.email,u.name,u.role,u.agency_id as "agencyId",u.status as "userStatus",a.status as "agencyStatus",a.legal_name as "agencyName" from ${qt("users")} u join ${qt("agencies")} a on a.id=u.agency_id where lower(u.email)='test@test.com' and u.status='ACTIVE' and a.status='ACTIVE' and a.currency='DZD'`);
   expect(actors.rows).toHaveLength(1);
   const actor=actors.rows[0]!;
   agencyId=actor.agencyId!;
   before=(await c.query<{balance:string}>(`select balance::text from ${qt("agencies")} where id=$1 for update`,[agencyId])).rows[0]!.balance;
   const cfg=(await c.query(`select v.id as "visaTypeId",v.country_id as "countryId",co.name as "countryName",ca.name as "categoryName",v.name as "visaName",v.fee::text,v.processing_min_days as "minDays",v.processing_max_days as "maxDays",v.code from ${qt("visa_types")} v join ${qt("countries")} co on co.id=v.country_id join ${qt("visa_categories")} ca on ca.id=v.category_id where v.code=$1 and v.active`,[CHINA_FIRST_VISA_CODE])).rows[0];
   expect(cfg?.fee).toBe("11000.00");
   const base=(await c.query<CatalogueRequirement>(`select d.code,d.id as "documentTypeId",d.name,r.notes,r.required from ${qt("visa_requirements")} r join ${qt("document_types")} d on d.id=r.document_type_id where r.visa_type_id=$1 and r.active and d.active order by r.sort_order`,[cfg.visaTypeId])).rows;
   expect(base).toHaveLength(5);
   const registry=(await c.query<RegistryEntry>(`select id,code,name,name_fr as "nameFr",name_ar as "nameAr",active,agency_uploadable as "agencyUploadable" from ${qt("document_types")} where active and agency_uploadable`)).rows;
   const today=algeriaToday(),year=Number(today.slice(0,4));
   const facts={fullName:"QA Synthetic Minor",nationality:"DZ",passportNumber:"QA"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase()+"7",passportExpiry:String(year+3)+"-12-31",dateOfBirth:String(year-12)+"-01-01",guardian:"father" as const,schooling:"yes" as const,authorization:"joint" as const,familySituation:"none" as const};
   const memberId=randomUUID(),draft:RuleDraft={id:randomUUID(),agencyId,createdOn:today,revision:0,productCode:CHINA_FIRST_VISA_CODE,members:[{id:memberId,revision:0,facts}]};
   const initial=planRuleDraft(draft,base,[]);
   expect(initial.members[0]?.missing).toHaveLength(12);
   const files:StoredDraftFile[]=initial.members[0]!.resolution.requirements.filter(r=>r.required).map(r=>{const data=Buffer.from("%PDF-1.4 QA fixture "+r.code);return {member_id:memberId,code:r.code,slot:0,member_revision:0,owner:r.owner,guardian:r.owner==="guardian"?"father":null,filename:r.code+".pdf",mime:"application/pdf",bytes:data.length,sha256:sha256Hex(data),subject_fingerprint:draftSubjectFingerprint(facts),data}});
   const plan=planRuleDraft(draft,base,files.map(f=>({memberId:f.member_id,code:f.code,owner:f.owner,guardian:f.guardian??undefined,identityRevision:0})));
   const verified=verifyDraftSubmission(draft,plan,registry,files);
   await c.query(`update ${qt("agencies")} set balance=0 where id=$1`,[agencyId]);
   await expect(commitVerifiedSmartDraft(c,actor,draft,cfg,verified)).rejects.toMatchObject({code:"INSUFFICIENT_FUNDS"});
   await c.query(`update ${qt("agencies")} set balance=22000 where id=$1`,[agencyId]);
   const receipt=await commitVerifiedSmartDraft(c,actor,draft,cfg,verified);
   expect(receipt).toHaveLength(1);ids.push(receipt[0]!.applicationId);
   const id=ids[0]!;
   const counts=(await c.query(`select (select count(*)::int from ${qt("checklist_items")} where application_id=$1) checklist,(select count(*)::int from ${qt("documents")} where application_id=$1) documents,(select count(*)::int from ${qt("wallet_transactions")} where application_id=$1 and type='APPLICATION_CHARGE' and amount=11000) charges,(select count(*)::int from ${qt("smart_application_rule_snapshots")} where application_id=$1 and is_minor) snapshots,(select balance::text from ${qt("agencies")} where id=$2) balance`,[id,agencyId])).rows[0];
   expect(counts).toEqual({checklist:12,documents:12,charges:1,snapshots:1,balance:"11000.00"});
   await c.query("savepoint qa_duplicate");
   try{await expect(commitVerifiedSmartDraft(c,actor,draft,cfg,verified)).rejects.toBeDefined()}finally{await c.query("rollback to savepoint qa_duplicate")}
   expect((await c.query(`select balance::text from ${qt("agencies")} where id=$1`,[agencyId])).rows[0]?.balance).toBe("11000.00");
   // Second case: a mixed group with the production-equivalent traveller hub enabled.
   const {hubEnabled}=await import("@/lib/traveller-hub-policy");
   expect(hubEnabled()).toBe(true);
   const child={...facts,passportNumber:"QA"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase()+"8"};
   const adult={fullName:"QA Synthetic Adult",nationality:"DZ",passportNumber:"QA"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase()+"9",passportExpiry:facts.passportExpiry,dateOfBirth:String(year-30)+"-01-01"};
   const gd:RuleDraft={...draft,id:randomUUID(),members:[{id:randomUUID(),revision:0,facts:child},{id:randomUUID(),revision:0,facts:adult}]};
   const gp=planRuleDraft(gd,base,[]);
   const gf:StoredDraftFile[]=gp.members.flatMap((m,i)=>m.resolution.requirements.filter(r=>r.required).map(r=>{const data=Buffer.from("%PDF-1.4 QA group "+i+" "+r.code);return {member_id:m.id,code:r.code,slot:0,member_revision:0,owner:r.owner,guardian:r.owner==="guardian"?"father":null,filename:r.code+".pdf",mime:"application/pdf",bytes:data.length,sha256:sha256Hex(data),subject_fingerprint:draftSubjectFingerprint(i===0?child:adult),data}}));
   const gv=verifyDraftSubmission(gd,planRuleDraft(gd,base,gf.map(f=>({memberId:f.member_id,code:f.code,owner:f.owner,guardian:f.guardian??undefined,identityRevision:0}))),registry,gf);
   await c.query(`update ${qt("agencies")} set balance=22000 where id=$1`,[agencyId]);
   const gr=await commitVerifiedSmartDraft(c,actor,gd,cfg,gv);
   expect(gr).toHaveLength(2);ids.push(...gr.map(r=>r.applicationId));
   const gc=(await c.query(`select (select count(*)::int from ${qt("visa_request_group_members")} where group_id=$1) members,(select count(*)::int from ${qt("documents")} where application_id=any($2::uuid[])) documents,(select count(*)::int from ${qt("wallet_transactions")} where application_id=any($2::uuid[]) and type='APPLICATION_CHARGE' and amount=11000) charges,(select count(*)::int from ${qt("smart_application_rule_snapshots")} where application_id=any($2::uuid[]) and is_minor) minors,(select balance::text from ${qt("agencies")} where id=$3) balance`,[gd.id,gr.map(r=>r.applicationId),agencyId])).rows[0];
   expect(gc).toEqual({members:2,documents:17,charges:2,minors:1,balance:"0.00"});
  }finally{await c.query("rollback");c.release()}
  try{
   const check=(await pool.query(`select (select count(*)::int from ${qt("applications")} where id=any($1::uuid[])) applications,(select balance::text from ${qt("agencies")} where id=$2) balance`,[ids,agencyId])).rows[0];
   expect(check).toEqual({applications:0,balance:before});
  }finally{await pool.end()}
 },45000);
});
