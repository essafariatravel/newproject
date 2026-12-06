import {sourceHealth,type SyncEvidence,type SyncStatus} from "./marketing-sync-v6";
import type {Source} from "./marketing-preferences";

/** Pure recovery state. Runtime persistence and provider qualification are separate.
 * Never advance a durable cursor from a partial scan or erase a prior exclusion. */
export type SyncCheckpoint = {
 source:Source;
 cursor:string;
 snapshot:SyncEvidence;
};
export type SyncFailure = "auth"|"history_gap"|"retryable"|"coverage"|"invalid";
export type SyncAttempt =
 | {kind:"complete";cursor:string;evidence:SyncEvidence}
 | {kind:"failed";failure:SyncFailure};
export type RecoveryDecision = {
 checkpoint:SyncCheckpoint|null;
 historicalHashes:string[];
 status:SyncStatus|"failed";
 next:"ready"|"retry"|"reconcile"|"authorize"|"review";
};
const hashValid=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const cursorValid=(s:unknown):s is string=>typeof s==="string"&&s.length>0&&s.length<=512&&!/[\r\n]/.test(s);
export function recoverSync(input:{source:Source;previous:SyncCheckpoint|null;historicalHashes:readonly string[];attempt:SyncAttempt;now:Date}):RecoveryDecision {
 const {source,previous,attempt,now}=input;
 if(!input.historicalHashes.every(hashValid))throw new Error("INVALID_HISTORICAL_REGISTRY");
 if(previous&&(previous.source!==source||previous.snapshot.source!==source||!cursorValid(previous.cursor)||!Array.isArray(previous.snapshot.hashes)||!previous.snapshot.hashes.every(hashValid)))throw new Error("INVALID_SYNC_CHECKPOINT");
 const historicalHashes=[...new Set([...input.historicalHashes,...(previous?.snapshot.hashes??[])])].sort();
 const blocked=(next:RecoveryDecision["next"]):RecoveryDecision=>({checkpoint:previous,historicalHashes,status:"failed",next});
 if(attempt.kind==="failed")return blocked(attempt.failure==="auth"?"authorize":attempt.failure==="history_gap"?"reconcile":attempt.failure==="retryable"?"retry":"review");
 const e=attempt.evidence;
 const status=sourceHealth(source,e,now);
 if(status!=="ready"||!cursorValid(attempt.cursor))return blocked("review");
 if(previous&&Date.parse(e.observedAt)<Date.parse(previous.snapshot.observedAt))return blocked("reconcile");
 if(source==="GMAIL"&&(!/^\d+$/.test(attempt.cursor)||(previous&&(!/^\d+$/.test(previous.cursor)||BigInt(attempt.cursor)<BigInt(previous.cursor)))))return blocked("reconcile");
 const hashes=[...new Set([...historicalHashes,...e.hashes])].sort();
 return {checkpoint:{source,cursor:attempt.cursor,snapshot:{...e,hashes:[...e.hashes]}},historicalHashes:hashes,status:"ready",next:"ready"};
}

/** Only current successful evidence can enter preflight. Old snapshots remain
 * useful for suppression history but cannot authorize sending after failure. */
export function currentSyncEvidence(result:RecoveryDecision):SyncEvidence|undefined{
 return result.status==="ready"&&result.next==="ready"?result.checkpoint?.snapshot:undefined;
}
