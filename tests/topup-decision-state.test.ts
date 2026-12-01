import {describe,it,expect} from "vitest";
import {verifiedTopupState,isTerminalTopup,parseTopupState} from "@/lib/topup-decision-state";
const row={status:"PROCESSED",reference:"TOP-test",amount:"18.00",balanceAfter:"60.00",walletReference:"WLT-test",transactionId:"tx",transactionType:"CREDIT",transactionCurrency:"DZD",requestAgencyId:"agency",transactionAgencyId:"agency"};
describe("wallet top-up recovery",()=>{
 it("requires a matching authoritative credit",()=>{const state=verifiedTopupState(row);expect(state?.status).toBe("PROCESSED");expect(state?.amount).toBe("18.00");expect(isTerminalTopup(state!)).toBe(true)});
 it("rejects missing, mismatched, foreign or non-DZD entries",()=>{for(const change of [{transactionId:null},{transactionAgencyId:"other"},{transactionType:"DEBIT"},{transactionCurrency:"EUR"},{walletReference:null}])expect(verifiedTopupState({...row,...change})).toBeNull()});
 it("rejects malformed HTTP success responses",()=>{expect(parseTopupState({status:"unknown",reference:"x"})).toBeNull();expect(parseTopupState({status:"PROCESSED",reference:"x"})).toBeNull();expect(parseTopupState(verifiedTopupState(row))?.walletReference).toBe("WLT-test")});
 it("does not report pending as a success",()=>{const state=verifiedTopupState({...row,status:"PENDING",transactionId:null});expect(isTerminalTopup(state!)).toBe(false);expect(verifiedTopupState({...row,status:"PENDING"})).toBeNull()});
});
