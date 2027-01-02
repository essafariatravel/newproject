import * as auth from "@/lib/auth";
import { confirmFilingAction } from "../src/app/actions/applications";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { postCaseMessage } from "@/lib/case-messages";
import { applicants, auditLogs, communications, visaTypes, walletTransactions } from "@/db/schema";
import { db, pool } from "@/lib/db";
import { changeApplicationStatus, createDraftApplication, getChecklist, submitApplication } from "@/lib/applications";
import { uploadDocument } from "@/lib/documents";
import { getAgencyWalletStatement } from "@/lib/wallet-statement";
import { adjustWallet } from "@/lib/wallet";
import { caseIdentity, dossiersFor, type Member } from "../src/app/portal/experience/dossiers";
import * as banks from "@/lib/bank-accounts";
import * as feed from "@/lib/agency-notification-center";
import { noticesFor, caseHistoryFor, financeFor, readWorkspaceParts } from "../src/app/portal/experience/workspace";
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

  it("reads independent workspace slices, excluding message bodies, timelines and ledger entries from the index",async()=>{
    const listing=await readWorkspaceParts(admin,["cases"]);
    expect(Object.keys(listing).sort()).toEqual(["cases","scope","unavailable"]);
    const entry=listing.cases?.find(c=>c.id===id);
    expect(entry).toMatchObject({steps:[],conversation:[]});
    expect(JSON.stringify(listing)).not.toContain("A message");
    const history=await caseHistoryFor(admin,id);
    expect(history.steps).toEqual((await dossiersFor(admin)).find(c=>c.id===id)?.steps);
    await expect(caseHistoryFor(other,id)).rejects.toMatchObject({code:"NOT_FOUND"});
    const messages=await readWorkspaceParts(colleague,["messages"]);
    expect(messages.messages?.some(m=>m.applicationId===id&&m.body==="A message")).toBe(true);
    expect((await readWorkspaceParts(other,["messages"])).messages?.some(m=>m.applicationId===id)).toBe(false);
    await expect(readWorkspaceParts(colleague,["finance"])).rejects.toMatchObject({code:"FORBIDDEN"});
    const wallet=await readWorkspaceParts(admin,["finance","agency"]);
    expect(wallet.finance?.ledger.length).toBeGreaterThan(0);
    expect(wallet.cases).toBeUndefined();
  });

  it("isolates a bank list or notification outage but never hides an inactive membership",async()=>{
    const bank=vi.spyOn(banks,"listBankAccounts").mockRejectedValue(new Error("temporary failure"));
    const notices=vi.spyOn(feed,"listAgencyNotifications").mockRejectedValue(new Error("temporary failure"));
    try{
      const result=await readWorkspaceParts(admin,["agency","notices","finance"]);
      expect(result.unavailable.sort()).toEqual(["banks","notices"]);
      expect(result.finance?.ledger.length).toBeGreaterThan(0);
      expect(result.finance?.banks).toEqual([]);
      expect(result.notices).toBeUndefined();
      expect(result.agency?.balance).not.toBeNull();
      await expect(readWorkspaceParts({...admin,userStatus:"SUSPENDED"},["notices"])).rejects.toMatchObject({code:"FORBIDDEN"});
    }finally{bank.mockRestore();notices.mockRestore()}
  });

  async function withTableLock(section:"secondary"|"ledger", verify:()=>Promise<void>){
    const client=await pool.connect();
    let release:Promise<unknown>|undefined, timer:ReturnType<typeof setTimeout>|undefined;
    try{
      const {rows:[target]}=await client.query("select current_database() db, inet_server_port() port,host(inet_server_addr()) ip");
      expect(target).toMatchObject({db:"essafaria_test",port:5434});
      expect(["127.0.0.1","::1"]).toContain(target.ip);
      await client.query("BEGIN; SET LOCAL lock_timeout='1s'; SET LOCAL idle_in_transaction_session_timeout='15s'");
      await client.query(section==="secondary"
        ?"LOCK TABLE public.notifications, public.site_settings IN ACCESS EXCLUSIVE MODE"
        :"LOCK TABLE public.wallet_transactions IN ACCESS EXCLUSIVE MODE");
      // Release even on a regression, but only a response while locked counts.
      timer=setTimeout(()=>{release=client.query("ROLLBACK")},7000);
      await verify();
      expect(release).toBeUndefined();
    }finally{
      clearTimeout(timer);
      try{await (release??client.query("ROLLBACK"))}finally{client.release()}
    }
  }

  it("keeps the agency and ledger readable while optional tables are locked and recovers after release",async()=>{
    const baseline=await readWorkspaceParts(admin,["agency","finance","contact","notices"]);
    expect(baseline.unavailable).toEqual([]);
    await withTableLock("secondary",async()=>{
      const partial=await readWorkspaceParts(admin,["agency","finance","contact","notices"]);
      expect(partial.unavailable.sort()).toEqual(["banks","contact","notices"]);
      expect(partial.agency).toEqual(baseline.agency);
      expect(partial.finance?.ledger).toEqual(baseline.finance?.ledger);
      expect(partial.finance?.banks).toEqual([]);
      expect(partial.notices).toBeUndefined();
      expect(partial.contact).toBeUndefined();
    });
    expect(await readWorkspaceParts(admin,["agency","finance","contact","notices"])).toEqual(baseline);
  });

  it("fails a blocked financial read instead of inventing an empty ledger",async()=>{
    await withTableLock("ledger",async()=>{
      await expect(readWorkspaceParts(admin,["finance"])).rejects.toMatchObject({code:"55P03"});
    });
    const restored=await readWorkspaceParts(admin,["finance"]);
    expect(restored.finance?.ledger.length).toBeGreaterThan(0);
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

  it("confirms direct filing exactly once on a real local database and keeps the evidence in this agency",async()=>{
    const staff=await userByEmail("admin@test.example");
    await changeApplicationStatus({applicationId:id,toStatusCode:"DOCUMENTS_CHECKING",actor:staff});
    await changeApplicationStatus({applicationId:id,toStatusCode:"IN_PROCESS",actor:staff});
    const read=async()=> (await dossiersFor(admin,"index",id))[0]!;
    const before=await read();
    expect(before.status).toBe("processing");
    expect(before.confirmedAt).toBeNull();
    expect(before.overdue).toBe(false);
    // The suite runs on the disposable seeded localhost cluster only.
    await pool.query("update applications set submitted_at=now()-interval '40 days' where id=$1",[id]);
    expect((await read()).overdue).toBe(true);
    const last=await pool.query("select id from application_status_history where application_id=$1 order by created_at desc,id desc limit 1",[id]);
    const submit=async(historyId:string)=>{
      const form=new FormData();
      form.set("applicationId",id);
      form.set("historyId",historyId);
      form.set("confirmFiling","yes");
      await expect(confirmFilingAction(form)).rejects.toThrow("NEXT_REDIRECT");
    };
    const authCheck=vi.spyOn(auth,"requireStaff").mockResolvedValue(staff);
    try {
      await submit(crypto.randomUUID());
      expect((await read()).confirmedAt).toBeNull();
      await Promise.all([submit(last.rows[0].id),submit(last.rows[0].id)]);
    } finally {authCheck.mockRestore()}
    const record=await read();
    expect(record.confirmedAt).toBeTruthy();
    expect(record.statusAt).toEqual(record.confirmedAt);
    expect(record.overdue).toBe(true);
    expect((await dossiersFor(colleague,"index",id))[0]?.confirmedAt).toEqual(record.confirmedAt);
    expect((await pool.query("select count(*)::int n from audit_logs where entity_id=$1 and action='APPLICATION_FILING_CONFIRMED'",[id])).rows[0].n).toBe(1);
    const entries=await noticesFor(admin);
    expect(entries.filter(n=>n.ref===record.ref&&n.title==="Demande déposée")).toHaveLength(1);
    expect((await dossiersFor(other,"index",id))).toHaveLength(0);
    const history=await caseHistoryFor(admin,id);
    expect(history.steps.filter(s=>s.confirmedAt)).toHaveLength(1);
    await postCaseMessage(admin,id,(()=>{const data=new FormData();data.set("body","Tracking check");data.set("attempt",crypto.randomUUID());return data})());
    expect((await read()).statusAt).toEqual(record.statusAt);
    await changeApplicationStatus({applicationId:id,toStatusCode:"EMBASSY_SENT",actor:staff});
    const embassy=await read();
    expect(embassy.status).toBe("embassy");
    expect(embassy.confirmedAt).toBeNull();
    expect((await caseHistoryFor(admin,id)).steps.filter(s=>s.confirmedAt)).toHaveLength(1);
  });
});
