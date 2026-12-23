import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { LoyaltyError } from "./errors.js";

export const redemptionHistoryQuery = z.object({
  status: z.enum(["PENDING", "FULFILLED", "CANCELLED"]).optional(),
  reward: z.string().trim().min(1).max(100).optional(),
  rewardId: z.string().min(1).optional(),
  from: z.string().datetime().optional(), to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export async function redemptionHistory(programId: string, input: unknown, rewardId?: string) {
  const query = redemptionHistoryQuery.parse(input);
  if (query.from && query.to && new Date(query.from) > new Date(query.to)) throw new LoyaltyError("INVALID_DATE_RANGE", 400);
  const where: Prisma.RewardRedemptionWhereInput = {
    ...(rewardId || query.rewardId ? { rewardId: rewardId ?? query.rewardId } : {}),
    ...(query.status ? { fulfillmentStatus: query.status } : {}),
    reward: { programId, ...(query.reward ? { OR: [
      { id: query.reward }, { name: { contains: query.reward, mode: "insensitive" } },
    ] } : {}) },
    ...(query.from || query.to ? { redeemedAt: {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.rewardRedemption.findMany({ where, include: {
      receiptSchedule: { select: { id:true,status:true } },
      member: { select: { id: true, email: true, firstName: true, lastName: true } },
      reward: { select: { id: true, name: true } },
      pointType: { select: { id: true, code: true, name: true, unitLabel: true } },
      payments: { include: { pointType: { select: { id: true, code: true, name: true, unitLabel: true } } } },
    }, orderBy: [{ redeemedAt: "desc" }, { id: "desc" }],
    skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
    prisma.rewardRedemption.count({ where }),
  ]);
  return { items: items.map((item) => ({ ...item, cashValueMinor: item.cashValueMinor == null ? null : Number(item.cashValueMinor) })),
    total, page: query.page, pageSize: query.pageSize, totalPages: Math.ceil(total / query.pageSize) };
}
