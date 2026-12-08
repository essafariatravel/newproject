import {describe,it,expect} from "vitest";
import {assessmentQuestions,assessmentScore,createChallenge,validChallenge,PASS_SCORE} from "../src/lib/academy-assessment-bank";
describe("Academy independent assessment",()=>{
it("produces randomized complete challenges without exposing correct answers",()=>{const c=createChallenge();expect(validChallenge(c)).toBe(true);expect(assessmentQuestions("fr",c)).toHaveLength(8);expect(Object.keys(assessmentQuestions("en",c)[0]!)).toEqual(["prompt","choices"]);expect(assessmentQuestions("ar",c).every(q=>q.choices.length===3)).toBe(true)});
it("rejects forged or incomplete challenges and answers",()=>{const c=createChallenge();expect(assessmentScore("fr",c,[0])).toBeNull();expect(assessmentScore("fr",c,Array(8).fill("0"))).toBeNull();expect(validChallenge(c.map(x=>({...x,order:[0,0,1]})))).toBe(false);expect(validChallenge(c.slice(1))).toBe(false)});
it("scores the same answer positions across all three translated banks",()=>{const c=createChallenge(),a=c.map(x=>x.order.indexOf([1,0,2,1,0,2,1,0][x.question]!));for(const l of ["fr","en","ar"] as const)expect(assessmentScore(l,c,a)).toBe(8);a[0]=(a[0]!+1)%3;expect(assessmentScore("fr",c,a)).toBe(PASS_SCORE)});
});
