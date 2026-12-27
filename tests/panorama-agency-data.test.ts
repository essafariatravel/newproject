import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { applicants, visaTypes } from "@/db/schema";
import { db } from "@/lib/db";
import { createDraftApplication, getChecklist, submitApplication } from "@/lib/applications";
import { uploadDocument } from "@/lib/documents";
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
});
