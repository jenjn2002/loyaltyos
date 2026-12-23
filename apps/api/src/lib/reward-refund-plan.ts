import { LoyaltyError } from "./errors.js";

type Payment = {
  pointTypeId: string;
  amount: number;
  pointType: { code: string };
  transaction: { metadata: unknown };
};
export function rewardRefundPlan(payments: Payment[], now = new Date()) {
  return payments.flatMap((payment) => {
    const metadata = payment.transaction.metadata as {
      consumedLots?: { lotId?: string; amount: number; expiresAt: string | null }[];
    } | null;
    const lots = metadata?.consumedLots?.length
      ? metadata.consumedLots
      : [{ amount: payment.amount, expiresAt: null }];
    if (
      lots.some(
        (lot) =>
          !Number.isSafeInteger(lot.amount) ||
          lot.amount <= 0 ||
          (lot.expiresAt && !Number.isFinite(Date.parse(lot.expiresAt))),
      ) ||
      lots.reduce((sum, lot) => sum + lot.amount, 0) !== payment.amount
    )
      throw new LoyaltyError("REWARD_REFUND_LOTS_INVALID", 409);
    return lots.map((lot, index) => ({
      key: `${payment.pointTypeId}:${index}`,
      pointTypeId: payment.pointTypeId,
      code: payment.pointType.code,
      amount: lot.amount,
      originalLotId: "lotId" in lot ? (lot.lotId ?? null) : null,
      originalExpiresAt: payment.pointType.code === "R" ? null : lot.expiresAt,
      needsNewExpiry:
        payment.pointType.code === "P" && (!lot.expiresAt || new Date(lot.expiresAt) <= now),
    }));
  });
}
