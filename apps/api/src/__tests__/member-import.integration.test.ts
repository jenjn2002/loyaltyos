import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("../lib/member-notifications.js", () => ({ notifyCreditAdjustment: vi.fn() }));
vi.mock("../lib/occasion-issuance.js", () => ({ issueOnboardingForMember: vi.fn().mockResolvedValue(undefined) }));

import { prisma } from "../db.js";
import { walletService } from "../lib/wallets.js";
import { adminCreditUsersRoutes } from "../routes/admin/credit-users.js";

const enabled = process.env.PRODUCT_POLICY_DB === "1" && process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("member target balance import", () => {
  afterAll(async () => { await prisma.$disconnect(); });

  async function fixture() {
    const program = await prisma.program.create({ data: { name: `Import ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const p = pointTypes.find((type) => type.code === "P")!;
    const r = pointTypes.find((type) => type.code === "R")!;
    const member = await prisma.member.create({ data: { programId: program.id, email: `${randomUUID()}@example.test` } });
    const recipient = await prisma.member.create({ data: { programId: program.id } });
    const admin = await prisma.adminUser.create({ data: { programId: program.id, email: `${randomUUID()}@example.test`, name: "Import test admin", role: "OWNER", passwordHash: "test-only" } });
    const actor = { type: "ADMIN_USER", id: admin.id };
    await prisma.pointBankCycle.create({ data: { programId: program.id, pointTypeId: p.id, startsAt: new Date(Date.now()-1000), endsAt: new Date(Date.now()+86400000) } });
    await walletService.issueBank(program.id, { pointTypeId: p.id }, 1000, "Fund import test", actor, randomUUID());
    await walletService.adjust(program.id, member.id, { pointTypeId: r.id }, 100, "Recognition award", actor, randomUUID());
    const app = Fastify();
    app.addHook("preHandler", async (request) => {
      request.programId = program.id;
      request.apiKeyScope = "SERVER";
      request.adminId = admin.id;
      request.actor = actor;
    });
    await app.register(adminCreditUsersRoutes);
    const importing = (row: Record<string, unknown>) => app.inject({ method: "POST", url: "/admin/members/bulk", payload: { rows: [{ memberId: member.id, ...row }] } });
    const balance = async () => (await prisma.customPointWallet.findUniqueOrThrow({ where: { memberId_pointTypeId: { memberId: member.id, pointTypeId: r.id } } })).balance;
    return { app, program, p, r, member, recipient, actor, importing, balance };
  }
  it.each([0,100,150])("rejects removed target balance %s without touching points",async target=>{
    const f=await fixture();try{
      const bank=(await walletService.banks(f.program.id))[0]!.balance;
      const result=await f.importing({balance_R:target,firstName:"Not applied"});
      expect(result.json().data).toMatchObject({successRows:0,failedRows:1});
      expect(await f.balance()).toBe(100);expect((await walletService.banks(f.program.id))[0]!.balance).toBe(bank);
      expect((await prisma.member.findUniqueOrThrow({where:{id:f.member.id}})).firstName).toBeNull();
    }finally{await f.app.close();}
  },30000);
  it("updates profile fields without changing wallets and still clears wallets on offboarding",async()=>{
    const f=await fixture();try{
      expect((await f.importing({firstName:"An"})).json().data.successRows).toBe(1);expect(await f.balance()).toBe(100);
      const bank=(await walletService.banks(f.program.id))[0]!.balance;
      expect((await f.importing({status:"INACTIVE"})).json().data.successRows).toBe(1);
      expect(await f.balance()).toBe(0);expect((await walletService.banks(f.program.id))[0]!.balance).toBe(bank);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
});
