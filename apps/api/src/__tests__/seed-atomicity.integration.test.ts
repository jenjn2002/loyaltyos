import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "../db.js";
import { walletService } from "../lib/wallets.js";

// This suite is restricted to the disposable Rulebook review database.
const enabled =
  process.env.PRODUCT_POLICY_DB === "1" &&
  process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");

describe.skipIf(!enabled)("manual Seed audit atomicity and P/R-only wallets", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function fixture() {
    const program = await prisma.program.create({ data: { name: `Seed atomicity ${randomUUID()}` } });
    const { pointTypes } = await walletService.applyCreditRecognitionTemplate(program.id);
    const p = pointTypes.find((type) => type.code === "P")!;
    const r = pointTypes.find((type) => type.code === "R")!;
    const member = await prisma.member.create({ data: { programId: program.id } });
    return { program, p, r, member };
  }

  async function fundP(programId: string, pointTypeId: string) {
    await prisma.pointBankCycle.create({
      data: {
        programId,
        pointTypeId,
        startsAt: new Date(Date.now() - 1_000),
        endsAt: new Date(Date.now() + 86_400_000),
      },
    });
    await walletService.issueBank(programId, { pointTypeId }, 100, "Test P funding", actor, randomUUID());
  }

  const actor = { type: "SYSTEM", id: "seed-atomicity-test" };

  it("rolls back positive and negative wallet changes when the in-transaction audit fails", async () => {
    const { program, p, member } = await fixture();
    await fundP(program.id, p.id);
    const invalidAdmin = { type: "ADMIN_USER", id: `missing-admin-${randomUUID()}` };
    const expiry = new Date(Date.now() + 180 * 86_400_000);

    await expect(
      walletService.adjust(
        program.id,
        member.id,
        { pointTypeId: p.id },
        20,
        "Positive Seed audit failure",
        invalidAdmin,
        randomUUID(),
        expiry,
      ),
    ).rejects.toMatchObject({ code: "P2003" });

    expect(await prisma.customPointTransaction.count({ where: { programId: program.id } })).toBe(0);
    expect(await prisma.pointBankTransaction.count({ where: { programId: program.id, type: "ALLOCATION" } })).toBe(0);
    expect(await prisma.customPointWallet.findUnique({ where: { memberId_pointTypeId: { memberId: member.id, pointTypeId: p.id } } })).toBeNull();

    await walletService.adjust(program.id, member.id, { pointTypeId: p.id }, 20, "Valid Seed", actor, randomUUID(), expiry);
    await expect(
      walletService.adjust(
        program.id,
        member.id,
        { pointTypeId: p.id },
        -5,
        "Negative Seed audit failure",
        invalidAdmin,
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "P2003" });

    const wallet = await prisma.customPointWallet.findUniqueOrThrow({ where: { memberId_pointTypeId: { memberId: member.id, pointTypeId: p.id } } });
    expect(wallet.balance).toBe(20);
    expect(await prisma.customPointTransaction.count({ where: { programId: program.id } })).toBe(1);
    expect(await prisma.pointBankTransaction.count({ where: { programId: program.id, type: "ALLOCATION" } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { programId: program.id, action: "CREDIT_ADJUSTMENT" } })).toBe(1);
  }, 30000);

  it("serializes same-key retries and audits resolved positive and negative balances once", async () => {
    const { program, p, member } = await fixture();
    await fundP(program.id, p.id);
    const key = randomUUID();
    const expiresAt = new Date(Date.now() + 180 * 86_400_000);

    const [first, retry] = await Promise.all([
      walletService.adjust(program.id, member.id, { pointTypeId: p.id }, 30, "Concurrent P Seed", actor, key, expiresAt),
      walletService.adjust(program.id, member.id, { pointTypeId: p.id }, 30, "Concurrent P Seed", actor, key, expiresAt),
    ]);
    expect(first.id).toBe(retry.id);
    expect(await prisma.customPointTransaction.count({ where: { programId: program.id, idempotencyKey: key } })).toBe(1);
    const positiveAudit = await prisma.auditLog.findMany({ where: { programId: program.id, action: "CREDIT_ADJUSTMENT", entityId: first.id } });
    expect(positiveAudit).toHaveLength(1);
    expect(positiveAudit[0]?.diff).toMatchObject({
      memberId: member.id,
      pointTypeId: p.id,
      amount: 30,
      beforeBalance: 0,
      afterBalance: 30,
      expiresAt: expiresAt.toISOString(),
    });

    const negative = await walletService.adjust(program.id, member.id, { pointTypeId: p.id }, -5, "Negative P correction", actor, randomUUID());
    const negativeAudit = await prisma.auditLog.findFirstOrThrow({ where: { programId: program.id, action: "CREDIT_ADJUSTMENT", entityId: negative.id } });
    expect(negativeAudit.diff).toMatchObject({
      memberId: member.id,
      pointTypeId: p.id,
      amount: -5,
      beforeBalance: 30,
      afterBalance: 25,
      expiresAt: null,
    });
    expect(await prisma.customPointTransaction.count({ where: { programId: program.id } })).toBe(2);
  }, 30000);

  it("hides legacy types from wallet views and preserves their existing balance/history while rejecting new Seeds", async () => {
    const { program, member } = await fixture();
    const legacyType = await prisma.pointTypeDefinition.create({
      data: {
        programId: program.id,
        code: "LEGACY_POINTS",
        name: "Legacy points",
        unitLabel: "legacy points",
        isActive: true,
        showOnMemberProfile: true,
      },
    });
    const legacyWallet = await prisma.customPointWallet.create({
      data: { memberId: member.id, programId: program.id, pointTypeId: legacyType.id, balance: 17, totalEarned: 17 },
    });
    const historic = await prisma.customPointTransaction.create({
      data: {
        walletId: legacyWallet.id,
        memberId: member.id,
        programId: program.id,
        pointTypeId: legacyType.id,
        action: "ADJUSTMENT",
        amount: 17,
        balanceBefore: 0,
        balanceAfter: 17,
        source: "legacy-import",
        reason: "Existing legacy balance",
        idempotencyKey: `legacy-${randomUUID()}`,
      },
    });

    const wallets = await walletService.memberWallets(member.id, program.id, true);
    expect(wallets.some((wallet) => wallet.pointTypeId === legacyType.id)).toBe(false);
    await expect(
      walletService.adjust(program.id, member.id, { pointTypeId: legacyType.id }, 1, "New legacy Seed", actor, randomUUID()),
    ).rejects.toMatchObject({ code: "ONLY_P_AND_R_CREDITS_SUPPORTED" });

    expect(await prisma.customPointWallet.findUniqueOrThrow({ where: { id: legacyWallet.id } })).toMatchObject({ balance: 17 });
    expect(await prisma.customPointTransaction.findUniqueOrThrow({ where: { id: historic.id } })).toMatchObject({ amount: 17, balanceAfter: 17 });
    expect(await prisma.customPointTransaction.count({ where: { programId: program.id, pointTypeId: legacyType.id } })).toBe(1);
  }, 30000);
});
