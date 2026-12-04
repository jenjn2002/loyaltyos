import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../db.js";
import { closeExpiredBankCycles, walletService } from "../lib/wallets.js";

// Run only against the disposable product-policy database, never a deployment.
const enabled = process.env.PRODUCT_POLICY_DB === "1" && process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("cycle budget and employee wallet lifecycle", () => {
  afterAll(async () => { await prisma.$disconnect(); });
  it("classifies only at seed time, isolates spending/offboarding from bank, and exchanges without approvals", async () => {
    const program = await prisma.program.create({ data: { name: `Policy ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const p = pointTypes.find((type) => type.code === "P")!;
    const r = pointTypes.find((type) => type.code === "R")!;
    const member = await prisma.member.create({ data: { programId: program.id, email: `${randomUUID()}@example.test` } });
    const recipient = await prisma.member.create({ data: { programId: program.id } });
    const actor = { type: "ADMIN_USER", id: "test-admin" };
    await prisma.pointBankCycle.create({ data: { programId: program.id, pointTypeId: p.id, startsAt: new Date(Date.now()-1000), endsAt: new Date(Date.now()+86400000), clearBankOnClose: true } });
    await walletService.issueBank(program.id, { pointTypeId: p.id }, 5000, "Annual funding", actor, randomUUID());
    const expiresAt = new Date(Date.now()+180*86400000);
    await walletService.adjust(program.id, member.id, { pointTypeId: p.id }, 1000, "Project award", actor, randomUUID(), expiresAt);
    await walletService.adjust(program.id, member.id, { pointTypeId: r.id }, 1000, "Recognition award", actor, randomUUID());
    expect((await walletService.banks(program.id))[0].balance).toBe(3000);
    expect(await prisma.pointBank.count({ where: { programId: program.id, balance: { gt: 0 } } })).toBe(1);
    const wallets = await walletService.memberWallets(member.id, program.id);
    expect(wallets.find((wallet) => wallet.code === "P")?.expiryLots).toEqual([{ amount: 1000, expiresAt: expiresAt.toISOString() }]);
    await prisma.pointTypeDefinition.update({ where: { id: r.id }, data: { allowanceAmount: 500 } });
    await walletService.give(member.id, program.id, { sourcePointTypeId: r.id, destinationPointTypeId: r.id, recipients: [{ memberId: recipient.id, amount: 50 }], message: "Thank you for supporting the team", idempotencyKey: randomUUID() });
    expect((await walletService.banks(program.id))[0].balance).toBe(3000);
    expect((await prisma.customPointWallet.findUniqueOrThrow({ where: { memberId_pointTypeId: { memberId: member.id, pointTypeId: r.id } } })).balance).toBe(950);
    expect((await prisma.pointAllowance.findFirstOrThrow({ where: { memberId: member.id, pointTypeId: r.id } })).remaining).toBe(450);
    await walletService.correctBank(program.id, { pointTypeId: p.id }, 100, "Correct duplicate entry", actor, randomUUID());
    expect((await walletService.banks(program.id))[0].balance).toBe(2900);
    await expect(walletService.correctBank(program.id, { pointTypeId: p.id }, 3000, "Invalid correction", actor, randomUUID())).rejects.toMatchObject({ code: "POINT_BANK_INSUFFICIENT" });
    await prisma.creditProgramPolicy.create({ data: { programId: program.id, timezone: "UTC", redemptionCycleMonths: 1, redemptionAnchorDate: new Date().toISOString().slice(0,10), receiptDayOfCycle: 1 } });
    const voucher = await prisma.reward.create({ data: { programId: program.id, name: "Voucher 25k", rewardType: "VOUCHER", creditPrice: 250, pointsCost: 250, faceValueMinor: 2500000, currency: "VND", pointPrices: { create: { programId: program.id, pointTypeId: r.id, amount: 250 } } } });
    const key = randomUUID();
    const exchanged = await walletService.redeemReward(voucher.id, member.id, program.id, r.id, key);
    expect(exchanged.approvalRequest).toBeNull();
    expect((await walletService.redeemReward(voucher.id, member.id, program.id, r.id, key)).idempotent).toBe(true);
    const reward = await prisma.reward.create({ data: { programId: program.id, name: "Reward to use", pointsCost: 100, pointPrices: { create: { programId: program.id, pointTypeId: r.id, amount: 100 } } } });
    const redeemed = await walletService.redeemReward(reward.id, member.id, program.id, r.id, randomUUID());
    expect(redeemed.approvalRequest).toBeNull();
    expect(redeemed.redemption?.fulfillmentStatus).toBe("PENDING");
    await walletService.clearMember(program.id, member.id, actor, "Employee offboarding", randomUUID());
    expect((await walletService.banks(program.id))[0].balance).toBe(2900);
    expect(await prisma.customPointWallet.count({ where: { memberId: member.id, balance: { not: 0 } } })).toBe(0);
    expect((await walletService.verifyIntegrity(program.id)).ok).toBe(true);
  }, 30000);

  it("closes elapsed cycles and funds only the current repeated period exactly once", async () => {
    const program = await prisma.program.create({ data: { name: `Cycles ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const pointTypeId = pointTypes.find((type) => type.code === "P")!.id;
    const start = new Date(); start.setUTCDate(1); start.setUTCMonth(start.getUTCMonth()-2);
    const end = new Date(start); end.setUTCMonth(end.getUTCMonth()+1);
    await prisma.pointBank.create({ data: { programId: program.id, pointTypeId } });
    await prisma.pointBankCycle.create({ data: { programId: program.id, pointTypeId, startsAt: start, endsAt: end, repeatIntervalMonths: 1, automaticFund: 500, clearBankOnClose: true } });
    await closeExpiredBankCycles();
    await closeExpiredBankCycles();
    const active = await prisma.pointBankCycle.findMany({ where: { programId: program.id, status: "OPEN" } });
    expect(active).toHaveLength(1);
    expect(active[0].startsAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(active[0].endsAt.getTime()).toBeGreaterThan(Date.now());
    expect((await walletService.banks(program.id))[0].balance).toBe(500);
    expect(await prisma.pointBankTransaction.count({ where: { programId: program.id, type: "ISSUANCE" } })).toBe(1);
    expect((await walletService.verifyIntegrity(program.id)).ok).toBe(true);
  }, 30000);
  it("always clears unallocated funds without touching seeded wallets, even for an old keep-balance cycle", async () => {
    const program = await prisma.program.create({ data: { name: `Clear ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const p = pointTypes.find((type) => type.code === "P")!;
    const r = pointTypes.find((type) => type.code === "R")!;
    const member = await prisma.member.create({ data: { programId: program.id } });
    const cycle = await prisma.pointBankCycle.create({ data: { programId: program.id, pointTypeId: p.id, startsAt: new Date(Date.now()-86400000), endsAt: new Date(Date.now()+86400000), clearBankOnClose: false } });
    const actor = { type: "ADMIN_USER", id: "test-admin" };
    await prisma.pointTypeDefinition.update({ where: { id: p.id }, data: { isActive: false } });
    await walletService.issueBank(program.id, { pointTypeId: r.id }, 1000, "Cycle funding", actor, randomUUID());
    await walletService.adjust(program.id, member.id, { pointTypeId: r.id }, 100, "Recognition award", actor, randomUUID());
    expect((await walletService.banks(program.id))[0].pointTypeId).toBe(p.id);
    expect((await walletService.banks(program.id))[0].balance).toBe(900);
    await prisma.pointBankCycle.update({ where: { id: cycle.id }, data: { endsAt: new Date(Date.now()-1000) } });
    await closeExpiredBankCycles();
    expect((await walletService.banks(program.id))[0].balance).toBe(0);
    expect((await prisma.customPointWallet.findUniqueOrThrow({ where: { memberId_pointTypeId: { memberId: member.id, pointTypeId: r.id } } })).balance).toBe(100);
    expect((await prisma.pointBankCycle.findUniqueOrThrow({ where: { id: cycle.id } })).status).toBe("CLEARED");
    expect((await walletService.verifyIntegrity(program.id)).ok).toBe(true);
  }, 30000);

  it("retires a voucher version by ID even when its name changes", async () => {
    const program = await prisma.program.create({ data: { name: `Vouchers ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const pointTypeId = pointTypes.find((type) => type.code === "R")!.id;
    await prisma.pointTypeDefinition.update({ where: { id: pointTypeId }, data: { exchangeable: true } });
    const policy = { valueMinorPerPoint: 999, voucherValueMinor: 10000000, creditCost: 1000, currency: "VND", payoutMechanism: "Old name", payoutType: "NON_CASH" as const, minPoints: 1, maxPoints: 2000, periodDays: 30 };
    const old = await walletService.createExchangeRate(program.id, { pointTypeId }, policy);
    const revised = await walletService.createExchangeRate(program.id, { pointTypeId }, { ...policy, payoutMechanism: "New name", replacesRateId: old.id });
    expect((await prisma.pointExchangeRate.findUniqueOrThrow({ where: { id: old.id } })).isActive).toBe(false);
    expect(revised).toMatchObject({ minPoints: 1000, maxPoints: 1000, valueMinorPerPoint: 10000 });
    expect((await walletService.exchangeRates(program.id)).map((rate) => rate.id)).toEqual([revised.id]);
  }, 30000);

  it("enforces balance and optional period quota atomically under concurrent Gives", async () => {
    const program = await prisma.program.create({ data: { name: `Give limits ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const p = pointTypes.find((type) => type.code === "P")!;
    const r = pointTypes.find((type) => type.code === "R")!;
    const sender = await prisma.member.create({ data: { programId: program.id } });
    const recipient = await prisma.member.create({ data: { programId: program.id } });
    await prisma.pointBankCycle.create({ data: { programId: program.id, pointTypeId: p.id, startsAt: new Date(Date.now()-1000), endsAt: new Date(Date.now()+86400000) } });
    const actor = { type: "ADMIN_USER", id: "test-admin" };
    await walletService.issueBank(program.id, { pointTypeId: p.id }, 1000, "Fund cycle", actor, randomUUID());
    await walletService.adjust(program.id, sender.id, { pointTypeId: r.id }, 1000, "Recognition award", actor, randomUUID());
    await prisma.pointTypeDefinition.update({ where: { id: r.id }, data: { allowanceAmount: 500 } });
    const give = (amount: number, key = randomUUID()) => walletService.give(sender.id, program.id, { sourcePointTypeId: r.id, destinationPointTypeId: r.id, recipients: [{ memberId: recipient.id, amount }], message: "Thank you for helping", idempotencyKey: key });
    const keys = [randomUUID(), randomUUID()];
    const attempts = await Promise.allSettled(keys.map((key) => give(300, key)));
    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = attempts.find((result) => result.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: "POINT_ALLOWANCE_INSUFFICIENT" });
    const winner = attempts.findIndex((result) => result.status === "fulfilled");
    expect((await give(300, keys[winner])).idempotent).toBe(true);
    const quota = await prisma.pointAllowance.findFirstOrThrow({ where: { memberId: sender.id, pointTypeId: r.id } });
    expect(quota.remaining).toBe(200);
    expect((await prisma.customPointWallet.findUniqueOrThrow({ where: { memberId_pointTypeId: { memberId: sender.id, pointTypeId: r.id } } })).balance).toBe(700);
    // A disabled period limit does not impose the old quota, but balance still applies.
    await prisma.pointTypeDefinition.update({ where: { id: r.id }, data: { allowanceAmount: null } });
    await give(600);
    expect((await prisma.customPointWallet.findUniqueOrThrow({ where: { memberId_pointTypeId: { memberId: sender.id, pointTypeId: r.id } } })).balance).toBe(100);
    await prisma.pointTypeDefinition.update({ where: { id: r.id }, data: { allowanceAmount: 500 } });
    await expect(give(101)).rejects.toMatchObject({ code: "POINT_INSUFFICIENT_BALANCE" });
    expect((await prisma.pointAllowance.findUniqueOrThrow({ where: { id: quota.id } })).remaining).toBe(200);
    expect((await walletService.banks(program.id))[0].balance).toBe(0);
    expect((await walletService.verifyIntegrity(program.id)).ok).toBe(true);
  }, 30000);

});
