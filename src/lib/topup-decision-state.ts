export type TopupDecisionState={status:"PENDING"|"PROCESSED"|"REJECTED"|"CANCELLED";reference:string;amount:string|null;balanceAfter:string|null;walletReference:string|null};
export function verifiedTopupState(row:{status:string;reference:string;amount:string|null;balanceAfter:string|null;walletReference:string|null;transactionId:string|null;transactionType:string|null;transactionCurrency:string|null;requestAgencyId:string;transactionAgencyId:string|null}):TopupDecisionState|null{
 if(row.status==="PROCESSED"){
  if(!row.transactionId||row.transactionType!=="CREDIT"||row.transactionCurrency!=="DZD"||row.transactionAgencyId!==row.requestAgencyId||!row.amount||!row.balanceAfter||!row.walletReference)return null;
  return {status:"PROCESSED",reference:row.reference,amount:row.amount,balanceAfter:row.balanceAfter,walletReference:row.walletReference};
 }
 if(row.transactionId||!(row.status==="PENDING"||row.status==="REJECTED"||row.status==="CANCELLED"))return null;
 return {status:row.status,reference:row.reference,amount:null,balanceAfter:null,walletReference:null};
}
export function isTerminalTopup(state:TopupDecisionState){return state.status!=="PENDING";}
