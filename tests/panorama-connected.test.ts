import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { applicants, notifications, visaTypes, walletTransactions } from "@/db/schema";
import {
  changeApplicationStatus,
  createDraftApplication,
  getChecklist,
  recordApplicationDecision,
  submitApplication,
} from "@/lib/applications";
import { agencyNotificationTotals, listAgencyNotifications } from "@/lib/agency-notification-center";
import { db } from "@/lib/db";
import { requestDocumentReplacement } from "@/lib/document-requests";
import { uploadDocument } from "@/lib/documents";
import { agencyDocumentRegister, listWalletTransactions } from "@/lib/queries";
import { adjustWallet } from "@/lib/wallet";
import { userByEmail } from "./helpers/fixtures";
import { suiteSetup } from "./helpers/global-state";

suiteSetup();

function attachment(name: string) {
  const data = Buffer.from("%PDF-1.7 synthetic " + name);
  return { name: name + ".pdf", type: "application/pdf", size: data.length, data };
}

async function issuedCase(prefix: "a" | "b", name: string) {
  const owner = await userByEmail(prefix+"-admin@test.example");
  const staff = await userByEmail("admin@test.example");
  const agencyId = owner.agencyId!;
  const [visa] = await db.select().from(visaTypes).where(eq(visaTypes.code,"JP-BUS"));
  const app = await createDraftApplication({ agencyId, visaTypeId:visa!.id, createdBy:owner });
  await adjustWallet({ agencyId, amount:1000, reason:"Panorama integration fixture", actor:staff });
  await db.insert(applicants).values({applicationId:app.id, fullName:name, firstName:name, lastName:"Fixture", nationality:"DZ"});
  const required = (await getChecklist(app.id)).filter(row=>row.required);
  expect(required.length).toBeGreaterThan(0);
  for (const item of required) {
    await uploadDocument({applicationId:app.id, checklistItemId:item.id, actor:owner, file:attachment(prefix+"-initial")});
  }
  await submitApplication({ applicationId:app.id, actor:owner });
  await changeApplicationStatus({applicationId:app.id, toStatusCode:"DOCUMENTS_CHECKING", actor:staff});
  await changeApplicationStatus({applicationId:app.id, toStatusCode:"IN_PROCESS", actor:staff});
  return {owner, staff, agencyId, applicationId:app.id, checklistItemId:required[0]!.id, files:required.length};
}

describe("Connected Panorama keeps the agency boundary across all projections", () => {
  let a: Awaited<ReturnType<typeof issuedCase>>;
  let b: typeof a;

  beforeAll(async () => {
    a = await issuedCase("a","Nour Amina");
    b = await issuedCase("b","Sami Nadir");
  });

  it("limits documents, search and counts to active users in the owning agency", async () => {
    const query={page:1,q:"Sami Nadir"};
    expect(await agencyDocumentRegister(a.owner,query)).toMatchObject({total:0, rows:[], counts:{"":0, ACTION:0, DECISIONS:0}});
    const own=await agencyDocumentRegister(b.owner,{ ...query,page:999 });
    expect(own.total).toBe(b.files);
    expect(own.page).toBe(own.pageCount);
    expect(own.rows.every(row=>row.doc.applicationId===b.applicationId&&row.traveller==="Sami Nadir")).toBe(true);
    expect(await agencyDocumentRegister(await userByEmail("b-user@test.example"),{page:1,q:"b-initial.pdf"})).toMatchObject({total:b.files});
    await expect(agencyDocumentRegister(a.staff,query)).rejects.toThrow("Unavailable");
    await expect(agencyDocumentRegister({...b.owner,mustChangePassword:true},query)).rejects.toThrow("Unavailable");
    await expect(agencyDocumentRegister({...b.owner,userStatus:"SUSPENDED"},query)).rejects.toThrow("Unavailable");
  });

  it("counts just the latest version of an outstanding document and separates decisions", async () => {
    const {owner,staff,applicationId,checklistItemId} = a;
    const request=()=>requestDocumentReplacement({applicationId,checklistItemId,actor:staff,reason:"Please upload a clearer page."});
    const query={page:1,q:"Nour",status:"ACTION"};
    await request();
    const first=await agencyDocumentRegister(owner,query);
    expect(first.total).toBe(1);
    expect(first.rows[0]?.doc).toMatchObject({version:1,status:"RESUBMISSION_REQUIRED"});
    await uploadDocument({applicationId,checklistItemId,actor:owner,file:attachment("replacement")});
    expect((await agencyDocumentRegister(owner,query)).counts.ACTION).toBe(0);
    await request();
    const next=await agencyDocumentRegister(owner,query);
    expect(next.total).toBe(1);
    expect(next.rows[0]?.doc).toMatchObject({version:2,originalFilename:"replacement.pdf"});
    await recordApplicationDecision({applicationId,outcome:"REJECTED",actor:staff,file:attachment("decision")});
    const decisions=await agencyDocumentRegister(owner,{...query,status:"DECISIONS"});
    expect(decisions.counts).toMatchObject({ACTION:0,DECISIONS:1});
    expect(decisions.rows[0]?.code).toBe("DECISION_REFUSAL_LETTER");
    expect((await agencyDocumentRegister(b.owner,{page:1,q:"",status:"DECISIONS"})).rows).toEqual([]);
  });

  it("shows names only in the authorised agency ledger and orders by signed amounts", async () => {
    const {agencyId,owner:agencyViewer}=a;
    const ledger=await listWalletTransactions({agencyId,agencyViewer,order:"amountAsc"});
    expect(ledger.rows[0]).toMatchObject({traveller:"Nour Amina",tx:{applicationId:a.applicationId},destinationIso:"JP"});
    expect(ledger.rows.every(({tx})=>tx.agencyId===agencyId)).toBe(true);
    const reverse=await listWalletTransactions({agencyId,agencyViewer,order:"amountDesc"});
    expect(reverse.rows.at(-1)?.tx.id).toBe(ledger.rows[0]!.tx.id);
    const exported=await listWalletTransactions({agencyId});
    expect(exported.rows.every(row=>row.traveller===null&&row.destination===null&&row.destinationIso===null)).toBe(true);
    for (const viewer of [b.owner,await userByEmail("a-user@test.example"),{...agencyViewer,mustChangePassword:true}]) {
      await expect(listWalletTransactions({agencyId,agencyViewer:viewer})).rejects.toThrow("Unavailable");
    }
    await expect(listWalletTransactions({agencyViewer})).rejects.toThrow("Unavailable");
  });

  it("orders a group posted at one instant by the ledger sequence on every page", async () => {
    const { agencyId, owner: agencyViewer } = a;
    const q = "Group sequence fixture";
    const shared = { agencyId, amount: "1.00", reason: q, currency: "DZD", createdAt: new Date(), type: "DEBIT" };
    // Deliberately invert UUID order. The database trigger assigns the WLT references.
    const [first, second] = await db.insert(walletTransactions).values([
      { ...shared, id: "faaaaaaa-0000-4000-8000-000000000001", balanceBefore: "12.00", balanceAfter: "11.00" },
      { ...shared, id: "0aaaaaaa-0000-4000-8000-000000000002", balanceBefore: "11.00", balanceAfter: "10.00" },
    ]).returning();
    expect(first!.reference < second!.reference).toBe(true);
    const filters = { agencyId, agencyViewer, q, pageSize: 1 };
    const newest = await listWalletTransactions(filters);
    const previous = await listWalletTransactions({ ...filters, page: 2 });
    const oldest = await listWalletTransactions({ ...filters, order: "oldest" });
    expect(newest.rows[0]!.tx.id).toBe(second!.id);
    expect(previous.rows[0]!.tx.id).toBe(first!.id);
    expect(newest.rows[0]!.tx.balanceBefore).toBe(previous.rows[0]!.tx.balanceAfter);
    expect(oldest.rows[0]!.tx.id).toBe(first!.id);
  });

  it("uses identical recipient and case checks for category totals, events and grouped notifications", async () => {
    const {agencyId,owner:{id:userId},applicationId}=a;
    const prior=await agencyNotificationTotals(userId,agencyId);
    const event={userId,agencyId,applicationId,title:"Test",body:"Synthetic",type:"DOCUMENT_ACCEPTED"};
    await db.insert(notifications).values([
      event,
      {...event,readAt:new Date(),type:"MESSAGE_POSTED"},
      {...event,applicationId:null,type:"TRAVELLER_PASSPORT_RENEWAL"},
      {...event,agencyId:b.agencyId,body:"wrong-tenant"},
      {...event,applicationId:b.applicationId,body:"wrong-case"},
      {...event,userId:b.owner.id,body:"wrong-recipient"},
    ]);
    const after=await agencyNotificationTotals(userId,agencyId);
    expect(after).toMatchObject({all:prior.all+3,unread:prior.unread+2,documents:prior.documents+1,
      messages:prior.messages+1,travellers:prior.travellers+1,applications:prior.applications});
    expect((await agencyNotificationTotals(userId,b.agencyId)).all).toBe(0);
    for (const category of ["documents","messages","applications","travellers","wallet","all"] as const) {
      const rows=await listAgencyNotifications(userId,100,category,{agencyId,detail:true,financial:true});
      expect(rows).toHaveLength(after[category]);
      expect(rows.some(row=>row.body.startsWith("wrong-"))).toBe(false);
    }
    const groups=await listAgencyNotifications(userId,16,"all",{agencyId,groupPage:{page:1,size:16}});
    expect(groups.some(row=>row.body.startsWith("wrong-"))).toBe(false);
    expect(await listAgencyNotifications(userId,10,"all",{agencyId:b.agencyId})).toEqual([]);
  });
});
