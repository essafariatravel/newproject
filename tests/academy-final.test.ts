import {describe,it,expect} from "vitest";
import {readFileSync,readdirSync} from "node:fs";
import {lessons} from "../src/app/portal/academy/curriculum";
import {knowledgeSearch} from "../src/app/portal/academy/knowledge-model";
import {createChallenge,assessmentScore} from "../src/lib/academy-assessment-bank";
const read=(p:string)=>readFileSync(p,"utf8");
describe("Ultimate Academy release contracts",()=>{
 it("searches actual content, handles Arabic and no catalogue, and never invents a match",()=>{expect(knowledgeSearch("fr",lessons.fr,null,"premiere demande").some(x=>x.kind==="lesson"&&x.id==="first")).toBe(true);expect(knowledgeSearch("ar",lessons.ar,null,"المسافرين").length).toBeGreaterThan(0);expect(knowledgeSearch("en",lessons.en,null,"zzzz-no-match")).toEqual([]);expect(knowledgeSearch("en",lessons.en,null," ")).toEqual([])});
 it("uses catalogue document requirements as the source, including optionality",()=>{const c=[{id:"gh",name:"Ghana",iso:"GH",programs:[{id:"a",name:"Business",requirements:[{id:"p",name:"Passport",required:true}]}]}];expect(knowledgeSearch("en",lessons.en,c,"Ghana passport")).toEqual([{kind:"destination",id:"gh",title:"Ghana",programs:c[0]!.programs}])});
 it("rejects sparse assessment answers",()=>expect(assessmentScore("fr",createChallenge(),Array(8))).toBeNull());
 it("keeps proposed LMS SQL outside automatic migrations and denies API roles",()=>{expect(readdirSync("migrations").filter(x=>x.endsWith(".sql")).some(x=>x.includes("academy"))).toBe(false);const sql=read("migrations/proposals/academy_lms_candidate.sql");for(const t of ["academy_module_revisions","academy_learning","academy_assessments"])expect(sql).toContain("ALTER TABLE "+t+" ENABLE ROW LEVEL SECURITY");expect(sql).toContain("REVOKE ALL ON academy_assessments FROM PUBLIC,anon,authenticated")});
 it("retains tenant-bound result reads and final transaction deadline",()=>{const s=read("src/lib/academy-lms.ts");expect(s).toContain("where id=$1 and user_id=$2 and agency_id=$3 and passed=true");expect(s).toContain("submitted_at is null and expires_at>clock_timestamp() returning id");expect(s).toContain("pg_advisory_xact_lock_shared");expect(s).toContain("await lockPublication(c,true)");expect(s).toContain("mfa_verified_at is not null")});
});
