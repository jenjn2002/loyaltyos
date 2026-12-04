import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
const auditControl = vi.hoisted(() => ({ failAction: "" }));
vi.mock("../lib/audit.js", async (original) => {
  const actual = await original<typeof import("../lib/audit.js")>();
  return { ...actual, audit: async (...args: Parameters<typeof actual.audit>) => {
    if (auditControl.failAction === args[2]) throw new Error("Simulated audit write failure");
    return actual.audit(...args);
  } };
});
vi.mock("../lib/notifications-setup.js", () => ({ notificationsService: { sendTrigger: vi.fn().mockResolvedValue([]) } }));
vi.mock("../lib/member-notifications.js", () => ({ notifyCreditAdjustment: vi.fn().mockResolvedValue(undefined), notifyCreditExchangeDecision: vi.fn() }));
import { prisma } from "../db.js";
import { walletService } from "../lib/wallets.js";
import { creditsRoutes } from "../routes/credits.js";
import { rewardsRoutes } from "../routes/rewards.js";
import { LoyaltyError } from "../lib/errors.js";
import { stopBankCycleExpiryScheduler } from "../lib/bank-cycle-scheduler.js";

const enabled = process.env.PRODUCT_POLICY_DB === "1" && process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("Rule Book source compliance", () => {
  afterEach(() => { auditControl.failAction = ""; vi.useRealTimers(); stopBankCycleExpiryScheduler(); });
  afterAll(async () => { await prisma.$disconnect(); });
  async function fixture() {
    const program = await prisma.program.create({ data: { name: `Source compliance ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const p = pointTypes.find(t => t.code === "P")!, r = pointTypes.find(t => t.code === "R")!;
    const owner = await prisma.adminUser.create({ data: { programId: program.id, name: "Owner", email: `${randomUUID()}@example.test`, passwordHash: "test", role: "OWNER" } });
    const actor = { type: "ADMIN_USER", id: owner.id };
    const member = await prisma.member.create({ data: { programId: program.id } });
    const recipient = await prisma.member.create({ data: { programId: program.id } });
    await prisma.creditProgramPolicy.create({ data: { programId: program.id, timezone: "Asia/Ho_Chi_Minh", redemptionCycleMonths: 1, redemptionAnchorDate: "2026-01-01", receiptDayOfCycle: 1 } });
    await prisma.pointBankCycle.create({ data: { programId: program.id, pointTypeId: p.id, startsAt: new Date(Date.now()-1000), endsAt: new Date(Date.now()+86400000*30) } });
    await walletService.issueBank(program.id, { pointTypeId: p.id }, 1000, "Fund source compliance", actor, randomUUID());
    for (const type of [p,r]) await walletService.adjust(program.id, member.id, { pointTypeId: type.id }, 100, "Initial source test Seed", actor, randomUUID());
    const app = Fastify();
    app.setErrorHandler((err, _req, reply) => reply.status(err instanceof LoyaltyError ? err.httpStatus : 500).send({ error: { code: err instanceof LoyaltyError ? err.code : "INTERNAL_ERROR", message: err.message } }));
    app.addHook("preHandler", async req => { req.programId=program.id;req.memberId=member.id;req.adminId=owner.id;req.apiKeyScope="SERVER";req.actor={type:"MEMBER",id:member.id}; });
    await app.register(creditsRoutes); await app.register(rewardsRoutes);
    const balance = async (memberId=member.id,pointTypeId=r.id) => (await prisma.customPointWallet.findUnique({ where: { memberId_pointTypeId: { memberId,pointTypeId } } }))?.balance ?? 0;
    const reward = () => prisma.reward.create({ data: { programId:program.id,name:"Two-wallet reward",pointsCost:50,creditPrice:50,stock:2,pointPrices:{create:[p,r].map(t=>({programId:program.id,pointTypeId:t.id,amount:50}))} } });
    return { app,program,member,recipient,p,r,actor,balance,reward };
  }
  it("stores all Give wallet balances atomically and creates one audit on replay", async () => {
    const f=await fixture();try {
      const second=await prisma.member.create({data:{programId:f.program.id}});
      const payload={sourcePointTypeId:f.r.id,destinationPointTypeId:f.r.id,recipients:[{memberId:f.recipient.id,amount:5},{memberId:second.id,amount:10}],message:"Thanks for the team support"};
      const key=randomUUID();const send=()=>f.app.inject({method:"POST",url:"/credits/give",headers:{"idempotency-key":key},payload});
      expect((await send()).statusCode).toBe(201);expect((await send()).statusCode).toBe(200);
      const audits=await prisma.auditLog.findMany({where:{programId:f.program.id,action:"CREDIT_GIVE"}});
      expect(audits).toHaveLength(1);
      const rows=(audits[0]!.diff as {balances:{memberId:string;beforeBalance:number;afterBalance:number}[]}).balances;
      expect(rows).toHaveLength(4);
      expect(rows.filter(row=>row.memberId===f.member.id)).toEqual(expect.arrayContaining([
        expect.objectContaining({beforeBalance:100,afterBalance:95}),expect.objectContaining({beforeBalance:95,afterBalance:85}),
      ]));
      expect(await f.balance()).toBe(85);expect(await f.balance(f.recipient.id)).toBe(5);expect(await f.balance(second.id)).toBe(10);
    }finally{await f.app.close();}
  },30000);
  it("rolls Give back if required audit cannot be written and can safely retry afterwards", async () => {
    const f=await fixture();try {
      const key=randomUUID();const payload={sourcePointTypeId:f.r.id,destinationPointTypeId:f.r.id,recipients:[{memberId:f.recipient.id,amount:10}],message:"Thank you for helping"};
      const send=()=>f.app.inject({method:"POST",url:"/credits/give",headers:{"idempotency-key":key},payload});
      auditControl.failAction="CREDIT_GIVE";expect((await send()).statusCode).toBe(500);
      expect(await f.balance()).toBe(100);expect(await f.balance(f.recipient.id)).toBe(0);
      expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:{in:["GIVE_IN","GIVE_OUT"]}}})).toBe(0);
      auditControl.failAction="";expect((await send()).statusCode).toBe(201);
      expect(await f.balance()).toBe(90);expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("rejects changed Give message and category fields on replay before current category validation", async () => {
    const f=await fixture();try {
      const category=await prisma.creditCategory.create({data:{programId:f.program.id,name:"Original category"}});
      const key=randomUUID();
      const payload={sourcePointTypeId:f.r.id,destinationPointTypeId:f.r.id,recipients:[{memberId:f.recipient.id,amount:5,message:"Personal thanks"}],message:"Shared thanks",category:"Recognition",categoryId:category.id};
      const send=(body:typeof payload)=>f.app.inject({method:"POST",url:"/credits/give",headers:{"idempotency-key":key},payload:body});
      expect((await send(payload)).statusCode).toBe(201);
      await prisma.creditCategory.update({where:{id:category.id},data:{isActive:false}});
      const changedBodies=[
        {...payload,message:"Changed shared message"},
        {...payload,recipients:[{...payload.recipients[0]!,message:"Changed personal message"}]},
        {...payload,category:"Different category label"},
        {...payload,categoryId:`missing-${randomUUID()}`},
      ];
      for (const body of changedBodies) {
        const response=await send(body);
        expect(response.statusCode,response.body).toBe(409);
        expect(response.json().error.code).toBe("POINT_IDEMPOTENCY_CONFLICT");
      }
      expect((await send(payload)).statusCode).toBe(200);
      expect(await f.balance()).toBe(95);
      expect(await f.balance(f.recipient.id)).toBe(5);
    }finally{await f.app.close();}
  },30000);
  it("replays only exact Give suffixes when another valid key extends a generated subkey", async () => {
    const f=await fixture();try {
      const payload={sourcePointTypeId:f.r.id,destinationPointTypeId:f.r.id,recipients:[{memberId:f.recipient.id,amount:5}],message:"Thanks for helping"};
      const firstKey=randomUUID();
      const send=(key:string)=>f.app.inject({method:"POST",url:"/credits/give",headers:{"idempotency-key":key},payload});
      const first=await send(firstKey);expect(first.statusCode,first.body).toBe(201);
      const firstTransactions=first.json().data.transactions as {id:string}[];
      expect((await send(`${firstKey}:0:out`)).statusCode).toBe(201);
      const replay=await send(firstKey);
      expect(replay.statusCode,replay.body).toBe(200);
      expect(replay.json().data.idempotent).toBe(true);
      expect((replay.json().data.transactions as {id:string}[]).map((transaction)=>transaction.id)).toEqual(firstTransactions.map((transaction)=>transaction.id));
      expect(await f.balance()).toBe(90);
      expect(await f.balance(f.recipient.id)).toBe(10);
    }finally{await f.app.close();}
  },30000);
  it("records both redemption balances and replays the saved snapshots after further activity", async () => {
    const f=await fixture();try {
      const reward=await f.reward(),key=randomUUID(),payments=[{pointTypeId:f.p.id,amount:20},{pointTypeId:f.r.id,amount:30}];
      const first=await walletService.redeemReward(reward.id,f.member.id,f.program.id,payments,key);
      expect(first.transactions).toHaveLength(2);
      const audit=await prisma.auditLog.findMany({where:{programId:f.program.id,action:"CREDIT_REDEEM"}});
      expect(audit).toHaveLength(1);expect((audit[0]!.diff as {balances:unknown[]}).balances).toEqual(expect.arrayContaining([
        expect.objectContaining({pointTypeId:f.p.id,beforeBalance:100,afterBalance:80}),
        expect.objectContaining({pointTypeId:f.r.id,beforeBalance:100,afterBalance:70}),
      ]));
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},5,"Later independent Seed",f.actor,randomUUID());
      const replay=await walletService.redeemReward(reward.id,f.member.id,f.program.id,payments,key);
      expect(replay.idempotent).toBe(true);expect(replay.transactions).toEqual(expect.arrayContaining([
        expect.objectContaining({pointTypeId:f.p.id,balanceAfter:80}),expect.objectContaining({pointTypeId:f.r.id,balanceAfter:70}),
      ]));
      expect(await prisma.auditLog.count({where:{programId:f.program.id,action:"CREDIT_REDEEM"}})).toBe(1);
      expect(await f.balance(f.member.id,f.p.id)).toBe(85);
    }finally{await f.app.close();}
  },30000);
  it("rolls back redemption stock, both wallets and its record when audit fails", async () => {
    const f=await fixture();try {
      const reward=await f.reward(),key=randomUUID(),payments=[{pointTypeId:f.p.id,amount:20},{pointTypeId:f.r.id,amount:30}];
      auditControl.failAction="CREDIT_REDEEM";
      await expect(walletService.redeemReward(reward.id,f.member.id,f.program.id,payments,key)).rejects.toThrow("Simulated audit write failure");
      expect(await f.balance(f.member.id,f.p.id)).toBe(100);expect(await f.balance()).toBe(100);
      expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).stock).toBe(2);
      expect(await prisma.rewardRedemption.count({where:{rewardId:reward.id}})).toBe(0);
      auditControl.failAction="";
      await walletService.redeemReward(reward.id,f.member.id,f.program.id,payments,key);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("sends actual remaining days after delay, dedupes the warning threshold, and never sends older thresholds later", async () => {
    vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(new Date());
    const f=await fixture();try {
      const lot=await prisma.customPointLot.findFirstOrThrow({where:{programId:f.program.id,pointTypeId:f.p.id}});
      const now=Date.now();
      await prisma.pointTypeDefinition.update({where:{id:f.p.id},data:{expiryWarningDays:[30,7]}});
      await prisma.customPointLot.update({where:{id:lot.id},data:{expiresAt:new Date(now+10*86400000)}});
      const first=await walletService.expiringNotices(f.program.id);
      expect(first).toHaveLength(1);expect(first[0]).toMatchObject({days:10,warningDays:15});
      await walletService.markExpiryNoticeSent(lot.id,first[0]!.warningDays);
      expect(await walletService.expiringNotices(f.program.id)).toHaveLength(0);
      vi.setSystemTime(new Date(now+3*86400000));
      const next=await walletService.expiringNotices(f.program.id);expect(next[0]).toMatchObject({days:7,warningDays:7});
      await walletService.markExpiryNoticeSent(lot.id,next[0]!.warningDays);
      expect(await walletService.expiringNotices(f.program.id)).toHaveLength(0);
    }finally{await f.app.close();}
  },30000);
});
