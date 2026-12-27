import type { IntegrityCounts } from "@/lib/integrity";

// Historical non-DZD rows predate the cutover and never enter this decision.
export function walletIncident(counts:IntegrityCounts|null):boolean{
  if(!counts)return false;
  return [counts.negativeBalances,counts.walletArithmeticAnomalies,counts.walletLedgerContinuityAnomalies,
    counts.walletBalanceMismatches,counts.duplicateApplicationCharges,counts.processedTopupAnomalies,
    counts.postCutoverNonDzdAgencyWallets,counts.postCutoverNonDzdWalletRows].some(n=>n>0);
}
