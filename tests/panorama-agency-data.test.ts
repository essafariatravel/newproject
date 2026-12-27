import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { postCaseMessage } from "@/lib/case-messages";
import { applicants, auditLogs, communications, visaTypes, walletTransactions } from "@/db/schema";
import { db } from "@/lib/db";
import { createDraftApplication, getChecklist, submitApplication } from "@/lib/applications";
import { uploadDocument } from "@/lib/documents";
import { getAgencyWalletStatement } from "@/lib/wallet-statement";
import { adjustWallet } from "@/lib/wallet";
import { caseIdentity, dossiersFor, type Member } from "../src/app/portal/experience/dossiers";
import { financeFor } from "../src/app/portal/experience/workspace";
import { suiteSetup } from "./helpers/global-state";
import { userByEmail } from "./helpers/fixtures";

suiteSetup();

async function member(name: string): Promise<Member> {
  const user = await userByEmail(name+"@test.example");
  if (!user.agencyId) throw Error("Expected an agency member");
  return { ...user, agencyId:user.agencyId };
}

describe("The live Panorama projection",()=>{
  let admin: Member, colleague: Member, other: Member, id: string;
  beforeAll(async()=>{
    admin=await member("a-admin");
    colleague=await member("a-user");
    other=await member("b-admin");
    const [product]=await db.select().from(visaTypes).where(eq(visaTypes.code,"JP-BUS"));
    const agencyId=admin.agencyId;
    const app=await createDraftApplication({agencyId,visaTypeId:product!.id,createdBy:admin});
    id=app.id;
    await db.insert(applicants).values({
      applicationId:id, firstName:"Lina",lastName:"Fixture",fullName:"Lina Fixture",
      nationality:"DZ",passportNumber:"QA01931112",passportExpiryDate:"2035-08-15",
    });
    const staff=await userByEmail("admin@test.example");
    await adjustWallet({agencyId,amount:1000,reason:"Panorama test balance",actor:staff});
    for(const doc of (await getChecklist(id)).filter(d=>d.required)){
      const data=Buffer.from("%PDF-1.7 test file");
      await uploadDocument({applicationId:id,checklistItemId:doc.id,actor:admin,
        file:{name:"agency-file.pdf",type:"application/pdf",size:data.length,data}});
    }
    await submitApplication({applicationId:id,actor:admin});
  });

  it("shows the same real references and file metadata to the team, without passports or storage internals",async()=>{
    const a=await dossiersFor(admin);
    const b=await dossiersFor(colleague);
    expect(a.map(row=>row.ref)).toEqual(b.map(row=>row.ref));
    const record=b.find(row=>row.id===id);
    expect(record).toMatchObject({status:"sent",name:"Lina Fixture"});
    expect(record?.files.at(0)).toMatchObject({filename:"agency-file.pdf",decision:false});
    expect(JSON.stringify(a)).not.toMatch(/QA01931112|storage_key|storageKey|sha256|%PDF-1.7/);
    expect(await caseIdentity(colleague,id)).toMatchObject({passport:"QA01931112",expiry:"2035-08-15"});
  });

  it("does not expose another agency's contents even with the exact identifiers",async()=>{
    expect((await dossiersFor(other)).some(row=>row.id===id)).toBe(false);
    await expect(caseIdentity(other,id)).rejects.toMatchObject({code:"NOT_FOUND"});
    for(const state of [{userStatus:"SUSPENDED"},{agencyStatus:"SUSPENDED"},{mustChangePassword:true},{mfaPending:true}]){
      await expect(dossiersFor({...admin,...state})).rejects.toMatchObject({code:"FORBIDDEN"});
    }
  });

  it("only a permitted member can receive the agency's entries, bank accounts and payment evidence",async()=>{
    const [team,own,another]=await Promise.all([financeFor(colleague),financeFor(admin),financeFor(other)]);
    expect(team).toEqual({banks:[],topups:[],ledger:[]});
    const ref=(await dossiersFor(admin)).find(row=>row.id===id)?.ref;
    expect(own.ledger.some(row=>row.ref===ref)).toBe(true);
    expect(another.ledger.some(row=>row.ref===ref)).toBe(false);
  });

  it("commits a lost-response retry once, including under concurrent sends",async()=>{
    const attempt=crypto.randomUUID();
    const send=(actor:Member,text="A message")=>{
      const form=new FormData();
      form.set("body",text);
      form.set("attempt",attempt);
      return postCaseMessage(actor,id,form);
    };
    expect(await Promise.all([send(admin),send(admin)])).toEqual([attempt,attempt]);
    expect(await send(admin)).toBe(attempt);
    const messages=await db.select().from(communications).where(eq(communications.id,attempt));
    const logs=await db.select().from(auditLogs).where(eq(auditLogs.entityId,attempt));
    expect(messages).toHaveLength(1);
    expect(logs).toHaveLength(1);
    await expect(send(admin,"Changed")).rejects.toMatchObject({code:"ATTEMPT_CHANGED"});
    await expect(send(colleague)).rejects.toMatchObject({code:"ATTEMPT_CHANGED"});
    await expect(send(other)).rejects.toMatchObject({code:"NOT_FOUND"});
    const conversation=(await dossiersFor(colleague)).find(row=>row.id===id)?.conversation;
    expect(conversation?.filter(m=>m.id===attempt)).toHaveLength(1);
    expect((await dossiersFor(other)).some(row=>row.id===id)).toBe(false);
  });

  it("keeps simultaneous group debits in the same sequence on screen and in the agency statement",async()=>{
    const createdAt = new Date("2020-10-15T09:45:00Z");
    const entry = {
      agencyId:other.agencyId, createdAt, currency:"DZD", type:"APPLICATION_CHARGE",
      amount:"100.00", reason:"Group application",
    };
    // PostgreSQL assigns references in write order. Deliberately reverse UUID order.
    const [first,second] = await db.insert(walletTransactions).values([
      {...entry,id:"ffffffff-ffff-4ffe-affe-ffffffffffff",balanceBefore:"400.00",balanceAfter:"300.00"},
      {...entry,id:"00000000-0000-4000-8000-000000000001",balanceBefore:"300.00",balanceAfter:"200.00"},
    ]).returning({ref:walletTransactions.reference});
    const {ledger} = await financeFor(other);
    const refs = ledger.filter(t=>t.at.getTime()===createdAt.getTime()).map(t=>t.reference);
    expect(refs).toEqual([second!.ref,first!.ref]);

    const statement = await getAgencyWalletStatement({actor:other,from:"2020-10-15",to:"2020-10-15"});
    const section = statement.sections[0]!;
    expect(section.transactions.map(t=>t.transactionRef)).toEqual([...refs].reverse());
    expect(section).toMatchObject({openingBalance:400,closingBalance:200,totalDebits:200,totalCredits:0});
  });
});
