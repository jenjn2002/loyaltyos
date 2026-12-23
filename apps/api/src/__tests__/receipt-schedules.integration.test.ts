import Fastify from "fastify";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../lib/member-notifications.js", () => ({
  notifyCreditAdjustment: vi.fn(),
  notifyCreditExchangeDecision: vi.fn(),
}));
vi.mock("../lib/notifications-setup.js", () => ({
  notificationsService: { sendTrigger: vi.fn() },
}));
vi.mock("../lib/occasion-issuance.js", () => ({ issueOnboardingForMember: vi.fn() }));
import { prisma } from "../db.js";
import { walletService } from "../lib/wallets.js";
import { companyCalendarDate, programBook, redemptionSchedule } from "../lib/program-book.js";
import { rewardReceiptScheduleRoutes } from "../routes/admin/reward-receipt-schedules.js";
import { rewardsRoutes } from "../routes/rewards.js";
import { errorHandler } from "../lib/error-handler.js";
import * as auditModule from "../lib/audit.js";
import { CouponsService } from "@loyaltyos/coupons";
const enabled =
  process.env.PRODUCT_POLICY_DB === "1" &&
  process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("receipt schedule decisions and refunds", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });
  afterEach(() => vi.useRealTimers());
  async function fixture() {
    const program = await prisma.program.create({ data: { name: `Receipt ${randomUUID()}` } }),
      { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id),
      p = pointTypes.find((t) => t.code === "P")!,
      r = pointTypes.find((t) => t.code === "R")!;
    const admin = await prisma.adminUser.create({
        data: {
          programId: program.id,
          email: `${randomUUID()}@example.test`,
          name: "Receipt Owner",
          role: "OWNER",
          passwordHash: "fixture",
        },
      }),
      member = await prisma.member.create({
        data: { programId: program.id, email: `${randomUUID()}@example.test` },
      }),
      actor = { type: "ADMIN_USER", id: admin.id };
    await prisma.pointBankCycle.create({
      data: {
        programId: program.id,
        pointTypeId: p.id,
        startsAt: new Date(Date.now() - 1000),
        endsAt: new Date(Date.now() + 365 * 86400000),
      },
    });
    await walletService.issueBank(
      program.id,
      { pointTypeId: p.id },
      1000,
      "Receipt fixture fund",
      actor,
      randomUUID(),
    );
    const early = new Date(Date.now() + 2 * 86400000),
      late = new Date(Date.now() + 90 * 86400000);
    await walletService.adjust(
      program.id,
      member.id,
      { pointTypeId: p.id },
      30,
      "First P batch",
      actor,
      randomUUID(),
      early,
    );
    await walletService.adjust(
      program.id,
      member.id,
      { pointTypeId: p.id },
      40,
      "Second P batch",
      actor,
      randomUUID(),
      late,
    );
    await walletService.adjust(
      program.id,
      member.id,
      { pointTypeId: r.id },
      60,
      "R batch",
      actor,
      randomUUID(),
    );
    const app = Fastify();
    app.setErrorHandler(errorHandler);
    app.addHook("preHandler", async (req) => {
      req.programId = program.id;
      req.adminId = admin.id;
      req.memberId = member.id;
      req.actor = actor;
      req.apiKeyScope = "SERVER";
    });
    await app.register(rewardReceiptScheduleRoutes);
    await app.register(rewardsRoutes);
    const send = (url: string, payload: unknown) => app.inject({ method: "POST", url, payload });
    const date = companyCalendarDate(new Date(Date.now() + 30 * 86400000));
    const create = async (repeat = 3) => {
      const response = await send("/admin/reward-receipt-schedules", {
        firstReceiptDate: date,
        repeatIntervalMonths: repeat,
        requestKey: randomUUID(),
      });
      expect(response.statusCode, response.body).toBe(201);
      return response.json().data;
    };
    const reward = async (voucher = false) =>
      prisma.reward.create({
        data: {
          programId: program.id,
          name: "Receipt gift",
          rewardType: voucher ? "VOUCHER" : "PHYSICAL",
          voucherCodesEnabled: voucher,
          creditPrice: 70,
          pointsCost: 70,
          stock: 2,
          pointPrices: {
            create: [p, r].map((pt) => ({ programId: program.id, pointTypeId: pt.id, amount: 70 })),
          },
        },
      });
    const redeem = async (voucher = false) => {
      const item = await reward(voucher);
      if (voucher)
        await prisma.coupon.create({
          data: {
            programId: program.id,
            rewardId: item.id,
            code: randomUUID(),
            mode: "INDIVIDUAL",
            discountType: "FIXED",
            discountValue: 10,
            maxUses: 1,
            maxUsesPerMember: 1,
          },
        });
      return walletService.redeemReward(
        item.id,
        member.id,
        program.id,
        [
          { pointTypeId: p.id, amount: 50 },
          { pointTypeId: r.id, amount: 20 },
        ],
        randomUUID(),
      );
    };
    const balances = async () =>
      Object.fromEntries(
        (await walletService.memberWallets(member.id, program.id)).map((w) => [w.code, w.balance]),
      );
    return {
      program,
      p,
      r,
      admin,
      member,
      actor,
      app,
      send,
      date,
      create,
      redeem,
      balances,
      early,
      late,
    };
  }
  it("saves ordinal cycle months and end-date-only schedules with immutable request replay",async()=>{
    const f=await fixture();try{
      const requestKey=randomUUID(),body={startsOn:"2099-01-01",repeatIntervalMonths:3,receiptMonth:3,receiptDay:25,requestKey};
      const created=await f.send("/admin/reward-receipt-schedules",body);expect(created.statusCode,created.body).toBe(201);expect(created.json().data).toMatchObject({startsOn:"2099-01-01",firstReceiptDate:"2099-03-25",receiptMonth:3,receiptDay:25});
      expect(created.json().data.nextDates.slice(0,3)).toEqual(["2099-03-25","2099-06-25","2099-09-25"]);
      expect((await f.send("/admin/reward-receipt-schedules",body)).json().data.id).toBe(created.json().data.id);
      expect((await f.send("/admin/reward-receipt-schedules",{...body,startsOn:"2099-01-02"})).statusCode).toBe(409);
      await expect(f.redeem()).rejects.toMatchObject({code:"REDEMPTION_CYCLE_NOT_STARTED"});
      await f.send(`/admin/reward-receipt-schedules/${created.json().data.id}/stop`,{reason:"Replace receipt setup"});
      const once=await f.send("/admin/reward-receipt-schedules",{startsOn:"2099-12-01",endsOn:"2099-12-31",repeatIntervalMonths:0,requestKey:randomUUID()});expect(once.statusCode,once.body).toBe(201);expect(once.json().data).toMatchObject({firstReceiptDate:"2099-12-31",endsOn:"2099-12-31",receiptMonth:null,receiptDay:null});
    }finally{await f.app.close();}
  });
  it("opens a cycle from its start and preserves its assigned receipt after stopping",async()=>{
    const f=await fixture();try{
      const startsOn=companyCalendarDate().slice(0,8)+"01";
      const created=await f.send("/admin/reward-receipt-schedules",{startsOn,repeatIntervalMonths:3,receiptMonth:3,receiptDay:25,requestKey:randomUUID()});expect(created.statusCode,created.body).toBe(201);
      const schedule=created.json().data,issued=await f.redeem();expect(issued.redemption.receiptScheduleId).toBe(schedule.id);expect(companyCalendarDate(issued.redemption.receiptAt!)).toBe(schedule.nextDates[0]);
      await f.send(`/admin/reward-receipt-schedules/${schedule.id}/stop`,{reason:"Review receipt program"});
      const saved=await prisma.rewardRedemption.findUniqueOrThrow({where:{id:issued.redemption.id}});expect(saved.receiptAt!.toISOString()).toBe(issued.redemption.receiptAt!.toISOString());
      expect((await f.send(`/members/me/reward-redemptions/${saved.id}/use`,{})).statusCode).toBe(409);
    }finally{await f.app.close();}
  });
  it("rejects out-of-range receipt months/days, reversed periods and conflicting schedule modes",async()=>{
    const f=await fixture();try{
      const base={startsOn:"2099-01-15",repeatIntervalMonths:3,receiptMonth:1,receiptDay:25,requestKey:randomUUID()};
      for(const payload of [{...base,receiptMonth:4},{...base,receiptDay:10},{...base,receiptDay:32},{...base,endsOn:"2099-03-31"},{...base,firstReceiptDate:"2099-03-25"},{startsOn:"2099-12-31",endsOn:"2099-12-01",repeatIntervalMonths:0,requestKey:randomUUID()},{startsOn:"2099-12-01",repeatIntervalMonths:0,requestKey:randomUUID()}]){
        const response=await f.send("/admin/reward-receipt-schedules",payload);expect(response.statusCode,response.body).toBe(400);
      }
      expect(await prisma.rewardReceiptSchedule.count({where:{programId:f.program.id}})).toBe(0);
    }finally{await f.app.close();}
  });
  it("creates once, rejects concurrent active schedules, stops once and keeps the promised receipt date", async () => {
    const f = await fixture();
    try {
      const schedule = await f.create(),
        issued = await f.redeem();
      expect(issued.redemption.receiptScheduleId).toBe(schedule.id);
      expect(issued.redemption.receiptAt).not.toBeNull();
      const before = issued.redemption.receiptAt!.toISOString();
      const key = schedule.requestKey;
      expect(
        (
          await f.send("/admin/reward-receipt-schedules", {
            firstReceiptDate: f.date,
            repeatIntervalMonths: 3,
            requestKey: key,
          })
        ).json().data.id,
      ).toBe(schedule.id);
      expect(
        (
          await f.send("/admin/reward-receipt-schedules", {
            firstReceiptDate: f.date,
            repeatIntervalMonths: 1,
            requestKey: randomUUID(),
          })
        ).statusCode,
      ).toBe(409);
      const stop = () =>
        f.send(`/admin/reward-receipt-schedules/${schedule.id}/stop`, {
          reason: "Pause receipt program",
        });
      expect((await stop()).statusCode).toBe(200);
      expect((await stop()).statusCode).toBe(200);
      expect(
        (
          await prisma.rewardRedemption.findUniqueOrThrow({ where: { id: issued.redemption.id } })
        ).receiptAt!.toISOString(),
      ).toBe(before);
      expect(redemptionSchedule(await programBook(prisma, f.program.id)).configured).toBe(false);
      expect(
        (await f.send(`/members/me/reward-redemptions/${issued.redemption.id}/use`, {})).statusCode,
      ).toBe(409);
      await f.create(1);
      expect(
        (await f.send(`/members/me/reward-redemptions/${issued.redemption.id}/use`, {})).statusCode,
      ).toBe(409);
      expect(
        await prisma.auditLog.count({
          where: {
            programId: f.program.id,
            entityType: "reward_receipt_schedule",
            entityId: schedule.id,
          },
        }),
      ).toBe(2);
    } finally {
      await f.app.close();
    }
  });
  it("refunds split wallets once, keeps unexpired P dates and requires a new date only for expired P", async () => {
    const f = await fixture();
    try {
      const schedule = await f.create(),
        issued = await f.redeem(),
        bank = (await walletService.banks(f.program.id))[0]!.balance;
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(Date.now() + 3 * 86400000));
      await f.send(`/admin/reward-receipt-schedules/${schedule.id}/stop`, {
        reason: "Cancel award cycle",
      });
      const list = (
        await f.app.inject({
          method: "GET",
          url: `/admin/reward-receipt-schedules/${schedule.id}/redemptions`,
        })
      ).json().data;
      const lots = list.items[0].refundLots;
      expect(lots.filter((l: any) => l.needsNewExpiry)).toHaveLength(1);
      expect(lots.filter((l: any) => l.needsNewExpiry)[0]).toMatchObject({ code: "P", amount: 30 });
      const path = `/admin/reward-receipt-schedules/${schedule.id}/redemptions/${issued.redemption.id}/cancel`;
      expect((await f.send(path, { reason: "Cancel and reimburse" })).statusCode).toBe(400);
      expect(await f.balances()).toMatchObject({ P: 20, R: 40 });
      const expired = lots.find((l: any) => l.needsNewExpiry),
        future = lots.find((l: any) => l.code === "P" && !l.needsNewExpiry);
      const expiresOn = companyCalendarDate(new Date(Date.now() + 60 * 86400000));
      expect(
        (
          await f.send(path, {
            reason: "Cancel and reimburse",
            expiryOverrides: [{ key: future.key, expiresOn }],
          })
        ).statusCode,
      ).toBe(400);
      const payload = {
        reason: "Cancel and reimburse",
        expiryOverrides: [{ key: expired.key, expiresOn }],
      };
      const results = await Promise.all([f.send(path, payload), f.send(path, payload)]);
      expect(results.map((result) => result.statusCode)).toEqual([200, 200]);
      expect(await f.balances()).toMatchObject({ P: 70, R: 60 });
      expect((await walletService.banks(f.program.id))[0]!.balance).toBe(bank);
      const refunds = await prisma.customPointTransaction.findMany({
        where: { programId: f.program.id, source: "admin:reward-cancel" },
      });
      expect(refunds).toHaveLength(2);
      const refundLots = await prisma.customPointLot.findMany({
        where: { grantTransactionId: { in: refunds.map((row) => row.id) } },
      });
      expect(
        refundLots
          .find((row) => row.pointTypeId === f.p.id && row.originalAmount === 20)
          ?.expiresAt!.toISOString(),
      ).toBe(f.late.toISOString());
      expect(refundLots.find((row) => row.pointTypeId === f.r.id)?.expiresAt).toBeNull();
      const newExpiry = refundLots.find(
        (row) => row.pointTypeId === f.p.id && row.originalAmount === 30,
      )!.expiresAt!;
      expect(companyCalendarDate(newExpiry)).toBe(expiresOn);
      expect(newExpiry.toISOString()).toContain("T16:59:59.999Z");
      expect(
        (await prisma.reward.findUniqueOrThrow({ where: { id: issued.redemption.rewardId } }))
          .stock,
      ).toBe(2);
      expect(
        await prisma.auditLog.count({
          where: {
            programId: f.program.id,
            entityType: "reward_redemption",
            entityId: issued.redemption.id,
            action: "CREDIT_ADJUSTMENT",
          },
        }),
      ).toBe(1);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    } finally {
      await f.app.close();
    }
  }, 30000);
  it("continues an unused voucher on its original date, blocks direct Coupon use until decided and refuses refund after Use", async () => {
    const f = await fixture();
    try {
      const schedule = await f.create(),
        issued = await f.redeem(true);
      await f.send(`/admin/reward-receipt-schedules/${schedule.id}/stop`, {
        reason: "Review receipt cycle",
      });
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(issued.redemption.receiptAt!.getTime() + 1000));
      const coupon = await prisma.coupon.findFirstOrThrow({
          where: { assignedRedemptionId: issued.redemption.id },
        }),
        service = new CouponsService(prisma);
      expect(
        (await service.validate(coupon.code, { programId: f.program.id, memberId: f.member.id }))
          .valid,
      ).toBe(false);
      const path = `/admin/reward-receipt-schedules/${schedule.id}/redemptions/${issued.redemption.id}`;
      expect((await f.send(`${path}/continue`, { reason: "Proceed as promised" })).statusCode).toBe(
        200,
      );
      expect((await f.send(`${path}/continue`, { reason: "Proceed as promised" })).statusCode).toBe(
        200,
      );
      expect(
        (await f.send(`/members/me/reward-redemptions/${issued.redemption.id}/use`, {})).statusCode,
      ).toBe(200);
      expect((await f.send(`${path}/cancel`, { reason: "Late refund request" })).statusCode).toBe(
        409,
      );
      expect(
        await prisma.customPointTransaction.count({
          where: { programId: f.program.id, source: "admin:reward-cancel" },
        }),
      ).toBe(0);
    } finally {
      await f.app.close();
    }
  });
  it("serializes Use against cancellation so exactly one outcome wins", async () => {
    const f = await fixture();
    try {
      const schedule = await f.create(),
        issued = await f.redeem();
      await f.send(`/admin/reward-receipt-schedules/${schedule.id}/stop`, {
        reason: "Review receipt cycle",
      });
      const path = `/admin/reward-receipt-schedules/${schedule.id}/redemptions/${issued.redemption.id}`;
      await f.send(`${path}/continue`, { reason: "Proceed as promised" });
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(issued.redemption.receiptAt!.getTime() + 1000));
      const rows = (
        await f.app.inject({
          method: "GET",
          url: `/admin/reward-receipt-schedules/${schedule.id}/redemptions`,
        })
      ).json().data.items;
      const expiryOverrides = rows[0].refundLots
        .filter((lot: any) => lot.needsNewExpiry)
        .map((lot: any) => ({ key: lot.key, expiresOn: "2099-12-31" }));
      const results = await Promise.all([
        f.send(`/members/me/reward-redemptions/${issued.redemption.id}/use`, {}),
        f.send(`${path}/cancel`, { reason: "Reverse before delivery", expiryOverrides }),
      ]);
      expect(results.filter((result) => result.statusCode === 200)).toHaveLength(1);
      expect(results.filter((result) => result.statusCode === 409)).toHaveLength(1);
      const row = await prisma.rewardRedemption.findUniqueOrThrow({
        where: { id: issued.redemption.id },
      });
      const refunds = await prisma.customPointTransaction.count({
        where: { programId: f.program.id, source: "admin:reward-cancel" },
      });
      expect(refunds).toBe(row.fulfillmentStatus === "CANCELLED" ? 2 : 0);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    } finally {
      await f.app.close();
    }
  });
  it("requires both refund permissions while allowing a delegated reward manager to continue", async () => {
    const f = await fixture();
    try {
      const schedule = await f.create(),
        issued = await f.redeem();
      await f.send(`/admin/reward-receipt-schedules/${schedule.id}/stop`, {
        reason: "Review receipt cycle",
      });
      const role = `CUSTOM_${randomUUID()}`;
      await prisma.adminRoleDefinition.create({
        data: { programId: f.program.id, role, label: "Receipt operator" },
      });
      await prisma.adminRolePermission.createMany({
        data: ["point_type.view", "reward.view", "reward.manage"].map((capability) => ({
          programId: f.program.id,
          role,
          capability,
          allowed: true,
        })),
      });
      await prisma.adminUser.update({ where: { id: f.admin.id }, data: { role } });
      const path = `/admin/reward-receipt-schedules/${schedule.id}/redemptions/${issued.redemption.id}`;
      expect((await f.send(`${path}/cancel`, { reason: "Cancel and reimburse" })).statusCode).toBe(
        403,
      );
      expect((await f.send(`${path}/continue`, { reason: "Proceed as promised" })).statusCode).toBe(
        200,
      );
      await prisma.adminRolePermission.create({
        data: { programId: f.program.id, role, capability: "wallet.adjust", allowed: true },
      });
      expect((await f.send(`${path}/cancel`, { reason: "Cancel and reimburse" })).statusCode).toBe(
        200,
      );
      expect(await f.balances()).toMatchObject({ P: 70, R: 60 });
    } finally {
      await f.app.close();
    }
  });
  it("backfills legacy schedules without changing receipt, payment or balance snapshots", async () => {
    const f = await fixture();
    try {
      await prisma.creditProgramPolicy.create({
        data: {
          programId: f.program.id,
          redemptionCycleMonths: 3,
          redemptionAnchorDate: "2026-01-01",
          receiptDayOfCycle: 25,
        },
      });
      const issued = await f.redeem();
      expect(issued.redemption.receiptScheduleId).toBeNull();
      const before = issued.redemption.receiptAt!.toISOString();
      const sql = readFileSync(
        new URL(
          "../../prisma/migrations/20261224100000_reward_receipt_schedules/migration.sql",
          import.meta.url,
        ),
        "utf8",
      );
      for (const statement of sql
        .slice(sql.indexOf('INSERT INTO "RewardReceiptSchedule"'))
        .split(";")
        .map((item) => item.trim())
        .filter(Boolean)) {
        const scoped = statement.startsWith("INSERT")
          ? statement + ' AND "programId"=$1'
          : statement + ' AND r."programId"=$1';
        await prisma.$executeRawUnsafe(scoped, f.program.id);
      }
      const updated = await prisma.rewardRedemption.findUniqueOrThrow({
        where: { id: issued.redemption.id },
      });
      expect(updated.receiptScheduleId).toBe(`legacy-receipt-${f.program.id}`);
      expect(updated.receiptAt!.toISOString()).toBe(before);
      expect(updated.pointsSpent).toBe(70);
      expect(await f.balances()).toMatchObject({ P: 20, R: 40 });
    } finally {
      await f.app.close();
    }
  });
  it("rolls refunds back if audit fails and rejects another company's schedule", async () => {
    const f = await fixture(),
      other = await fixture();
    try {
      const schedule = await f.create(),
        issued = await f.redeem();
      await f.send(`/admin/reward-receipt-schedules/${schedule.id}/stop`, {
        reason: "Review receipt cycle",
      });
      expect(
        (
          await other.app.inject({
            method: "GET",
            url: `/admin/reward-receipt-schedules/${schedule.id}/redemptions`,
          })
        ).statusCode,
      ).toBe(404);
      const spy = vi
        .spyOn(auditModule, "audit")
        .mockRejectedValueOnce(new Error("Audit unavailable"));
      try {
        expect(
          (
            await f.send(
              `/admin/reward-receipt-schedules/${schedule.id}/redemptions/${issued.redemption.id}/cancel`,
              { reason: "Cancel and reimburse" },
            )
          ).statusCode,
        ).toBe(500);
      } finally {
        spy.mockRestore();
      }
      expect(await f.balances()).toMatchObject({ P: 20, R: 40 });
      expect(
        (await prisma.rewardRedemption.findUniqueOrThrow({ where: { id: issued.redemption.id } }))
          .fulfillmentStatus,
      ).toBe("PENDING");
      await prisma.adminUser.update({ where: { id: f.admin.id }, data: { role: "ANALYST" } });
      expect(
        (
          await f.send(`/admin/reward-receipt-schedules/${schedule.id}/stop`, {
            reason: "Read only account",
          })
        ).statusCode,
      ).toBe(403);
    } finally {
      await f.app.close();
      await other.app.close();
    }
  });
});
