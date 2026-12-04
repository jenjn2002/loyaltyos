import type { Prisma, PrismaClient } from "@prisma/client";

/** Lifetime earning projection: restores return existing ownership, not income.
 * Historical counters and immutable ledger rows are deliberately unchanged. */
export async function earnedWalletTotals(
  db: PrismaClient | Prisma.TransactionClient,
  wallets: { id: string; totalEarned: number }[],
): Promise<Map<string, number>> {
  const ids = wallets.map((wallet) => wallet.id).filter(Boolean);
  if (!ids.length) return new Map();
  const restored = await db.customPointTransaction.groupBy({
    by: ["walletId"],
    where: { walletId: { in: ids }, action: { in: ["EXPIRATION_RESET", "REVERSAL"] }, amount: { gt: 0 } },
    _sum: { amount: true },
  });
  const amounts = new Map(restored.map((row) => [row.walletId, row._sum.amount ?? 0]));
  return new Map(wallets.map((wallet) => [wallet.id, Math.max(0, wallet.totalEarned - (amounts.get(wallet.id) ?? 0))]));
}
