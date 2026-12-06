import {describe,it,expect} from "vitest";
import {recoverSync,currentSyncEvidence,type SyncCheckpoint,type SyncAttempt} from "@/lib/marketing-sync-recovery-v6";
import {type SyncEvidence} from "@/lib/marketing-sync-v6";
const now=new Date("2026-12-06T12:00:00Z"), a="a".repeat(64),b="b".repeat(64);
const evidence:SyncEvidence={source:"GMAIL",mode:"verified_provider",complete:true,observedAt:now.toISOString(),hashes:[b]};
const previous:SyncCheckpoint={source:"GMAIL",cursor:"100",snapshot:{...evidence,observedAt:"2026-12-06T11:55:00Z",hashes:[a]}};
const run=(attempt:SyncAttempt)=>recoverSync({source:"GMAIL",previous,historicalHashes:[],attempt,now});
describe("V6 sync recovery",()=>{
 it("commits complete monotonic evidence while preserving historical exclusions",()=>{
  const r=run({kind:"complete",cursor:"101",evidence});
  expect(r.checkpoint?.cursor).toBe("101");expect(r.historicalHashes).toEqual([a,b]);
  expect(currentSyncEvidence(r)).toEqual(evidence);
 });
 it("does not advance checkpoint after auth failure, history gap or rate limit",()=>{
  for(const [failure,next] of [["auth","authorize"],["history_gap","reconcile"],["retryable","retry"]] as const){
   const r=run({kind:"failed",failure});
   expect(r.checkpoint).toEqual(previous);expect(r.next).toBe(next);expect(r.historicalHashes).toEqual([a]);expect(currentSyncEvidence(r)).toBeUndefined();
  }
 });
 it("rejects a backwards or invalid Gmail cursor",()=>{
  for(const cursor of ["99","bad",""]){const r=run({kind:"complete",cursor,evidence});expect(r.checkpoint).toEqual(previous);expect(currentSyncEvidence(r)).toBeUndefined();}
 });
 it("rejects stale, manual, incomplete, mismatched or backwards observations",()=>{
  for(const patch of [{observedAt:"2026-12-06T11:50:00Z"},{observedAt:"2026-12-06T11:00:00Z"},{mode:"manual_attested" as const},{complete:false},{source:"MAILSUITE" as const}]){
   const r=run({kind:"complete",cursor:"101",evidence:{...evidence,...patch}});expect(currentSyncEvidence(r)).toBeUndefined();expect(r.checkpoint).toEqual(previous);
  }
 });
 it("keeps old exclusions when a complete snapshot is empty",()=>{
  expect(run({kind:"complete",cursor:"101",evidence:{...evidence,hashes:[]}}).historicalHashes).toEqual([a]);
 });
 it("does not invent an initial checkpoint after a failed sync",()=>{
  const r=recoverSync({source:"MAILSUITE",previous:null,historicalHashes:[],attempt:{kind:"failed",failure:"coverage"},now});
  expect(r.checkpoint).toBeNull();expect(currentSyncEvidence(r)).toBeUndefined();
 });
});
