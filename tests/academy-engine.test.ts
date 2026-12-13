import {describe,it,expect} from "vitest";
import {nextReview,deriveReviews,validDueDate,priorityModule} from "../src/app/portal/academy/engine-model";
import {defaultVersions,cleanBundle,builtinBundle} from "../src/app/portal/academy/lms-model";
describe("Learning Engine",()=>{
it("bounds review stages and resets failures",()=>{expect(nextReview(0,true,false)).toEqual({stage:0,days:1});expect(nextReview(0,true,true)).toEqual({stage:1,days:3});expect(nextReview(5,true,true)).toEqual({stage:5,days:60});expect(nextReview(4,false,true)).toEqual({stage:0,days:0})});
it("does not treat old-version progress as current",()=>{const versions=defaultVersions();versions.first=1;const row={module_id:"first",version:0,completed:true,needs_review:false,review_stage:2,review_due_at:new Date("2026-12-01")};expect(deriveReviews([row],versions,new Date("2026-12-09"))[0]?.status).toBe("new");expect(deriveReviews([{...row,version:1}],versions,new Date("2026-12-09"))[0]?.status).toBe("due")});
it("validates deadlines and prioritizes unfinished assigned training",()=>{expect(validDueDate("2026-02-30","2026-01-01")).toBe(false);expect(validDueDate("2026-12-08","2026-12-09")).toBe(false);expect(validDueDate(null,"2026-12-09")).toBe(true);expect(priorityModule({assignments:[{id:"wallet",dueOn:null,completed:false}],reviews:[{id:"first",stage:0,dueAt:null,status:"due"}]})).toBe("wallet")});
it("rejects sparse lesson arrays",()=>{const b=builtinBundle("first");expect(cleanBundle({...b,fr:{...b.fr,steps:Array(3)}})).toBeNull()});
});
