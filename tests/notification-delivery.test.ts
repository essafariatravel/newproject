import { eq } from "drizzle-orm";
import { afterEach,expect,it,vi } from "vitest";
import { notifications,users } from "@/db/schema";
import { db } from "@/lib/db";
import { notifyUsers,staffUserIds } from "@/lib/notifications";
import * as email from "@/lib/transactional-email";
import { userByEmail } from "./helpers/fixtures";
import { suiteSetup } from "./helpers/global-state";

import * as delivery from "@/lib/notification-delivery";
const queued:(()=>Promise<void>)[]=[];
suiteSetup();
afterEach(()=>{queued.length=0;vi.restoreAllMocks();vi.unstubAllEnvs()});

it("filters mixed recipients before storing an alert and before external delivery",async()=>{
  const a=await userByEmail("a-admin@test.example"),b=await userByEmail("b-admin@test.example");
  const colleague=await userByEmail("a-user@test.example"),staff=await userByEmail("agent@test.example");
  vi.spyOn(delivery,"scheduleDelivery").mockImplementation(callback=>{queued.push(callback)});
  const send=vi.spyOn(email,"sendOperationalNotificationEmail").mockResolvedValue(true);
  const title="Synthetic case status";
  await notifyUsers([a.id,b.id,colleague.id,staff.id,a.id],{
    type:"STATUS_CHANGED",title,body:"Confidential",agencyId:a.agencyId,link:"/portal/applications",
  });
  const saved=await db.select().from(notifications).where(eq(notifications.title,title));
  expect(saved.map(n=>n.userId).sort()).toEqual([a.id,colleague.id].sort());
  expect(send).not.toHaveBeenCalled();
  expect(queued.length).toBeGreaterThan(0);
  await db.update(users).set({status:"SUSPENDED"}).where(eq(users.id,colleague.id));
  try{
    for(const callback of queued)await callback();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0].to).toBe(a.email);
  }finally{await db.update(users).set({status:"ACTIVE"}).where(eq(users.id,colleague.id))}
});

it("restricts top-up details and ledger links to the owning administrator",async()=>{
  const a=await userByEmail("a-admin@test.example"),user=await userByEmail("a-user@test.example");
  await notifyUsers([a.id,user.id],{type:"WALLET_TOPUP_DECIDED",title:"Synthetic transfer decision",
    body:"Private finance",agencyId:a.agencyId,link:"/portal/wallet"});
  const rows=await db.select().from(notifications).where(eq(notifications.title,"Synthetic transfer decision"));
  expect(rows.map(n=>n.userId)).toEqual([a.id]);
});

it("does not notify a non-interactive staff identity or an account awaiting activation",async()=>{
  const robot=await userByEmail("agent@test.example"),staff=await userByEmail("admin@test.example");
  vi.stubEnv("NON_INTERACTIVE_STAFF_IDS",robot.id);
  await db.update(users).set({activationPending:true}).where(eq(users.id,staff.id));
  try{
    const candidates=await staffUserIds();
    expect(candidates).not.toContain(robot.id);
    expect(candidates).not.toContain(staff.id);
    await notifyUsers([robot.id,staff.id],{type:"DOCUMENTS_REQUIRED",title:"Synthetic staff event",body:"Private",link:"/admin/documents"});
    expect(await db.select().from(notifications).where(eq(notifications.title,"Synthetic staff event"))).toEqual([]);
  }finally{await db.update(users).set({activationPending:false}).where(eq(users.id,staff.id))}
});
