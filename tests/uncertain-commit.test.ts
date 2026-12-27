import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {eq,sql} from "drizzle-orm";
import {suiteSetup} from "./helpers/global-state";
import {resetData} from "./helpers/pg";
import {registrationData,registrationPdf,seedFixtures,userByEmail} from "./helpers/fixtures";
import {setAgencyLogo} from "@/lib/branding";
import * as storage from "@/lib/storage";
import * as settings from "@/lib/storage-config";
import {db} from "@/lib/db";
import {agencies,agencyRegistrationDocuments,applications,documentBlobs,documents,walletTopupRequests} from "@/db/schema";
import {createDraftApplication,recordApplicationDecision} from "@/lib/applications";
import {uploadDocument} from "@/lib/documents";
import {submitAgencyRegistration} from "@/lib/registrations";
import {createTopupRequest,topupReceipt} from "@/lib/topup";

suiteSetup();
beforeEach(async()=>{await resetData();await seedFixtures();});
afterEach(()=>vi.restoreAllMocks());
const data=Buffer.from("%PDF-1.4\n% Synthetic local receipt\n%%EOF");
const file={name:"test.pdf",type:"application/pdf",size:data.length,data};

// Keep the PostgreSQL transaction and the actual blob store. Lose only the
// driver's acknowledgement once a new reference is visible to a second read.
function disconnectAfterCommit(){
  const transaction=db.transaction.bind(db);
  const failure=Object.assign(new Error("Synthetic commit reply lost"),{code:"ECONNRESET"});
  let interrupted=false;
  vi.spyOn(db,"transaction").mockImplementation(async (fn,config)=>{
    const result=await transaction(fn,config);
    if(!interrupted){
      const res=await db.execute(sql`select exists(select 1 from documents) or
        exists(select 1 from agency_registration_documents) or exists(select 1 from wallet_topup_requests) or
        exists(select 1 from agencies where logo_key is not null) as committed`);
      if(res.rows[0]?.committed){interrupted=true;throw failure;}
    }
    return result;
  });
  return failure;
}
async function expectBytes(key:string,expected:Buffer){
  const [blob]=await db.select().from(documentBlobs).where(eq(documentBlobs.key,key));
  expect(blob?.data).toEqual(expected);
}
it("keeps the exact proof of a committed transfer after a lost COMMIT reply",async()=>{
  const actor=await userByEmail("a-admin@test.example");
  const idempotencyKey=crypto.randomUUID();
  const input={actor,agencyId:actor.agencyId!,idempotencyKey,amount:100,proof:file};
  const lost=disconnectAfterCommit();
  await expect(createTopupRequest(input)).rejects.toBe(lost);
  const [row]=await db.select().from(walletTopupRequests);
  expect(await topupReceipt(actor,idempotencyKey)).toBe(row!.reference);
  expect((await createTopupRequest(input)).id).toBe(row!.id);
  await expectBytes(row!.proofStorageKey!,data);
});
it("keeps registration documents referenced by a committed application",async()=>{
  const attachment=registrationPdf(),lost=disconnectAfterCommit();
  await expect(submitAgencyRegistration({data:registrationData(),files:[attachment],ipAddress:"192.0.2.10"})).rejects.toBe(lost);
  const [row]=await db.select().from(agencyRegistrationDocuments);
  await expectBytes(row!.storageKey,attachment.data);
});
it.each(["agency upload","staff decision"])("keeps committed bytes after a lost reply for %s",async mode=>{
  const actor=await userByEmail("a-admin@test.example"),staff=await userByEmail("admin@test.example");
  const visa=await db.execute(sql`select id from visa_types where code='FR-SCH-TOUR'`);
  const app=await createDraftApplication({agencyId:actor.agencyId!,visaTypeId:String(visa.rows[0]!.id),createdBy:staff});
  if(mode==="staff decision"){
    const state=await db.execute(sql`select id from statuses where code='IN_PROCESS'`);
    await db.update(applications).set({statusId:String(state.rows[0]!.id),submittedAt:new Date()}).where(eq(applications.id,app.id));
    const lost=disconnectAfterCommit();
    await expect(recordApplicationDecision({applicationId:app.id,actor:staff,outcome:"APPROVED",file})).rejects.toBe(lost);
  }else{
    const item=await db.execute(sql`select id from checklist_items where application_id=${app.id} order by sort_order limit 1`);
    const lost=disconnectAfterCommit();
    await expect(uploadDocument({applicationId:app.id,actor,file,checklistItemId:String(item.rows[0]!.id)})).rejects.toBe(lost);
  }
  const [doc]=await db.select().from(documents).where(eq(documents.applicationId,app.id));
  await expectBytes(doc!.storageKey,data);
});
it("keeps an externally stored agency logo referenced when the acknowledgement is lost",async()=>{
  const actor=await userByEmail("a-admin@test.example");
  const image=Buffer.from("89504e470d0a1a0a","hex");
  const objects=new Map<string,Buffer>();
  vi.spyOn(storage,"storageProvider").mockReturnValue({
    put:async (key,bytes)=>{objects.set(key,bytes);},
    get:async key=>({data:objects.get(key)!,mimeType:"image/png"}),
    delete:async key=>{objects.delete(key);},
  });
  vi.spyOn(settings,"configuredStorageProvider").mockReturnValue("supabase");
  const lost=disconnectAfterCommit();
  await expect(setAgencyLogo(actor.agencyId!,{data:image,mimeType:"image/png"},actor)).rejects.toBe(lost);
  const [row]=await db.select().from(agencies).where(eq(agencies.id,actor.agencyId!));
  expect(objects.get(row!.logoKey!)).toEqual(image);
});
