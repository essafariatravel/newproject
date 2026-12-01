export type TopupDecisionState={status:"PENDING"|"PROCESSED"|"REJECTED"|"CANCELLED";reference:string;amount:string|null;balanceAfter:string|null;walletReference:string|null};
export function verifiedTopupState(row:{status:string;reference:string;amount:string|null;balanceAfter:string|null;walletReference:string|null;transactionId:string|null;transactionType:string|null;transactionCurrency:string|null;requestAgencyId:string;transactionAgencyId:string|null}):TopupDecisionState|null{
 if(row.status==="PROCESSED"){
  if(!row.transactionId||row.transactionType!=="CREDIT"||row.transactionCurrency!=="DZD"||row.transactionAgencyId!==row.requestAgencyId||!row.amount||!row.balanceAfter||!row.walletReference)return null;
  return {status:"PROCESSED",reference:row.reference,amount:row.amount,balanceAfter:row.balanceAfter,walletReference:row.walletReference};
 }
 if(row.transactionId||!(row.status==="PENDING"||row.status==="REJECTED"||row.status==="CANCELLED"))return null;
 return {status:row.status,reference:row.reference,amount:null,balanceAfter:null,walletReference:null};
}
export function isTerminalTopup(state:TopupDecisionState){return state.status==="PROCESSED"||state.status==="REJECTED"||state.status==="CANCELLED";}
export function parseTopupState(value:unknown):TopupDecisionState|null{
 if(!value||typeof value!=="object")return null;
 const s=value as Partial<TopupDecisionState>;
 if(typeof s.reference!=="string"||!s.reference)return null;
 if(s.status==="PROCESSED")return typeof s.amount==="string"&&/^\d+\.\d{2}$/.test(s.amount)&&Number(s.amount)>0&&typeof s.balanceAfter==="string"&&/^\d+\.\d{2}$/.test(s.balanceAfter)&&typeof s.walletReference==="string"&&s.walletReference?s as TopupDecisionState:null;
 if(s.status==="PENDING"||s.status==="REJECTED"||s.status==="CANCELLED")return s.amount===null&&s.balanceAfter===null&&s.walletReference===null?s as TopupDecisionState:null;
 return null;
}
